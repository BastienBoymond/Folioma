import type { EnrichedStock, ColorMode, UserStock, RateState, PortfolioWidgetData } from "@folioma/shared-types";
import { squarify } from "./squarify.js";
import { percentToColor, textColor } from "./colors.js";
import { quoteWarnings } from "./valuation.js";
import { computePortfolioSummary } from "./portfolio.js";
import { convertCurrency } from "./currency.js";
import { localDay, dailyPercent, DAILY_BASIS_LABEL, dailyCoverageLabel, DAILY_PARTIAL_EXPLANATION } from "./daily.js";

export function buildWidgetData(stocks: EnrichedStock[], portfolioName: string, colorMode: ColorMode, holdings: UserStock[] = stocks, rates?: RateState, now = Date.now()): PortfolioWidgetData {
  const day = localDay(now);
  const summary = computePortfolioSummary(stocks, "daily", (value, currency) => convertCurrency(value, currency, "EUR", rates?.rates ?? { EUR: 1 }), holdings, day.dayStartAt);
  const sorted = stocks.filter((s) => Number.isFinite(s.totalValueEur) && s.totalValueEur > 0).sort((a, b) => b.totalValueEur - a.totalValueEur);
  const timestamps = stocks.flatMap((s) => s.quoteFetchedAt && Number.isFinite(Date.parse(s.quoteFetchedAt)) ? [Date.parse(s.quoteFetchedAt)] : []);
  const lastUpdated = new Date(timestamps.length ? Math.min(...timestamps) : now).toISOString();
  const dateLabel = new Date(lastUpdated).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const coverageLabel = dailyCoverageLabel(summary);
  return {
    portfolioName, lastUpdated, ...day, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, colorMode,
    statusLabel: [`Données du ${dateLabel}`, coverageLabel, DAILY_BASIS_LABEL, coverageLabel && summary.dailyCoverage?.available ? DAILY_PARTIAL_EXPLANATION : null, ...quoteWarnings(holdings, stocks, rates)].filter(Boolean).join(" · "),
    totalValue: Number.isFinite(summary.totalValue) ? summary.totalValue : null,
    dailyChangePercent: Number.isFinite(summary.changePct) ? summary.changePct : null,
    rects: squarify(sorted.map((stock) => ({ stock, value: stock.totalValueEur })), 0, 0, 400, 200).map((r) => {
      const percent = colorMode === "daily" ? dailyPercent(r.stock, day.dayStartAt) : r.stock.gainLossPercent;
      return { x: r.x, y: r.y, w: r.w, h: r.h, name: r.stock.name, percent: Number.isFinite(percent) ? percent : null, color: percentToColor(percent), textColor: textColor(percent) };
    }),
  };
}
