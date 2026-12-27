"use client";
import { useState, useEffect } from "react";
import { api } from "./api";
import { createCurrencyState } from "@folioma/core";
import type { CurrencyState } from "@folioma/shared-types";
export type { CurrencyState };

export function useCurrency(displayCurrency: string, secondaryCurrency: string | null = null): CurrencyState {
  const [state, setState] = useState(api.ratesStore.getSnapshot);
  useEffect(() => {
    const unsubscribe = api.ratesStore.subscribe(() => setState(api.ratesStore.getSnapshot()));
    setState(api.ratesStore.getSnapshot());
    void api.ratesStore.refresh();
    const timer = setInterval(() => { void api.ratesStore.refresh(); }, 60_000);
    return () => { unsubscribe(); clearInterval(timer); };
  }, []);
  return createCurrencyState(state, displayCurrency, secondaryCurrency);
}
