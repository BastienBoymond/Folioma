import { eq, sql } from "drizzle-orm";
import { createProviderHttp, createQuoteService, createRateStore, isExchangeRates, isQuote } from "@folioma/market-data";
import type { ExchangeRates, MarketStorage } from "@folioma/shared-types";
import { db } from "../db/index.js";
import { marketDataCache, quoteCache } from "../db/schema.js";

export const marketStorage: MarketStorage = {
  async get(key) {
    const [row] = await db.select({ value: marketDataCache.value }).from(marketDataCache).where(eq(marketDataCache.key, key)).limit(1);
    return row?.value;
  },
  async set(key, value) {
    await db.transaction(async (tx) => {
      // Shared hosting has no sequence permissions. Serialize MAX(id)+1 across processes.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('folioma_market_data_cache'))`);
      await tx.insert(marketDataCache).values({
        id: sql`(SELECT COALESCE(MAX(id), 0) + 1 FROM market_data_cache)`, key, value,
      }).onConflictDoUpdate({ target: marketDataCache.key, set: { value, updatedAt: new Date() } });
      if (key.startsWith("quote:v2:") && isQuote(value) && value.status === "fresh") {
        const [, , assetType, ...code] = key.split(":");
        const quote = { ...value };
        await tx.insert(quoteCache).values({
          id: sql`(SELECT COALESCE(MAX(id), 0) + 1 FROM quote_cache)`,
          code: code.join(":"), assetType, date: value.fetchedAt!.slice(0, 10), quote,
        }).onConflictDoUpdate({ target: [quoteCache.code, quoteCache.date], set: { quote, assetType, createdAt: new Date() } });
      }
    });
  },
};

export const quotesService = createQuoteService({ storage: marketStorage });
const ratesHttp = createProviderHttp();

export const ratesStore = createRateStore(async () => {
  const raw = await ratesHttp.json("https://open.er-api.com/v6/latest/EUR");
  if (!raw || typeof raw !== "object") throw new Error("Taux de change invalides");
  const data = raw as Record<string, unknown>;
  if (data.result !== "success" || data.base_code !== "EUR" || typeof data.time_last_update_unix !== "number") throw new Error("Taux de change invalides");
  const result = {
    base: "EUR", rates: data.rates,
    status: Date.now() - data.time_last_update_unix * 1000 > 36 * 3_600_000 ? "stale" : "fresh",
    updatedAt: new Date(data.time_last_update_unix * 1000).toISOString(),
    expiresAt: Date.now() + Math.min(Math.max((Number(data.time_next_update_unix) * 1000 || Date.now()) - Date.now(), 3_600_000), 26 * 3_600_000),
  };
  if (!isExchangeRates(result)) throw new Error("Taux de change invalides");
  return result;
}, marketStorage);

export async function getRates(): Promise<ExchangeRates> {
  const state = await ratesStore.refresh();
  if (!state.updatedAt || state.status === "unavailable" || state.status === "loading") throw new Error("Taux de change indisponibles");
  return { base: "EUR", rates: state.rates, updatedAt: state.updatedAt, status: state.status };
}
