import { z } from "zod";
import { ETF_CATALOG, ETF_ESTIMATE_REFERENCES, ETF_SOURCES, isharesDetailsUrl, parseAmundiComposition, parseIsharesComposition, parseSpdrComposition } from "@folioma/core";
import type { EtfSourceDefinition } from "@folioma/core";
import type { CompositionRequestOptions, FundComposition, MarketStorage } from "@folioma/shared-types";
import { marketStorage } from "./market-data.service.js";
import { readEtfWorkbook } from "./etf-workbook.js";
import { fetchEtfDocument } from "./etf-download.js";

const DAY = 86_400_000;
const cacheSchema = z.object({
  isin: z.string(), status: z.literal("available"), asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), fetchedAt: z.string().datetime(),
  source: z.object({ name: z.string(), url: z.string().url(), detailsUrl: z.string().url().optional(), basis: z.enum(["fund", "index"]), cadence: z.enum(["daily", "monthly"]) }),
  holdings: z.array(z.object({ companyId: z.string().min(1), name: z.string().min(1), weight: z.number().finite().min(0).max(1), identity: z.enum(["verified", "unresolved"]), sector: z.string().optional(), country: z.string().optional() })).min(1),
  otherWeight: z.number().finite(),
});

async function pdfText(bytes: Uint8Array): Promise<string> {
  const pdf = (await import("pdf-parse/lib/pdf-parse.js")).default;
  return (await pdf(Buffer.from(bytes))).text;
}

export function createEtfCompositionService(options: { storage: MarketStorage; fetch?: typeof fetch; now?: () => number; readPdf?: typeof pdfText }) {
  const now = options.now ?? Date.now, fetcher = options.fetch ?? fetch;
  const pending = new Map<string, Promise<FundComposition>>();
  const retryAfter = new Map<string, number>();
  const queue: Array<() => void> = []; let active = 0;

  async function download(definition: EtfSourceDefinition): Promise<FundComposition> {
    if (active >= 3) await new Promise<void>(resolve => queue.push(resolve)); else active++;
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 15_000);
    try {
      async function read(url: string): Promise<Uint8Array> {
        const response = await fetchEtfDocument(fetcher, url, controller.signal);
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
        return bytes;
      }
      const bytes = await read(definition.source.url);
      const text = definition.format === "amundi-pdf" ? await (options.readPdf ?? pdfText)(bytes) : definition.format === "ishares-csv" ? new TextDecoder().decode(bytes) : "";
      let parsed = definition.format === "ssga-xlsx" ? parseSpdrComposition(await readEtfWorkbook(bytes), definition)
        : definition.format === "amundi-pdf" ? parseAmundiComposition(text, definition) : parseIsharesComposition(text, definition);
      if (!parsed.asOf || Date.parse(parsed.asOf) > now() + DAY) throw new Error("Date de composition future");
      if (definition.format === "ishares-csv") {
        try {
          const details = await read(isharesDetailsUrl(definition, parsed.asOf));
          parsed = parseIsharesComposition(text, definition, new TextDecoder().decode(details));
        } catch (error: unknown) {
          console.warn("[ETF] details_unavailable", { isin: definition.isin, error: error instanceof Error ? error.message : "source" });
        }
      }
      return { ...parsed, fetchedAt: new Date(now()).toISOString() };
    } finally {
      clearTimeout(timer);
      const next = queue.shift(); if (next) next(); else active--;
    }
  }

  async function one(isin: string): Promise<FundComposition> {
    const definition = ETF_SOURCES.find(item => item.isin === isin);
    const empty: FundComposition = { isin, status: definition ? "unavailable" : "unsupported", asOf: null, fetchedAt: null, source: definition?.source ?? null, holdings: [], otherWeight: 0 };
    const entry = ETF_CATALOG.find(item => item.isin === isin);
    if (entry?.compositionLimitation) return { ...empty, limitation: entry.compositionLimitation, source: {
      name: "Amundi · fonctionnement de l’ETF à levier", url: entry.feeUrl, basis: "index", cadence: "monthly",
    } };
    if (!definition) return empty;
    const sourceDefinition = ETF_SOURCES.find(item => item.isin === definition.documentIsin)!;
    const legacyKey = `etf-composition:v1:${sourceDefinition.isin}`;
    const key = sourceDefinition.format === "ishares-csv" ? `etf-composition:v3:${sourceDefinition.isin}` : legacyKey;
    let raw = await options.storage.get(key).catch(() => undefined);
    const legacy = raw == null && key !== legacyKey;
    if (legacy) raw = await options.storage.get(`etf-composition:v2:${sourceDefinition.isin}`).catch(() => undefined) ?? await options.storage.get(legacyKey).catch(() => undefined);
    const decoded = cacheSchema.safeParse(raw);
    let cached: FundComposition | undefined = decoded.success && decoded.data.isin === sourceDefinition.isin && decoded.data.source.url === definition.source.url
      && decoded.data.holdings.reduce((sum, row) => sum + row.weight, 0) <= 1.005 && Date.parse(decoded.data.asOf) <= now() + DAY ? decoded.data : undefined;
    let failed = false;
    if (legacy || !cached?.fetchedAt || now() - Date.parse(cached.fetchedAt) >= DAY) {
      if ((retryAfter.get(key) ?? 0) > now()) failed = true;
      else {
        let request = pending.get(key);
        if (!request) {
          request = download(sourceDefinition).then(async composition => {
            await options.storage.set(key, composition).catch(() => {});
            retryAfter.delete(key); return composition;
          }).catch((error: unknown) => {
            retryAfter.set(key, now() + 15 * 60_000);
            console.warn("[ETF] composition_unavailable", { isin: sourceDefinition.isin, error: error instanceof Error ? error.message : "source" });
            throw error;
          }).finally(() => pending.delete(key));
          pending.set(key, request);
        }
        try { cached = await request; } catch { failed = true; }
      }
    }
    if (!cached) return empty;
    const stale = failed || now() - Date.parse(cached.asOf!) > (definition.source.cadence === "daily" ? 7 : 45) * DAY;
    return { ...cached, isin, source: { ...definition.source, ...(cached.source?.detailsUrl ? { detailsUrl: cached.source.detailsUrl } : {}) }, status: stale ? "stale" : "available" };
  }
  async function composition(isin: string, request: CompositionRequestOptions): Promise<FundComposition> {
    const reference = request.includeEstimates ? ETF_ESTIMATE_REFERENCES[isin] : undefined;
    if (!reference) return one(isin);
    const published = await one(reference.referenceIsin);
    if (published.status === "available" || published.status === "stale") {
      // Only project the cached source into the user's ETF in the response.
      return { ...published, isin, estimate: reference };
    }
    return { ...await one(isin), estimateUnavailable: true };
  }
  return { get: (isins: string[], request: CompositionRequestOptions = {}) => Promise.all([...new Set(isins)].map(isin => composition(isin, request))) };
}

export const etfCompositionService = createEtfCompositionService({ storage: marketStorage });
