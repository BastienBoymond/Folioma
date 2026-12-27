import type { UserStock, EnrichedStock, StockQuote } from "@folioma/shared-types";
import { isinToCurrency, convertCurrency } from "./currency.js";
import { commoditySector, resolveAssetCategory } from "./asset-category.js";

const ISIN_COUNTRY: Record<string, string> = {
  FR: "France",
  US: "États-Unis",
  DE: "Allemagne",
  GB: "Royaume-Uni",
  NL: "Pays-Bas",
  IE: "Irlande",
  LU: "Luxembourg",
  CH: "Suisse",
  IT: "Italie",
  ES: "Espagne",
  JP: "Japon",
  CN: "Chine",
  CA: "Canada",
  AU: "Australie",
  SE: "Suède",
  DK: "Danemark",
  FI: "Finlande",
  NO: "Norvège",
  BE: "Belgique",
  AT: "Autriche",
  PT: "Portugal",
  HK: "Hong Kong",
  SG: "Singapour",
  KR: "Corée du Sud",
  TW: "Taïwan",
  IN: "Inde",
  BR: "Brésil",
};

function isinToCountry(isin?: string): string | undefined {
  if (!isin) return undefined;
  const code = isin.slice(0, 2).toUpperCase();
  return ISIN_COUNTRY[code] ?? code;
}

export function enrichStock(
  stock: UserStock,
  quote: StockQuote,
  resolvedSector?: string,
  rates: Record<string, number> = { EUR: 1 },
): EnrichedStock {
  const detectedCurrency = quote.currency ?? isinToCurrency(quote.info?.isin, stock.assetType === "crypto", quote.info?.exchange);
  const priceScale  = detectedCurrency === "GBX" ? 0.01 : 1;
  const currentPrice = quote.today.current * priceScale;
  const totalValue = stock.shares * currentPrice;
  const totalCost = stock.shares * stock.costBasis;

  const isCrypto = stock.assetType === "crypto";

  const assetCategory = resolveAssetCategory(stock, quote, resolvedSector);
  const isEtf = assetCategory === "fund";
  const isCommodity = assetCategory === "commodity";

  const sector = isCrypto
    ? (quote.info?.sector ?? "Crypto")  // Binance category — never overwrite
    : isCommodity
      ? commoditySector(quote.info?.isin || stock.code)
      : isEtf
      ? "ETF"
      : resolvedSector;

  return revalueStock({
    ...stock,
    isin: quote.info?.isin?.trim().toUpperCase() || undefined,
    name: quote.name,
    currency: detectedCurrency === "GBX" ? "GBP" : detectedCurrency,
    currentPrice,
    dailyChangePercent: quote.change.percent,
    dailyChangeValue: quote.change.value * priceScale,
    totalValue,
    totalCost,
    totalValueEur: NaN,
    totalCostEur: NaN,
    gainLossPercent: NaN,
    quoteStatus: quote.status,
    quoteFetchedAt: quote.fetchedAt,
    assetCategory,
    quoteAsOf: quote.quotedAt,
    daily: quote.daily ? {
      ...quote.daily,
      referencePrice: quote.daily.referencePrice === null ? null : quote.daily.referencePrice * priceScale,
      value: quote.daily.value === null ? null : quote.daily.value * priceScale,
    } : undefined,
    lastSession: !isCrypto && quote.sessionDate ? { date: quote.sessionDate, value: quote.change.value * priceScale, percent: quote.change.percent } : undefined,
    sector,
    // ETFs are domiciled in IE/LU which is meaningless — group them as "Fonds / ETF"
    country: isCrypto ? "Crypto" : isCommodity ? "Matières premières" : isEtf ? "Fonds / ETF" : isinToCountry(quote.info?.isin),
  }, rates);
}

/** Recompute valuations when rates or a holding change, retaining the quote's timestamp. */
export function revalueStock(stock: EnrichedStock, rates: Record<string, number>, holding?: UserStock): EnrichedStock {
  if (holding) stock = { ...stock, ...holding, totalValue: holding.shares * stock.currentPrice, totalCost: holding.shares * holding.costBasis };
  const costCurrency = stock.costBasisCurrency ?? "EUR";
  const valueInCostCurrency = convertCurrency(stock.totalValue, stock.currency, costCurrency, rates);
  return {
    ...stock,
    totalValueEur: convertCurrency(stock.totalValue, stock.currency, "EUR", rates),
    totalCostEur: convertCurrency(stock.totalCost, costCurrency, "EUR", rates),
    gainLossPercent: stock.totalCost > 0 ? (valueInCostCurrency / stock.totalCost - 1) * 100 : 0,
  };
}
