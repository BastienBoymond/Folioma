import type { EnrichedStock, UserStock, RateState } from "@folioma/shared-types";
import { convertCurrency } from "./currency.js";

export const CALCULATION_VERSION = 2;

export function holdingProfit(stock: EnrichedStock, convert: (value: number, currency: string) => number): number {
  return convert(stock.totalValue, stock.currency) - convert(stock.totalCost, stock.costBasisCurrency ?? "EUR");
}

export function quoteWarnings(stocks: readonly UserStock[], enriched: readonly EnrichedStock[], rates?: Partial<Pick<RateState, "status" | "updatedAt">>): string[] {
  const byId = new Map(enriched.map((s) => [s.id, s]));
  const messages: string[] = [];
  for (const stock of stocks) {
    const quote = byId.get(stock.id);
    if (!quote) messages.push(`${stock.code} : cours indisponible · ${stock.shares} unités · PRU ${stock.costBasis} ${stock.costBasisCurrency ?? "EUR"}`);
    else if (quote.quoteStatus === "stale") messages.push(`${quote.name} : dernier cours connu${quote.quoteFetchedAt ? ` (récupéré le ${new Date(quote.quoteFetchedAt).toLocaleString("fr-FR")})` : ""}`);
  }
  if (rates?.status === "stale") messages.push(`Taux de change anciens${rates.updatedAt ? ` (${new Date(rates.updatedAt).toLocaleString("fr-FR")})` : ""}`);
  if (rates?.status === "unavailable") messages.push("Taux de change indisponibles");
  if (enriched.some((s) => !Number.isFinite(s.totalValueEur) || !Number.isFinite(s.totalCostEur)) || stocks.some((s) => !byId.has(s.id))) {
    messages.unshift("Valorisation partielle");
  }
  return messages;
}

export function buildEurSnapshot(enriched: EnrichedStock[], rates: Record<string, number>) {
  const stockSnapshots: Record<string, { p: number; v: number; g: number; calculationVersion: number }> = {};
  const stockNames: Record<string, string> = {};
  let totalValue = 0;
  let totalCost = 0;
  for (const stock of enriched) {
    const price = convertCurrency(stock.currentPrice, stock.currency, "EUR", rates);
    const value = stock.shares * price;
    const cost = convertCurrency(stock.totalCost, stock.costBasisCurrency ?? "EUR", "EUR", rates);
    if (stock.quoteStatus !== "fresh" || ![price, value, cost, stock.gainLossPercent].every(Number.isFinite)) {
      throw new Error("Historique non enregistré : cours ou taux de change indisponibles.");
    }
    stockSnapshots[stock.id] = { p: price, v: value, g: stock.gainLossPercent, calculationVersion: CALCULATION_VERSION };
    stockNames[stock.id] = stock.name;
    totalValue += value;
    totalCost += cost;
  }
  return { stockSnapshots, stockNames, portfolioSnap: { totalValue, totalCost, gainLossPercent: totalCost > 0 ? (totalValue / totalCost - 1) * 100 : 0, calculationVersion: CALCULATION_VERSION } };
}
