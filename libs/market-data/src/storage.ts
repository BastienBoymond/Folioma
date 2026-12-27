import type { MarketStorage, StockQuote } from "@folioma/shared-types";

export const QUOTE_TTL_MS = 5 * 60 * 1000;
export const quoteKey = (code: string, assetType?: string | null) => `quote:v2:${assetType === "crypto" ? "crypto" : "stock"}:${code.trim()}`;

export function isQuote(value: unknown): value is StockQuote {
  if (!value || typeof value !== "object") return false;
  const q = value as Partial<StockQuote>;
  return typeof q.symbol === "string" && typeof q.name === "string" &&
    typeof q.currency === "string" && /^(?:[A-Z]{3})$/.test(q.currency) &&
    (q.status === "fresh" || q.status === "stale") &&
    typeof q.fetchedAt === "string" && Number.isFinite(Date.parse(q.fetchedAt)) &&
    !!q.today && Number.isFinite(q.today.current) && q.today.current > 0 &&
    !!q.change && Number.isFinite(q.change.value) && Number.isFinite(q.change.percent);
}

export function createQuoteCache(storage?: MarketStorage) {
  const memory = new Map<string, StockQuote>();
  return {
    async get(key: string): Promise<StockQuote | null> {
      const cached = memory.get(key);
      if (cached) return cached;
      try {
        const value = await storage?.get(key);
        if (isQuote(value)) { memory.set(key, value); return value; }
      } catch { /* A failed cache read must not prevent a provider request. */ }
      return null;
    },
    async set(key: string, quote: StockQuote): Promise<void> {
      if (!isQuote(quote)) return;
      memory.set(key, quote);
      try { await storage?.set(key, quote); }
      catch (error) { console.warn("[Quotes] Cache persistence failed", error instanceof Error ? error.message : "storage"); }
    },
  };
}
