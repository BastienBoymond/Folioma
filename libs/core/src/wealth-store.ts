import type { EnrichedStock, ManualAsset, ManualAssetInput, StockQuote, UserStock, WealthData } from "@folioma/shared-types";
import { enrichStock } from "./enrich.js";
import { validateManualAsset } from "./wealth.js";

export interface WealthSource {
  getWealth(): Promise<WealthData>;
  fetchQuotes(stocks: UserStock[]): Promise<(StockQuote | null)[]>;
  addManualAsset(input: ManualAssetInput): Promise<ManualAsset>;
  updateManualAsset(id: string, input: ManualAssetInput): Promise<ManualAsset>;
  removeManualAsset(id: string): Promise<void>;
}
export interface WealthState {
  data: WealthData | null;
  enriched: EnrichedStock[];
  loading: boolean;
  error: string | null;
}

/** One instance per session and selected portfolio. Superseded requests cannot publish. */
export function createWealthStore(source: WealthSource, portfolioId: string | null) {
  let state: WealthState = { data: null, enriched: [], loading: false, error: null };
  let request = 0;
  let session = 0;
  const listeners = new Set<() => void>();
  function publish(next: WealthState) { state = next; listeners.forEach(listener => listener()); }
  async function load() {
    const current = ++request;
    publish({ ...state, loading: true, error: null });
    try {
      const collection = await source.getWealth();
      if (current !== request) return;
      const data: WealthData = {
        ...collection,
        portfolios: collection.portfolios.filter(portfolio => portfolio.id === portfolioId),
      };
      const holdings = data.portfolios.flatMap(portfolio => portfolio.stocks);
      const quotes = holdings.length ? await source.fetchQuotes(holdings).catch(() => []) : [];
      if (current !== request) return;
      const enriched = holdings.flatMap((stock, index) => {
        const quote = quotes[index];
        return quote ? [enrichStock(stock, quote)] : [];
      });
      publish({ data, enriched, loading: false, error: null });
    } catch (error) {
      if (current === request) publish({ ...state, loading: false, error: error instanceof Error ? error.message : "Impossible de charger le patrimoine." });
    }
  }
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    load,
    clear() { ++session; ++request; publish({ data: null, enriched: [], loading: false, error: null }); },
    async save(input: ManualAssetInput, id?: string) {
      const currentSession = session;
      const error = validateManualAsset(input);
      if (error) throw new Error(error);
      const clean = { ...input, name: input.name.trim() };
      if (id) await source.updateManualAsset(id, clean);
      else await source.addManualAsset(clean);
      if (currentSession === session) await load();
    },
    async remove(id: string) { const currentSession = session; await source.removeManualAsset(id); if (currentSession === session) await load(); },
  };
}
export type WealthStore = ReturnType<typeof createWealthStore>;
