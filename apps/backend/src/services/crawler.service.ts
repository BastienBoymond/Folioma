import { quoteKey } from "@folioma/market-data";
import type { StockQuote } from "@folioma/shared-types";
import { db } from "../db/index.js";
import { portfolioStocks } from "../db/schema.js";
import { quotesService } from "./market-data.service.js";

export async function crawlGlobalStockPool(): Promise<Map<string, StockQuote>> {
  const stocks = await db.select({ code: portfolioStocks.code, assetType: portfolioStocks.assetType }).from(portfolioStocks);
  const unique = new Map(stocks.map((stock) => [quoteKey(stock.code, stock.assetType), stock]));
  const entries = Array.from(unique.entries());
  const quotes = await quotesService.fetchQuotes(entries.map(([, stock]) => stock));
  const results = new Map<string, StockQuote>();
  quotes.forEach((quote, i) => { if (quote) results.set(entries[i][0], quote); });
  return results;
}
