import type { StockQuote } from "@folioma/shared-types";
import { commoditySector } from "./asset-category.js";

// Yahoo Finance sector taxonomy → French. Boursorama's own ICB labels are far
// finer-grained (~100 values) and absent for US equities, so Yahoo is the single
// source for every stock and the donut stays comparable across markets.
const SECTOR_FR: Record<string, string> = {
  "Basic Materials": "Matériaux de base",
  "Communication Services": "Services de communication",
  "Consumer Cyclical": "Consommation cyclique",
  "Consumer Defensive": "Consommation défensive",
  "Energy": "Énergie",
  "Financial Services": "Services financiers",
  "Healthcare": "Santé",
  "Industrials": "Industrie",
  "Real Estate": "Immobilier",
  "Technology": "Technologie",
  "Utilities": "Services aux collectivités",
};

/** Unmapped labels pass through in English rather than vanishing from the chart. */
export function translateSector(sectorEn: string | null | undefined): string | null {
  if (!sectorEn) return null;
  return SECTOR_FR[sectorEn] ?? sectorEn;
}

/**
 * ISINs worth a sector lookup: stocks only. Crypto quotes carry `isin: ""` and
 * already have a category, ETFs and funds get a fixed label.
 */
export function collectSectorIsins(quotes: readonly (StockQuote | null | undefined)[]): string[] {
  const isins = new Set<string>();
  for (const quote of quotes) {
    const info = quote?.info;
    if (!info?.isin) continue;
    if (info.type === "etf" || info.type === "fund" || commoditySector(info.isin)) continue;
    isins.add(info.isin.toUpperCase());
  }
  return Array.from(isins);
}
