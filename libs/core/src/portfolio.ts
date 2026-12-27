import type { EnrichedStock, ColorMode, UserStock, PortfolioSummary } from "@folioma/shared-types";
import { dailyValue, localDay } from "./daily.js";

export type { PortfolioSummary } from "@folioma/shared-types";

/**
 * Pure computation of portfolio summary (total value, change amount, change %).
 * `convert` should convert a value from its native currency to the display currency.
 */
export function computePortfolioSummary(
  stocks: EnrichedStock[],
  colorMode: ColorMode,
  convert: (value: number, fromCurrency: string) => number,
  holdings: readonly UserStock[] = stocks,
  dayStartAt = localDay().dayStartAt,
): PortfolioSummary {
  if (colorMode === "daily") {
    const total = new Set([...holdings, ...stocks].map((stock) => stock.id)).size;
    const valued = stocks.filter((stock) => Number.isFinite(convert(stock.totalValue, stock.currency)));
    const totalValue = valued.length || total === 0
      ? valued.reduce((sum, stock) => sum + convert(stock.totalValue, stock.currency), 0)
      : NaN;
    let available = 0;
    let referenceValue = 0;
    let changeValue = 0;
    for (const stock of valued) {
      const change = dailyValue(stock, dayStartAt);
      const reference = convert(stock.shares * (stock.currentPrice - change), stock.currency);
      const current = convert(stock.totalValue, stock.currency);
      if (!Number.isFinite(change) || !Number.isFinite(reference) || reference <= 0) continue;
      available++;
      referenceValue += reference;
      changeValue += current - reference;
    }
    return {
      totalValue,
      changeValue: available || total === 0 ? changeValue : NaN,
      changePct: available ? changeValue / referenceValue * 100 : total === 0 ? 0 : NaN,
      partial: valued.length < total,
      dailyCoverage: { available, total },
    };
  }

  if (stocks.length === 0) {
    if (holdings.length) return { totalValue: NaN, changeValue: NaN, changePct: NaN, partial: true };
    return { totalValue: 0, changeValue: 0, changePct: 0 };
  }

  const available = stocks.filter((s) => Number.isFinite(convert(s.totalValue, s.currency)) && Number.isFinite(convert(s.totalCost, s.costBasisCurrency ?? "EUR")));
  const ids = new Set(available.map((s) => s.id));
  const partial = available.length !== stocks.length || holdings.some((s) => !ids.has(s.id));
  stocks = available;
  if (partial && stocks.length === 0) return { totalValue: NaN, changeValue: NaN, changePct: NaN, partial };
  const totalValue = stocks.reduce(
    (s, e) => s + convert(e.totalValue, e.currency),
    0
  );

  const totalCost = stocks.reduce(
    (s, e) => s + convert(e.totalCost, e.costBasisCurrency ?? "EUR"),
    0
  );
  const pl = totalValue - totalCost;
  const plPct = totalCost > 0 ? (pl / totalCost) * 100 : 0;
  return { totalValue, changeValue: pl, changePct: plPct, partial };
}
