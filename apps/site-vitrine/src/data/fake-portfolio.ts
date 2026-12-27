import type { EnrichedStock } from "@folioma/shared-types";
import { localDay } from "@folioma/core";

const demoHoldings: Array<Omit<EnrichedStock, "currency" | "totalValueEur" | "totalCostEur">> = [
  { id: "1", code: "MC.PA", shares: 5, costBasis: 680, name: "LVMH", currentPrice: 742, dailyChangePercent: 1.85, dailyChangeValue: 13.5, totalValue: 3710, totalCost: 3400, gainLossPercent: 9.12, assetType: "stock", assetCategory: "stock", sector: "Luxe" },
  { id: "2", code: "AI.PA", shares: 20, costBasis: 135, name: "Air Liquide", currentPrice: 162, dailyChangePercent: 0.74, dailyChangeValue: 1.19, totalValue: 3240, totalCost: 2700, gainLossPercent: 20.0, assetType: "stock", assetCategory: "stock", sector: "Industrie" },
  { id: "3", code: "TTE.PA", shares: 40, costBasis: 58, name: "TotalEnergies", currentPrice: 54.3, dailyChangePercent: -1.2, dailyChangeValue: -0.66, totalValue: 2172, totalCost: 2320, gainLossPercent: -6.38, assetType: "stock", assetCategory: "stock", sector: "Énergie" },
  { id: "4", code: "SAN.PA", shares: 25, costBasis: 90, name: "Sanofi", currentPrice: 97.5, dailyChangePercent: 0.32, dailyChangeValue: 0.31, totalValue: 2437.5, totalCost: 2250, gainLossPercent: 8.33, assetType: "stock", assetCategory: "stock", sector: "Santé" },
  { id: "5", code: "BTC", shares: 0.035, costBasis: 42000, name: "Bitcoin", currentPrice: 63500, dailyChangePercent: 3.45, dailyChangeValue: 2117, totalValue: 2222.5, totalCost: 1470, gainLossPercent: 51.19, assetType: "crypto", assetCategory: "crypto" },
  { id: "6", code: "OR.PA", shares: 4, costBasis: 380, name: "L'Oréal", currentPrice: 412, dailyChangePercent: -0.58, dailyChangeValue: -2.4, totalValue: 1648, totalCost: 1520, gainLossPercent: 8.42, assetType: "stock", assetCategory: "stock", sector: "Consommation" },
  { id: "7", code: "ETH", shares: 0.8, costBasis: 1800, name: "Ethereum", currentPrice: 2450, dailyChangePercent: -2.1, dailyChangeValue: -52.6, totalValue: 1960, totalCost: 1440, gainLossPercent: 36.11, assetType: "crypto", assetCategory: "crypto" },
  { id: "8", code: "BNP.PA", shares: 18, costBasis: 55, name: "BNP Paribas", currentPrice: 62.4, dailyChangePercent: 0.95, dailyChangeValue: 0.59, totalValue: 1123.2, totalCost: 990, gainLossPercent: 13.45, assetType: "stock", assetCategory: "stock", sector: "Finance" },
  { id: "9", code: "DG.PA", shares: 6, costBasis: 170, name: "Vinci", currentPrice: 108, dailyChangePercent: -3.8, dailyChangeValue: -4.26, totalValue: 648, totalCost: 1020, gainLossPercent: -36.47, assetType: "stock", assetCategory: "stock", sector: "Construction" },
  { id: "10", code: "SOL", shares: 5, costBasis: 95, name: "Solana", currentPrice: 142, dailyChangePercent: 5.2, dailyChangeValue: 7.0, totalValue: 710, totalCost: 475, gainLossPercent: 49.47, assetType: "crypto", assetCategory: "crypto" },
];

export const fakePortfolio: EnrichedStock[] = demoHoldings.map((stock) => ({
  ...stock,
  currency: "EUR",
  totalValueEur: stock.totalValue,
  totalCostEur: stock.totalCost,
}));

/** Holdings with a fresh "today" reference so core daily helpers (colors, labels) work. */
export function demoPortfolio(dayStartAt = localDay().dayStartAt): EnrichedStock[] {
  return fakePortfolio.map((stock) => {
    const referencePrice = stock.currentPrice / (1 + stock.dailyChangePercent / 100);
    return {
      ...stock,
      quoteStatus: "fresh",
      daily: {
        dayStartAt,
        referencePrice,
        referenceAt: dayStartAt,
        status: "available",
        value: stock.dailyChangeValue * stock.shares,
        percent: stock.dailyChangePercent,
      },
    };
  });
}
