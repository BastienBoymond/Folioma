import { useMemo } from "react";
import type { HistoryData } from "../services/api";

// ── Types ────────────────────────────────────────────────────────

export type Metric = "v" | "p" | "g";
export type Range = "1M" | "3M" | "6M" | "1A" | "Max";

interface StockSeriesItem {
  id: string;
  name: string;
  color: string;
  data: (number | null)[];
}

// ── Constants ────────────────────────────────────────────────────

const STOCK_COLORS: Record<string, string> = {};
const PALETTE = [
  "#e94560", "#2ecc71", "#3498db", "#f39c12", "#9b59b6",
  "#1abc9c", "#e67e22", "#e74c3c", "#00cec9", "#fd79a8",
];

export const RANGES: { label: Range; days: number }[] = [
  { label: "1M", days: 30 },
  { label: "3M", days: 90 },
  { label: "6M", days: 180 },
  { label: "1A", days: 365 },
  { label: "Max", days: Infinity },
];

// ── Helpers ──────────────────────────────────────────────────────

export function getStockColor(stockId: string, allIds: string[]): string {
  if (!STOCK_COLORS[stockId]) {
    const idx = allIds.indexOf(stockId);
    STOCK_COLORS[stockId] = PALETTE[(idx >= 0 ? idx : Object.keys(STOCK_COLORS).length) % PALETTE.length];
  }
  return STOCK_COLORS[stockId];
}

// ── Hook ─────────────────────────────────────────────────────────

export function useHistoryChartData(
  history: HistoryData,
  metric: Metric,
  range: Range,
  selectedStock: string | null,
) {
  return useMemo(() => {
    const allDates = history.dates;
    let startIdx = 0;
    const days = RANGES.find((r) => r.label === range)!.days;

    if (days !== Infinity) {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - days);
      const cutoffISO = cutoff.toISOString().slice(0, 10);
      startIdx = allDates.findIndex((d) => d >= cutoffISO);
      if (startIdx === -1) startIdx = 0;
    }

    const visibleDates = allDates.slice(startIdx);
    if (visibleDates.length === 0) {
      return {
        stockSeries: [] as StockSeriesItem[],
        portfolioPoints: [] as (number | null)[],
        minVal: 0,
        maxVal: 1,
        dateLabels: [] as string[],
        visibleDates: [] as string[],
      };
    }

    const stockIds = Object.keys(history.stocks);
    const stockSeries: StockSeriesItem[] = [];

    for (const stockId of stockIds) {
      const snapshots = history.stocks[stockId].slice(startIdx);
      const data = snapshots.map((s) => (s ? s[metric] : null));
      if (data.every((d) => d === null)) continue;

      stockSeries.push({
        id: stockId,
        name: history.names[stockId] ?? stockId,
        color: getStockColor(stockId, stockIds),
        data,
      });
    }

    // Portfolio points (not for "Prix" metric)
    let portfolioPoints: (number | null)[] = [];
    if (metric !== "p") {
      portfolioPoints = history.portfolio.slice(startIdx).map((p) => {
        if (!p) return null;
        if (metric === "v") return p.totalValue;
        if (metric === "g") return p.gainLossPercent;
        return null;
      });
    }

    // Compute min/max — scope to what's visible
    let min = Infinity;
    let max = -Infinity;

    const updateMinMax = (arr: (number | null)[]) => {
      for (const v of arr) {
        if (v !== null) {
          if (v < min) min = v;
          if (v > max) max = v;
        }
      }
    };

    // If a stock is selected, only use that stock's range + portfolio
    if (selectedStock) {
      const sel = stockSeries.find((s) => s.id === selectedStock);
      if (sel) updateMinMax(sel.data);
      updateMinMax(portfolioPoints);
    } else {
      for (const s of stockSeries) updateMinMax(s.data);
      updateMinMax(portfolioPoints);
    }

    if (min === Infinity) { min = 0; max = 1; }
    const pad = (max - min) * 0.1 || 1;
    min -= pad;
    max += pad;

    // Date labels (max 4-5)
    const step = Math.max(1, Math.floor(visibleDates.length / 4));
    const dateLabels = visibleDates.filter(
      (_, i, arr) => i % step === 0 || i === arr.length - 1
    );

    return { stockSeries, portfolioPoints, minVal: min, maxVal: max, dateLabels, visibleDates };
  }, [history, metric, range, selectedStock]);
}
