import type { EtfFee, FundComposition, PremiumAnalysisContext, PremiumAnalysisProps } from "@folioma/shared-types";
import { analysisSelection } from "./premium-analysis.js";
import { ETF_CATALOG } from "./etf-fees.js";

interface State {
  status: "loading" | "ready" | "error" | "forbidden";
  context: PremiumAnalysisContext | null;
  selected: string[];
  fees: EtfFee[];
  compositions: FundComposition[];
  feesLoading: boolean;
  compositionsLoading: boolean;
  error: string | null;
  feesError: string | null;
  compositionsError: string | null;
  candidate: string;
  amount: string;
  estimates: boolean;
}
export function createPremiumAnalysis(props: PremiumAnalysisProps) {
  let state: State = { status: "loading", context: null, selected: [], fees: [], compositions: [], feesLoading: false, compositionsLoading: false,
    error: null, feesError: null, compositionsError: null, candidate: ETF_CATALOG[0].isin, amount: "1000", estimates: true };
  let initialized = false;
  let revision = 0, compositionRevision = 0, controller: AbortController | undefined, compositionController: AbortController | undefined;
  const listeners = new Set<() => void>();
  const set = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach(listener => listener()); };
  function cancel() { revision++; compositionRevision++; controller?.abort(); compositionController?.abort(); }
  function failure(error: unknown, scope: "error" | "feesError" | "compositionsError") {
    if (error && typeof error === "object" && "status" in error && [401,403].includes(Number(error.status))) {
      cancel(); set({ status: "forbidden", context: null, selected: [], fees: [], compositions: [], feesLoading: false, compositionsLoading: false, error: "Votre accès Premium a expiré. Reconnectez-vous ou vérifiez votre abonnement." });
    } else set({ [scope]: error instanceof Error ? error.message : "Données indisponibles. Réessayez." });
  }
  async function compositions() {
    if (!state.context || !props.premium || state.status !== "ready") return;
    const current = ++compositionRevision, lifecycle = revision;
    compositionController?.abort(); compositionController = new AbortController();
    set({ compositions: [], compositionsLoading: true, compositionsError: null });
    try {
      const isins = [...new Set([...analysisSelection(state.context, state.selected).isins, state.candidate])];
      const data = await props.loadCompositions(isins, compositionController.signal, { includeEstimates: state.estimates });
      if (current === compositionRevision && lifecycle === revision) set({ compositions: data, compositionsLoading: false });
    } catch (error) {
      if (current === compositionRevision && lifecycle === revision) { set({ compositionsLoading: false }); failure(error, "compositionsError"); }
    }
  }
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    dispose: cancel,
    async refresh() {
      if (!props.premium) return;
      cancel(); const current = revision;
      controller = new AbortController(); const signal = controller.signal;
      set({ status: "loading", context: null, compositions: [], fees: [], error: null, feesError: null, compositionsError: null, feesLoading: true, compositionsLoading: false });
      try {
        const context = await props.load(signal);
        if (current !== revision) return;
        const selected = state.selected.filter(id => context.portfolios.some(portfolio => portfolio.id === id));
        if (!initialized && context.portfolios.some(portfolio => portfolio.id === props.initialPortfolioId)) selected.push(props.initialPortfolioId!);
        initialized = true;
        set({ context, selected, status: "ready" });
        const fees = (async () => {
          try {
            const isins = [...new Set([...ETF_CATALOG.map(entry => entry.isin), ...analysisSelection(context, context.portfolios.map(portfolio => portfolio.id)).isins])];
            const data = await props.loadFees(isins, signal);
            if (current === revision) set({ fees: data, feesLoading: false });
          } catch (error) { if (current === revision) { set({ feesLoading: false }); failure(error, "feesError"); } }
        })();
        await Promise.all([fees, compositions()]);
      } catch (error) { if (current === revision) { set({ status: "error", feesLoading: false }); failure(error, "error"); } }
    },
    select(id: string) { if (state.context?.portfolios.some(portfolio => portfolio.id === id)) { set({ selected: state.selected.includes(id) ? state.selected.filter(value => value !== id) : [...state.selected, id] }); void compositions(); } },
    candidate(isin: string) { if (ETF_CATALOG.some(entry => entry.isin === isin)) { set({ candidate: isin }); void compositions(); } },
    amount(value: string) { set({ amount: value }); },
    estimates(value: boolean) { set({ estimates: value }); void compositions(); },
  };
}
