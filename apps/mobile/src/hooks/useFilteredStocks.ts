import { useMemo } from "react";
import type { EnrichedStock, AssetFilter } from "@folioma/shared-types";

export function useFilteredStocks(
  stocks: EnrichedStock[],
  filter: AssetFilter
): EnrichedStock[] {
  return useMemo(() => {
    if (filter === "all") return stocks;
    return stocks.filter((s) =>
      filter === "crypto" ? s.assetType === "crypto" : s.assetType !== "crypto"
    );
  }, [stocks, filter]);
}
