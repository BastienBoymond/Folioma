import type { MarketStorage, StockQuote } from "@folioma/shared-types";
import { getCryptoQuote, BINANCE_MARKET_URL } from "@folioma/crypto-crawler";
import { createProviderHttp, ProviderError } from "./http.js";
import { createBoursoramaProvider } from "./boursorama.js";
import { dayStart, withDaily, unavailableDaily, parsePriceReference, type PriceReference } from "./daily.js";
import { createQuoteCache, isQuote, QUOTE_TTL_MS, quoteKey } from "./storage.js";

export interface QuoteRequest { code: string; assetType?: string | null }

export function createQuoteService(options: {
  storage?: MarketStorage;
  fetch?: typeof fetch;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
  referenceTimeoutMs?: number;
} = {}) {
  const now = options.now ?? Date.now;
  const stock = createBoursoramaProvider(createProviderHttp(options), now, options.storage, createProviderHttp(options));
  const cryptoHttp = createProviderHttp(options);
  // www.binance.com categories have separate availability and rate limits from prices.
  const cryptoMetadataHttp = createProviderHttp(options);
  // Keep the reference deadline independent of the current-quote request queue.
  // Both transports bound concurrency and honor provider retry/backoff responses.
  const cryptoHistoryHttp = createProviderHttp(options);
  const cache = createQuoteCache(options.storage);
  const pending = new Map<string, Promise<StockQuote | null>>();
  const references = new Map<string, PriceReference>();
  const referencePending = new Map<string, Promise<PriceReference | undefined>>();

  async function reference(request: QuoteRequest, quote: StockQuote, start: string): Promise<PriceReference | undefined> {
    const key = `daily-reference:v1:${request.assetType === "crypto" ? "crypto" : "stock"}:${quote.symbol}:${start}`;
    const cached = references.get(key);
    if (cached) return cached;
    const active = referencePending.get(key);
    if (active) return active;
    const operation = (async () => {
      try {
        const saved = await options.storage?.get(key).catch(() => undefined);
        let value = parsePriceReference(saved, start);
        if (request.assetType === "crypto" && value?.at === null) value = undefined;
        if (!value && request.assetType === "crypto") {
          const end = Date.parse(start) - 1;
          const raw = await cryptoHistoryHttp.json(`${BINANCE_MARKET_URL}/klines?symbol=${encodeURIComponent(quote.symbol)}&interval=1m&startTime=${end - 59_999}&endTime=${end}&limit=1`);
          const row = Array.isArray(raw) ? raw[0] : undefined;
          if (Array.isArray(row) && row[0] === end - 59_999 && row[6] === end && Number.isFinite(Number(row[4])) && Number(row[4]) > 0) {
            // Store the USDT reference; convert it with today's same rate on every read.
            value = { price: Number(row[4]), at: new Date(end).toISOString() };
          }
        } else if (!value) value = await stock.getReference(quote.symbol, start, quote);
        if (value) {
          if (references.size > 1000) references.clear();
          references.set(key, value);
          // A verified reference is usable now, even if persistence is slow.
          void options.storage?.set(key, value).catch(() => { /* Reference remains usable in memory. */ });
        }
        return value;
      } catch (error) {
        console.warn("[Quotes] Daily reference unavailable", { symbol: quote.symbol, dayStartAt: start, reason: error instanceof Error ? error.message : "provider" });
        return undefined;
      }
    })().finally(() => referencePending.delete(key));
    referencePending.set(key, operation);
    return operation;
  }

  async function load(request: QuoteRequest, key: string, start: string): Promise<StockQuote | null> {
    const cached = await cache.get(key);
    const provider = request.assetType === "crypto" ? "binance" : "boursorama";
    const usableCryptoMetadata = request.assetType !== "crypto" || (
      cached?.quotedAt !== undefined && Number.isFinite(Date.parse(cached.quotedAt)) &&
      typeof cached.usdtPerEur === "number" && Number.isFinite(cached.usdtPerEur) && cached.usdtPerEur > 0
    );
    if (usableCryptoMetadata && cached?.status === "fresh" && cached.fetchedAt && Date.parse(cached.fetchedAt) >= Date.parse(start) && now() - Date.parse(cached.fetchedAt) < QUOTE_TTL_MS) {
      console.info("[Quotes]", { code: request.code, symbol: cached.symbol, provider, cached: true, status: "fresh" });
      return cached;
    }
    try {
      const value = request.assetType === "crypto"
        ? await getCryptoQuote(request.code, cryptoHttp.fetch, cryptoMetadataHttp.fetch)
        : await stock(request.code.trim());
      const quote: StockQuote = { ...value, fetchedAt: new Date(now()).toISOString(), status: "fresh" };
      if (!isQuote(quote)) throw new ProviderError("Invalid quote response");
      await cache.set(key, quote);
      console.info("[Quotes]", { code: request.code, symbol: quote.symbol, provider, cached: false, status: 200 });
      return quote;
    } catch (error) {
      console.warn("[Quotes]", {
        code: request.code, symbol: (error instanceof ProviderError ? error.resolvedSymbol : undefined) ?? cached?.symbol, provider,
        category: error instanceof ProviderError ? error.category : "invalid_response",
        status: error instanceof ProviderError ? error.status : undefined,
        reason: error instanceof Error ? error.message : "unknown", cached: !!cached,
      });
      return cached ? { ...cached, status: "stale" } : null;
    }
  }

  async function getQuote(request: QuoteRequest, dayStartAt?: string): Promise<StockQuote | null> {
    const start = dayStart(dayStartAt, now());
    const key = quoteKey(request.code, request.assetType);
    const pendingKey = `${key}:${start}`;
    let promise = pending.get(pendingKey);
    if (!promise) {
      promise = load(request, key, start).finally(() => pending.delete(pendingKey));
      pending.set(pendingKey, promise);
    }
    const quote = await promise;
    if (!quote) return null;
    let base: PriceReference | undefined;
    if (quote.status === "fresh" && quote.quotedAt && Date.parse(quote.quotedAt) > Date.parse(start)) {
      // A slow historical feed must not withhold a successful current quote.
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        base = await Promise.race([
          reference(request, quote, start),
          new Promise<undefined>((resolve) => { timer = setTimeout(() => resolve(undefined), options.referenceTimeoutMs ?? 2500); }),
        ]);
      } finally { clearTimeout(timer); }
      if (base && request.assetType === "crypto") {
        base = typeof quote.usdtPerEur === "number" && Number.isFinite(quote.usdtPerEur) && quote.usdtPerEur > 0
          ? { ...base, price: base.price / quote.usdtPerEur } : undefined;
      }
    }
    return withDaily(quote, start, base);
  }

  return { getQuote, fetchQuotes: (requests: readonly QuoteRequest[], dayStartAt?: string) => Promise.all(requests.map((request) => getQuote(request, dayStartAt))) };

}

