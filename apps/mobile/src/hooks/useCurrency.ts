import { useState, useEffect } from "react";
import { ratesStore } from "../services/api";
import { useUiStore } from "../store/useUiStore";
import { createCurrencyState } from "@folioma/core";
import type { CurrencyState } from "@folioma/shared-types";
export type { CurrencyState };

export function useCurrency(): CurrencyState {
  const displayCurrency = useUiStore((s) => s.displayCurrency);
  const secondaryCurrency = useUiStore((s) => s.secondaryCurrency);
  const [state, setState] = useState(ratesStore.getSnapshot);
  useEffect(() => {
    const unsubscribe = ratesStore.subscribe(() => setState(ratesStore.getSnapshot()));
    setState(ratesStore.getSnapshot());
    void ratesStore.refresh();
    const timer = setInterval(() => { void ratesStore.refresh(); }, 60_000);
    return () => { unsubscribe(); clearInterval(timer); };
  }, []);
  return createCurrencyState(state, displayCurrency, secondaryCurrency);
}
