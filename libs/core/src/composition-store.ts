import type { CompositionLoader, CompositionRequestOptions, FundComposition } from "@folioma/shared-types";

export interface CompositionState {
  status: "idle" | "loading" | "ready" | "error";
  compositions: FundComposition[];
  error: string | null;
}

/** One instance per session/portfolio. Disposed requests cannot repopulate it. */
export function createCompositionStore(load: CompositionLoader, options: CompositionRequestOptions = {}) {
  let state: CompositionState = { status: "idle", compositions: [], error: null };
  let version = 0;
  let controller: AbortController | undefined;
  const listeners = new Set<() => void>();
  const set = (next: CompositionState) => { state = next; for (const listener of listeners) listener(); };
  const reset = () => { version++; controller?.abort(); set({ status: "idle", compositions: [], error: null }); };
  return {
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    getSnapshot: () => state,
    reset,
    async refresh(isins: string[]) {
      const current = ++version;
      controller?.abort(); controller = new AbortController();
      set({ status: "loading", compositions: [], error: null });
      try {
        const compositions = isins.length ? await load(isins, controller.signal, options) : [];
        if (current === version) set({ status: "ready", compositions, error: null });
      } catch (error) {
        if (current === version) set({ status: "error", compositions: [], error: error instanceof Error ? error.message : "Analyse indisponible. Réessayez." });
      }
    },
  };
}