/** Client-side fallback also covers complete API/network outages. */
export function createRemoteQuotes(
  fetchBatch: (requests: QuoteRequest[], dayStartAt?: string) => Promise<(StockQuote | null)[]>,
  storage?: MarketStorage,
  now = Date.now,
) {
  const cache = createQuoteCache(storage);
  const pending = new Map<string, Promise<StockQuote | null>>();
  return async (requests: QuoteRequest[], dayStartAt?: string): Promise<(StockQuote | null)[]> => {
    const start = dayStart(dayStartAt, now());
    const previous = await Promise.all(requests.map((r) => cache.get(quoteKey(r.code, r.assetType))));
    const wanted: Array<{ request: QuoteRequest; key: string; previous: StockQuote | null; resolve: (quote: StockQuote | null) => void }> = [];
    const results = requests.map((request, index) => {
      const saved = previous[index];
      if (saved?.status === "fresh" && saved.fetchedAt && saved.daily?.status === "available" && saved.daily.dayStartAt === start && Date.parse(saved.fetchedAt) >= Date.parse(start) && now() - Date.parse(saved.fetchedAt) < QUOTE_TTL_MS) return Promise.resolve(saved);
      const key = quoteKey(request.code, request.assetType);
      const pendingKey = `${key}:${start}`;
      const existing = pending.get(pendingKey);
      if (existing) return existing;
      const promise = new Promise<StockQuote | null>((resolve) => wanted.push({ request, key, previous: saved, resolve }));
      pending.set(pendingKey, promise);
      return promise;
    });
    if (wanted.length) {
      let quotes: (StockQuote | null)[];
      try { quotes = await fetchBatch(wanted.map((item) => item.request), start); if (!Array.isArray(quotes)) quotes = []; }
      catch { quotes = []; }
      await Promise.all(wanted.map(async (item, i) => {
        const candidate = quotes[i];
        const value = isQuote(candidate) ? candidate : item.previous ? { ...item.previous, status: "stale" as const } : null;
        const quote = value && (value.status !== "fresh" || value.daily?.dayStartAt !== start) ? { ...value, daily: unavailableDaily(start) } : value;
        if (quote) await cache.set(item.key, quote);
        item.resolve(quote);
        pending.delete(`${item.key}:${start}`);
      }));
    }
    return Promise.all(results);
  };
}
