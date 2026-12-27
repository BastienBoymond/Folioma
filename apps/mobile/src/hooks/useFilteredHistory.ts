import { useMemo } from "react";
import type { EnrichedStock, AssetFilter } from "@folioma/shared-types";
import type { HistoryData } from "../services/api";

export function useFilteredHistory(
  history: HistoryData | null,
  enrichedStocks: EnrichedStock[],
  assetFilter: AssetFilter
): HistoryData | null {
  return useMemo(() => {
    if (!history) return null;
    if (assetFilter === "all") return history;

    const assetTypeMap = new Map(enrichedStocks.map((s) => [s.id, s.assetType ?? "stock"]));

    const filteredStocks: HistoryData["stocks"] = {};
    const filteredNames: HistoryData["names"] = {};

    for (const id of Object.keys(history.stocks)) {
      const assetType = assetTypeMap.get(id) ?? "stock";
      const matches =
        assetFilter === "crypto" ? assetType === "crypto" : assetType !== "crypto";
      if (matches) {
        filteredStocks[id] = history.stocks[id];
        if (history.names[id]) filteredNames[id] = history.names[id];
      }
    }

    // Recalculate portfolio aggregates from filtered stocks only
    const filteredPortfolio = history.dates.map((_, i) => {
      let totalValue = 0;
      let totalCost = 0;
      for (const snapshots of Object.values(filteredStocks)) {
        const snap = snapshots[i];
        if (!snap) continue;
        totalValue += snap.v ?? 0;
        // costBasis = v / (1 + g/100), guard division by zero
        const denom = 1 + (snap.g ?? 0) / 100;
        totalCost += denom !== 0 ? (snap.v ?? 0) / denom : snap.v ?? 0;
      }
      const gainLossPercent =
        totalCost > 0 ? ((totalValue - totalCost) / totalCost) * 100 : 0;
      return { totalValue, totalCost, gainLossPercent };
    });

    return {
      dates: history.dates,
      stocks: filteredStocks,
      portfolio: filteredPortfolio,
      names: filteredNames,
    };
  }, [history, enrichedStocks, assetFilter]);
}
