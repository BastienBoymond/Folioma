import { searchSymbol } from "stocks-crawler";
import type { BenchmarkHistory, BenchmarkId, BenchmarkPoint } from "@folioma/shared-types";
import { fetchBoursoramaHistory } from "./boursorama-history.js";

// We track each index with a PEA-eligible ETF (so the chart matches something the
// user could actually buy), plus a Xetra-listed physical Bitcoin ETC for BTC.
// Symbols are resolved from the ISIN at runtime via Boursorama search so the chart
// keeps working when a tracker is renamed or re-listed (the old hard-coded symbols
// silently broke once already).
const BENCHMARK_INSTRUMENTS: Record<BenchmarkId, { isin: string; currency: string }> = {
  MSCI:  { isin: "FR0010315770", currency: "EUR" }, // Amundi MSCI World UCITS ETF (CW8)
  CAC40: { isin: "FR0007052782", currency: "EUR" }, // Amundi CAC 40 UCITS ETF Dist
  SP500: { isin: "FR0013412285", currency: "EUR" }, // Amundi PEA S&P 500 UCITS ETF
  BTC:   { isin: "DE000A27Z304", currency: "EUR" }, // BTCetc Physical Bitcoin (Xetra)
};

interface CacheEntry {
  data: BenchmarkHistory;
  expiresAt: number;
}

const cache = new Map<BenchmarkId, CacheEntry>();
const symbolCache = new Map<BenchmarkId, string>();
const TTL_MS = 6 * 60 * 60 * 1000; // 6 hours — index closes daily

export async function getBenchmarkHistory(id: BenchmarkId): Promise<BenchmarkHistory> {
  const cached = cache.get(id);
  if (cached && Date.now() < cached.expiresAt) return cached.data;

  const meta = BENCHMARK_INSTRUMENTS[id];

  let symbol = symbolCache.get(id);
  if (!symbol) {
    const resolved = await searchSymbol(meta.isin);
    if (!resolved) {
      console.error(`[benchmark] ${id}: no Boursorama symbol for ISIN ${meta.isin}`);
      throw new Error("Indice introuvable");
    }
    symbol = resolved;
    symbolCache.set(id, symbol);
  }

  // ~3 years of weekly closes — enough for the compare chart, light on requests.
  const rows = await fetchBoursoramaHistory(symbol, "3Y", "weekly");
  if (rows.length === 0) {
    console.error(`[benchmark] ${id} (${symbol}) returned no rows`);
    throw new Error("Boursorama: aucune donnée");
  }

  const points: BenchmarkPoint[] = rows.map((r) => ({ date: r.date, close: r.close }));

  const data: BenchmarkHistory = { id, currency: meta.currency, points };
  cache.set(id, { data, expiresAt: Date.now() + TTL_MS });
  return data;
}
