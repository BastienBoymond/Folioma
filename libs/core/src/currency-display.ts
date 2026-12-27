import type { CurrencyState, EnrichedStock, RateState, SecondaryStockAmounts } from "@folioma/shared-types";
import { convertCurrency, formatCurrency, formatCurrencyChange, SUPPORTED_CURRENCIES } from "./currency.js";
import { dailyPercent, dailyValue, formatDailyPercent } from "./daily.js";
import { holdingProfit } from "./valuation.js";

export function parseSecondaryCurrency(value: unknown, mainCurrency: string): string | null {
  return typeof value === "string" && value !== mainCurrency && SUPPORTED_CURRENCIES.some(code => code === value)
    ? value : null;
}

/** Both display currencies use the same rate snapshot. */
export function createCurrencyState(state: RateState, displayCurrency: string, secondary?: string | null): CurrencyState {
  const convert = (value: number, from: string) => convertCurrency(value, from, displayCurrency, state.rates);
  const secondaryCurrency = parseSecondaryCurrency(secondary, displayCurrency);
  const convertSecondary = (value: number, from: string) => convertCurrency(value, from, secondaryCurrency!, state.rates);
  return {
    ...state, displayCurrency, secondaryCurrency, convert,
    fmt: (value, from) => formatCurrency(convert(value, from), displayCurrency),
    fmtChange: (value, pct, from) => formatCurrencyChange(convert(value, from), pct, displayCurrency),
    ...(secondaryCurrency ? {
      convertSecondary,
      fmtSecondary: (value: number, from: string) => `${formatCurrency(convertSecondary(value, from), secondaryCurrency)} ${secondaryCurrency}`,
    } : {}),
  };
}

/** Display-only equivalents. PRU and percentage calculations retain their original meaning. */
export function secondaryStockAmounts(stock: EnrichedStock, currency: CurrencyState): SecondaryStockAmounts | null {
  const { secondaryCurrency, convertSecondary, fmtSecondary } = currency;
  if (!secondaryCurrency || !convertSecondary || !fmtSecondary) return null;
  const signed = (value: number) => `${value > 0 ? "+" : ""}${fmtSecondary(value, secondaryCurrency)}`;
  return {
    price: fmtSecondary(stock.currentPrice, stock.currency),
    total: fmtSecondary(stock.totalValue, stock.currency),
    daily: signed(convertSecondary(dailyValue(stock) * stock.shares, stock.currency)),
    profit: signed(holdingProfit(stock, convertSecondary)),
  };
}

/** Full values remain accessible even when a small tile cannot show its secondary labels. */
export function treemapPositionDescription(stock: EnrichedStock, currency: CurrencyState): string {
  const secondary = secondaryStockAmounts(stock, currency);
  if (!secondary) return stock.name;
  const day = currency.convert(dailyValue(stock) * stock.shares, stock.currency);
  const profit = holdingProfit(stock, currency.convert);
  return [stock.name,
    `Cours : ${currency.fmt(stock.currentPrice, stock.currency)} / ${secondary.price}`,
    `Valeur : ${currency.fmt(stock.totalValue, stock.currency)} / ${secondary.total}`,
    `Jour : ${formatCurrency(day, currency.displayCurrency)} / ${secondary.daily} (${formatDailyPercent(dailyPercent(stock))})`,
    `P&L : ${formatCurrency(profit, currency.displayCurrency)} / ${secondary.profit} (${formatDailyPercent(stock.gainLossPercent)})`,
  ].join(" · ");
}
