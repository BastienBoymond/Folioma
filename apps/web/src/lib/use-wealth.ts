"use client";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { buildWealthSummary, createWealthStore } from "@folioma/core";
import type { CurrencyState, PortfolioMeta } from "@folioma/shared-types";
import { api } from "./api";

export function useWealth(userId: number | undefined, refreshKey: unknown, currency: CurrencyState, metadata: PortfolioMeta | null) {
  const portfolioId = metadata?.activeId ?? null;
  const store = useMemo(() => createWealthStore(api, portfolioId), [userId, portfolioId]);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  useEffect(() => { if (userId !== undefined && metadata) void store.load(); }, [store, userId, refreshKey, metadata]);
  useEffect(() => () => store.clear(), [store]);
  const summary = state.data ? buildWealthSummary(state.data, state.enriched, currency) : null;
  return { store, state, summary };
}
