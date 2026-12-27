import { useUiStore } from "../store/useUiStore";
import { useAppStore } from "../store/useAppStore";
import { useMemo } from "react";
import type { EnrichedStock, ColorMode } from "@folioma/shared-types";
import { computePortfolioSummary } from "@folioma/core";
import type { PortfolioSummary } from "@folioma/core";
import { useCurrency } from "./useCurrency";

export type { PortfolioSummary };

export function usePortfolioSummary(
  stocks: EnrichedStock[],
  colorMode: ColorMode
): PortfolioSummary {
  const { convert, displayCurrency, rates } = useCurrency();

  const holdings = useAppStore((state) => state.portfolio);
  const filter = useUiStore((state) => state.assetFilter);
  return useMemo(() => computePortfolioSummary(stocks, colorMode, convert, holdings.filter((s) => filter === "all" || (s.assetType === "crypto" ? "crypto" : "stock") === filter)), [
    holdings, filter,
    stocks,
    colorMode,
    displayCurrency,
    rates,
  ]);
}
