import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { buildWealthSummary, createWealthStore } from "@folioma/core";
import { createPortfolioManager } from "@folioma/portfolio-manager";
import { asyncStorageAdapter } from "../services/storage-adapter";
import { fetchQuotes } from "../services/quote-service";
import * as api from "../services/api";
import { useAuthStore } from "../store/useAuthStore";
import { useAppStore } from "../store/useAppStore";
import { useCurrency } from "./useCurrency";

const local = createPortfolioManager(asyncStorageAdapter);
export function useWealth() {
  const userId = useAuthStore(state => state.user?.id);
  const portfolio = useAppStore(state => state.portfolio);
  const enriched = useAppStore(state => state.enrichedStocks);
  const meta = useAppStore(state => state.portfolioMeta);
  const currency = useCurrency();
  const portfolioId = meta?.activeId ?? null;
  const store = useMemo(() => createWealthStore(userId === undefined ? { ...local, fetchQuotes } : api, portfolioId), [userId, portfolioId]);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  useFocusEffect(useCallback(() => { if (meta) void store.load(); }, [store, portfolio, enriched, meta]));
  useEffect(() => () => store.clear(), [store]);
  return { store, state, currency, summary: state.data ? buildWealthSummary(state.data, state.enriched, currency) : null };
}
