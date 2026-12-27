import { enrichStock, collectSectorIsins, buildEurSnapshot } from "@folioma/core";
import type { EnrichedStock, UserStock } from "@folioma/shared-types";
import type { PortfolioStock } from "../db/schema.js";
import { getSectorsForIsins } from "./sector.service.js";
import { quotesService, ratesStore } from "./market-data.service.js";

export async function fetchAndEnrichStocks(stocks: PortfolioStock[], dayStartAt?: string): Promise<EnrichedStock[]> {
  const [quotes, rates] = await Promise.all([quotesService.fetchQuotes(stocks, dayStartAt), ratesStore.refresh()]);
  const sectors = await getSectorsForIsins(collectSectorIsins(quotes)).catch((error: unknown): Record<string, string | null> => {
    console.warn("[Enrichment] Sector lookup unavailable", error instanceof Error ? error.message : "unknown");
    return {};
  });
  return stocks.flatMap((stock, i) => {
    const quote = quotes[i];
    if (!quote) return [];
    const holding: UserStock = {
      id: stock.id, code: stock.code, shares: stock.shares, costBasis: stock.costBasis,
      costBasisCurrency: stock.costBasisCurrency,
      assetType: stock.assetType === "crypto" ? "crypto" : "stock",
    };
    const isin = quote.info?.isin?.toUpperCase();
    return [enrichStock(holding, quote, (isin && sectors[isin]) || undefined, rates.rates)];
  });
}

export const buildSnapshotData = buildEurSnapshot;
