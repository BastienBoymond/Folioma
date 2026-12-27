import type { InstrumentSearchResult } from "@folioma/shared-types";
import { BINANCE_MARKET_URL, BINANCE_ASSET_META_URL } from "@folioma/crypto-crawler";
import { createProviderHttp, ProviderError } from "./http.js";

const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const plainText = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&#(x[0-9a-f]+|\d+);/gi, (_, code: string) => {
  const value = code[0].toLowerCase() === "x" ? parseInt(code.slice(1), 16) : Number(code);
  return value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : "";
}).replace(/&(amp|quot|apos|lt|gt|nbsp);/g, (_, entity: string) => ({ amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " })[entity] ?? "").replace(/\s+/g, " ").trim();

export function parseInstrumentSearch(html: string): InstrumentSearchResult[] {
  if (!/search__container|search__list/.test(html)) throw new ProviderError("Invalid instrument search response");
  const found = new Map<string, InstrumentSearchResult>();
  for (const match of html.matchAll(/<a\b([^>]*\bhref="([^"]+)"[^>]*)>([\s\S]*?)<\/a>/g)) {
    const code = match[2].match(/^\/(?:bourse\/trackers\/)?cours\/([A-Za-z0-9._-]+)\/?$/)?.[1];
    if (!code || found.has(code)) continue;
    const content = match[3];
    const name = content.match(/<span\b[^>]*class="[^"]*search__item-title[^\"]*"[^>]*>([\s\S]*?)<\/span>/)?.[1];
    const details = [...content.matchAll(/<span\b[^>]*class="[^"]*u-color-neutral[^\"]*"[^>]*>([\s\S]*?)<\/span>/g)].map(m => plainText(m[1])).filter(text => text !== "•");
    if (!name || !/^(Action|ETF|ETN|ETC|ETF-ETN)$/i.test(details[0] ?? "")) continue;
    const exchange = content.match(/<span\b[^>]*class="[^"]*search__item-content[^\"]*"[^>]*>([\s\S]*?)<\/span>/)?.[1];
    found.set(code, { code, name: plainText(name), assetType: "stock", ...(details[1] ? { symbol: details[1] } : {}), ...(exchange ? { exchange: plainText(exchange) } : {}) });
  }
  return [...found.values()];
}

function record(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null; }

export function createInstrumentSearchService(options: Parameters<typeof createProviderHttp>[0] = {}) {
  const now = options.now ?? Date.now;
  const stocksHttp = createProviderHttp(options);
  // Optional names must not put the market transport into provider cooldown.
  const cryptoHttp = createProviderHttp(options);
  const namesHttp = createProviderHttp(options);
  const cache = new Map<string, { results: InstrumentSearchResult[]; expires: number }>();
  const pending = new Map<string, Promise<InstrumentSearchResult[]>>();
  let markets: { codes: string[]; expires: number } | undefined;
  let names: { values: Map<string, string>; expires: number } | undefined;
  let marketPending: Promise<string[]> | undefined;
  let namesPending: Promise<Map<string, string>> | undefined;

  async function getMarkets(): Promise<string[]> {
    if (markets && markets.expires > now()) return markets.codes;
    if (marketPending) return marketPending;
    marketPending = (async () => {
      const raw = await cryptoHttp.json(`${BINANCE_MARKET_URL}/exchangeInfo`);
      if (!record(raw) || !Array.isArray(raw.symbols)) throw new ProviderError("Invalid crypto markets");
      const codes = [...new Set(raw.symbols.flatMap((item: unknown) => record(item) && item.status === "TRADING" && item.quoteAsset === "USDT" && typeof item.baseAsset === "string" ? [item.baseAsset] : []))];
      markets = { codes, expires: now() + 30 * 60_000 };
      return codes;
    })().finally(() => { marketPending = undefined; });
    return marketPending;
  }

  async function getNames(): Promise<Map<string, string>> {
    if (names && names.expires > now()) return names.values;
    if (namesPending) return namesPending;
    namesPending = (async () => {
      const raw = await namesHttp.json(BINANCE_ASSET_META_URL);
      if (!record(raw) || !Array.isArray(raw.data)) throw new ProviderError("Invalid crypto names");
      const values = new Map<string, string>();
      for (const item of raw.data) if (record(item) && typeof item.assetCode === "string" && typeof item.assetName === "string") values.set(item.assetCode.toUpperCase(), item.assetName);
      names = { values, expires: now() + 60 * 60_000 };
      return values;
    })().finally(() => { namesPending = undefined; });
    return namesPending;
  }

  async function search(query: string, assetType: "stock" | "crypto"): Promise<InstrumentSearchResult[]> {
    const q = normalize(query);
    const key = `${assetType}:${q}`;
    const cached = cache.get(key);
    if (cached && cached.expires > now()) return cached.results;
    const underway = pending.get(key);
    if (underway) return underway;
    const operation = (async () => {
      let results: InstrumentSearchResult[];
      let namesUnavailable = false;
      if (assetType === "stock") {
        results = parseInstrumentSearch(await stocksHttp.text(`https://www.boursorama.com/recherche/ajax?query=${encodeURIComponent(query.trim())}`));
      } else {
        const [codes, metadata] = await Promise.all([getMarkets(), getNames().catch(() => { namesUnavailable = true; return names?.values ?? new Map<string, string>(); })]);
        results = codes.filter(code => normalize(`${code} ${metadata.get(code) ?? ""}`).includes(q)).map(code => ({ code, name: metadata.get(code) ?? code, symbol: code, assetType: "crypto", exchange: "Binance" }));
        if (!results.length && namesUnavailable) throw new ProviderError("Crypto name search unavailable");
      }
      const rank = (result: InstrumentSearchResult) => [result.code, result.symbol].some(code => code && normalize(code) === q) ? 0 : normalize(result.name) === q ? 1 : normalize(result.name).startsWith(q) ? 2 : 3;
      results.sort((a, b) => rank(a) - rank(b));
      results = results.slice(0, 20);
      if (!namesUnavailable) {
        if (cache.size >= 200) cache.delete(cache.keys().next().value!);
        cache.set(key, { results, expires: now() + 5 * 60_000 });
      }
      return results;
    })().finally(() => pending.delete(key));
    pending.set(key, operation);
    return operation;
  }
  return { search };
}
