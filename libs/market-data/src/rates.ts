import type { ExchangeRates, MarketStorage, RateState } from "@folioma/shared-types";

export function isExchangeRates(value: unknown): value is ExchangeRates {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<ExchangeRates>;
  return data.base === "EUR" && !!data.rates && data.rates.EUR === 1 &&
    Object.values(data.rates).every((v) => typeof v === "number" && Number.isFinite(v) && v > 0) &&
    Object.keys(data.rates).length > 1 && typeof data.updatedAt === "string" && Number.isFinite(Date.parse(data.updatedAt)) &&
    (data.expiresAt === undefined || Number.isFinite(data.expiresAt)) &&
    (data.status === undefined || data.status === "fresh" || data.status === "stale");
}

export function createRateStore(load: () => Promise<ExchangeRates>, storage?: MarketStorage, now = Date.now) {
  let state: RateState = { rates: { EUR: 1 }, status: "loading" };
  let expiresAt = 0;
  let retryAt = 0;
  let hydrated = false;
  let pending: Promise<RateState> | null = null;
  const listeners = new Set<() => void>();
  const notify = (next: RateState) => { state = next; listeners.forEach((fn) => fn()); };
  const key = "exchange-rates:v2";
  async function refresh(): Promise<RateState> {
    if (pending) return pending;
    if ((state.status === "fresh" && now() < expiresAt) || now() < retryAt) return state;
    pending = (async () => {
      if (!hydrated) {
        hydrated = true;
        try {
          const saved = await storage?.get(key);
          if (isExchangeRates(saved)) {
            expiresAt = saved.expiresAt ?? 0;
            notify({ rates: saved.rates, updatedAt: saved.updatedAt, status: now() < expiresAt ? "fresh" : "stale" });
          }
        } catch { /* Continue with a network refresh. */ }
      }
      if (state.status === "fresh" && now() < expiresAt) return state;
      try {
        const data = await load();
        if (!isExchangeRates(data)) throw new Error("Taux de change invalides");
        expiresAt = data.expiresAt ?? now() + 60 * 60 * 1000;
        const status = data.status === "stale" || expiresAt <= now() ? "stale" : "fresh";
        if (status === "stale") retryAt = now() + 60_000;
        notify({ rates: data.rates, updatedAt: data.updatedAt, status });
        if (state.status === "fresh") {
          try { await storage?.set(key, { ...data, expiresAt }); } catch { /* Keep the validated in-memory rates. */ }
        }
      } catch {
        retryAt = now() + 60_000;
        notify({ ...state, status: state.updatedAt ? "stale" : "unavailable" });
      }
      return state;
    })().finally(() => { pending = null; });
    return pending;
  }
  return { refresh, getSnapshot: () => state, subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; } };
}
