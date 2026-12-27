import type { StockQuote, MarketStorage } from "@folioma/shared-types";
import { createProviderHttp, ProviderError } from "./http.js";
import { boursoramaTime, boursoramaReference, boursoramaSessionReference } from "./daily.js";

const BASE = "https://www.boursorama.com";
const ISIN = /^[A-Z]{2}[A-Z0-9]{10}$/;
const decode = (value: string) => value.replace(/&amp;/g, "&").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"');

export function parseQuotePage(html: string, symbol: string): Pick<StockQuote, "name" | "info" | "currency"> {
  const currency = html.match(/<span\b[^>]*class=["'][^"']*\bc-faceplate__price-currency\b[^"']*["'][^>]*>\s*([A-Za-z]{3})\s*<\/span>/)?.[1];
  if (!currency) throw new ProviderError(`Missing quote currency for ${symbol}`);
  const raw = html.match(/\{[^}]*"fv_code_isin"[^}]*\}/)?.[0];
  const data: Record<string, unknown> = raw ? JSON.parse(raw) as Record<string, unknown> : {};
  const str = (key: string) => typeof data[key] === "string" ? data[key] as string : "";
  const name = html.match(/<title>(.*?),?\s+Cours\s+\S/i)?.[1]?.trim() ?? symbol;
  return {
    name: decode(name),
    currency: currency === "GBp" ? "GBX" : currency.toUpperCase(),
    info: {
      symbol, isin: str("fv_code_isin").split("_")[0], exchange: str("fv_bourse_label"),
      eligibility: Array.isArray(data.fv_eligibilite) ? data.fv_eligibilite.filter((v): v is string => typeof v === "string") : [],
      provider: str("fv_trust_group"), issuer: str("fv_promoter"), sector: str("fv_secteur_activite"),
      index: str("fv_indice_principal"), type: str("page_cat3"),
    },
  };
}

export function createBoursoramaProvider(http: ReturnType<typeof createProviderHttp>, now = Date.now, storage?: MarketStorage, historyHttp = http) {
  const listings = new Map<string, string>();
  const metadata = new Map<string, { value: ReturnType<typeof parseQuotePage>; at: number }>();
  const pending = new Map<string, Promise<StockQuote>>();

  async function resolve(code: string): Promise<string> {
    if (!ISIN.test(code)) return code;
    const cached = listings.get(code);
    if (cached) return cached;
    try {
      const saved = await storage?.get(`listing:v2:${code}`);
      if (typeof saved === "string" && /^[A-Za-z0-9._-]+$/.test(saved)) { listings.set(code, saved); return saved; }
    } catch { /* Resolve again if platform storage is unavailable. */ }
    const html = await http.text(`${BASE}/recherche/ajax?query=${encodeURIComponent(code)}`);
    const symbol = html.match(/href="(?:\/bourse\/[^"]*)?\/cours\/([^/"]+)\/?"/)?.[1];
    if (!symbol) throw new ProviderError(`Symbol not found for ${code}`);
    listings.set(code, symbol);
    try { await storage?.set(`listing:v2:${code}`, symbol); } catch { /* Keep the in-memory listing. */ }
    return symbol;
  }

  async function load(symbol: string): Promise<StockQuote> {
    const cached = metadata.get(symbol);
    const details = cached && now() - cached.at < 24 * 60 * 60 * 1000
      ? cached.value
      : parseQuotePage(await http.text(`${BASE}/cours/${encodeURIComponent(symbol)}/`), symbol);
    metadata.set(symbol, { value: details, at: cached?.value === details ? cached.at : now() });
    const raw = await http.json(`${BASE}/bourse/action/graph/ws/UpdateCharts?symbol=${encodeURIComponent(symbol)}&period=-1`);
    const days = raw && typeof raw === "object" && "d" in raw && Array.isArray(raw.d) ? raw.d : [];
    const bar = days[days.length - 1] as Record<string, unknown> | undefined;
    if (!bar || typeof bar.c !== "number" || !Number.isFinite(bar.c) || bar.c <= 0 || typeof bar.var !== "number" || !Number.isFinite(bar.var)) {
      throw new ProviderError(`No valid quote data for ${symbol}`);
    }
    const previousClose = bar.c - bar.var;
    if (previousClose <= 0) throw new ProviderError(`Invalid previous close for ${symbol}`);
    const field = (key: string) => typeof bar[key] === "number" && Number.isFinite(bar[key]) ? bar[key] as number : 0;
    const times = Array.isArray(bar.qt) ? bar.qt.flatMap((row: unknown) => {
      const at = row && typeof row === "object" && "d" in row ? boursoramaTime(row.d) : undefined;
      return at === undefined || at > now() ? [] : [at];
    }) : [];
    const lastAt = times.length ? Math.max(...times) : undefined;
    const quotedAt = lastAt === undefined ? undefined : new Date(Math.min(lastAt + 60_000, now())).toISOString();
    const sessionDate = lastAt === undefined ? undefined : new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(lastAt);
    return {
      ...details, symbol, previousClose, quotedAt, sessionDate,
      today: { current: bar.c, open: field("o"), high: field("h"), low: field("l"), volume: field("v") },
      change: { value: bar.var, percent: bar.var / previousClose * 100 }, ticks: [],
    };
  }

  const getQuote = async (code: string): Promise<StockQuote> => {
    const symbol = await resolve(code);
    let promise = pending.get(symbol);
    if (!promise) {
      promise = load(symbol).catch((error: unknown) => {
        const failure = error instanceof ProviderError ? error : new ProviderError(error instanceof Error ? error.message : "Invalid quote");
        failure.resolvedSymbol = symbol;
        throw failure;
      }).finally(() => pending.delete(symbol));
      pending.set(symbol, promise);
    }
    return promise;
  };
  return Object.assign(getQuote, {
    getReference: async (symbol: string, dayStartAt: string, quote: StockQuote) => {
      const history = (length: number) => historyHttp.json(`${BASE}/bourse/action/graph/ws/GetTicksEOD?symbol=${encodeURIComponent(symbol)}&length=${length}&period=-1`, {
        "X-Requested-With": "XMLHttpRequest", Referer: `${BASE}/`, "User-Agent": "Mozilla/5.0",
      });
      const reference = boursoramaReference(await history(5), dayStartAt, symbol);
      if (reference) return reference;
      const session = await history(1);
      return boursoramaReference(session, dayStartAt, symbol) ?? boursoramaSessionReference(session, dayStartAt, quote);
    },
  });
}
