import { z } from "zod";
import { ETF_CATALOG, parseEtfFee } from "@folioma/core";
import type { EtfFee, MarketStorage } from "@folioma/shared-types";
import { marketStorage } from "./market-data.service.js";
import { fetchEtfDocument } from "./etf-download.js";

const DAY = 86400000;
const cacheSchema = z.object({ isin: z.string(), status: z.literal("available"), rate: z.number().finite().min(0).max(.05),
  metric: z.enum(["TER", "Frais de gestion et autres coûts administratifs ou d’exploitation"]), sourceUrl: z.string().url(),
  documentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(), fetchedAt: z.string().datetime() });
async function pdfText(bytes: Uint8Array) { const pdf = (await import("pdf-parse/lib/pdf-parse.js")).default; return (await pdf(Buffer.from(bytes))).text; }

export function createEtfFeeService(options: { storage: MarketStorage; fetch?: typeof fetch; now?: () => number; readPdf?: typeof pdfText }) {
  const now = options.now ?? Date.now, fetcher = options.fetch ?? fetch;
  const pending = new Map<string, Promise<EtfFee>>(), retry = new Map<string, number>();
  const queue: (() => void)[] = []; let active = 0;
  async function download(isin: string): Promise<EtfFee> {
    if (active >= 3) await new Promise<void>(resolve => queue.push(resolve)); else active++;
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 15000);
    try {
      const entry = ETF_CATALOG.find(item => item.isin === isin)!;
      const response = await fetchEtfDocument(fetcher, entry.feeUrl, controller.signal);
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
      const reader = response.body.getReader(), chunks: Uint8Array[] = []; let size = 0;
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        size += value.length;
        if (size > 8_000_000) { await reader.cancel(); throw new Error("Document trop volumineux"); }
        chunks.push(value);
      }
      const bytes = new Uint8Array(size); let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      const text = entry.feeFormat === "amundi-kid" ? await (options.readPdf ?? pdfText)(bytes) : new TextDecoder().decode(bytes);
      const parsed = parseEtfFee(text, entry);
      if (parsed.documentDate && Date.parse(parsed.documentDate) > now() + DAY) throw new Error("Document daté dans le futur");
      return { isin, status: "available", ...parsed, sourceUrl: entry.feeUrl, fetchedAt: new Date(now()).toISOString() };
    } finally { clearTimeout(timer); const next = queue.shift(); if (next) next(); else active--; }
  }
  async function one(isin: string): Promise<EtfFee> {
    const entry = ETF_CATALOG.find(item => item.isin === isin);
    const empty: EtfFee = { isin, status: entry ? "unavailable" : "unsupported", rate: null, sourceUrl: entry?.feeUrl ?? null, metric: entry?.feeFormat === "amundi-kid" ? "Frais de gestion et autres coûts administratifs ou d’exploitation" : "TER", documentDate: null, fetchedAt: null };
    if (!entry) return empty;
    const key = `etf-fee:v1:${isin}`;
    const decoded = cacheSchema.safeParse(await options.storage.get(key).catch(() => undefined));
    let cached: EtfFee | undefined = decoded.success && decoded.data.isin === isin && decoded.data.sourceUrl === entry.feeUrl && Date.parse(decoded.data.fetchedAt) <= now() + DAY ? decoded.data : undefined;
    let failed = false;
    if (!cached?.fetchedAt || now() - Date.parse(cached.fetchedAt) >= DAY) {
      if ((retry.get(isin) ?? 0) > now()) failed = true;
      else {
        let request = pending.get(isin);
        if (!request) {
          request = download(isin).then(async fee => { await options.storage.set(key, fee).catch(() => {}); retry.delete(isin); return fee; })
            .catch((error: unknown) => { retry.set(isin, now() + 15 * 60000); console.warn("[ETF] fee_unavailable", { isin, error: error instanceof Error ? error.message : "source" }); throw error; })
            .finally(() => pending.delete(isin));
          pending.set(isin, request);
        }
        try { cached = await request; } catch { failed = true; }
      }
    }
    if (!cached) return empty;
    return { ...cached, status: failed || (cached.documentDate !== null && now() - Date.parse(cached.documentDate) > 400 * DAY) ? "stale" : "available" };
  }
  return { get: (isins: string[]) => Promise.all([...new Set(isins)].map(one)) };
}
export const etfFeeService = createEtfFeeService({ storage: marketStorage });
