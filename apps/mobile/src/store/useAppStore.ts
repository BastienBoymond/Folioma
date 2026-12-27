import { create } from "zustand";
import type {
  UserStock,
  EnrichedStock,
  PortfolioMeta,
} from "@folioma/shared-types";
import { createPortfolioManager } from "@folioma/portfolio-manager";
import { enrichStock, collectSectorIsins, revalueStock, localDay } from "@folioma/core";
import { asyncStorageAdapter } from "../services/storage-adapter";
import { fetchQuotes as fetchLocalQuotes } from "../services/quote-service";
import * as api from "../services/api";
import { updateWidgetData } from "../services/widget-bridge";
import { useAuthStore } from "./useAuthStore";

let quoteRequestId = 0;
let portfolioRequestId = 0;
let switchQueue: Promise<void> = Promise.resolve();

const pm = createPortfolioManager(asyncStorageAdapter);

/** Helper: check if user is logged in from auth store */
function isLoggedIn(): boolean {
  return useAuthStore.getState().loggedIn;
}

interface AppState {
  portfolioMeta: PortfolioMeta | null;
  portfolio: UserStock[];
  enrichedStocks: EnrichedStock[];
  isLoading: boolean;
  refreshError: string;

  // Init
  init: () => Promise<void>;
  refreshAccount: () => Promise<void>;

  // Portfolio meta actions
  loadPortfolioMeta: () => Promise<void>;
  switchPortfolio: (id: string) => Promise<void>;
  createPortfolio: (name: string) => Promise<void>;
  deletePortfolio: (id: string) => Promise<void>;
  renamePortfolio: (id: string, name: string) => Promise<void>;

  // Stock actions
  fetchAndEnrich: () => Promise<void>;
  addStock: (
    code: string,
    shares: number,
    costBasis: number,
    assetType?: "stock" | "crypto",
    costBasisCurrency?: string
  ) => Promise<void>;
  updateStock: (
    id: string,
    data: Partial<Pick<UserStock, "shares" | "costBasis" | "costBasisCurrency">>
  ) => Promise<void>;
  removeStock: (id: string) => Promise<void>;
}

export const useAppStore = create<AppState>((set, get) => ({
  portfolioMeta: null,
  portfolio: [],
  enrichedStocks: [],
  isLoading: false,
  refreshError: "",

  refreshAccount: async () => {
    if (!isLoggedIn()) { await get().fetchAndEnrich(); return; }
    const request = ++portfolioRequestId;
    ++quoteRequestId;
    set({ isLoading: true, refreshError: "" });
    try {
      await switchQueue.catch(() => {});
      // Resolve the active portfolio again: an assistant may have deleted it.
      const meta = await api.getPortfolioMeta();
      const portfolio = meta.activeId ? await api.getStocks(meta.activeId) : [];
      if (request !== portfolioRequestId) return;
      set({ portfolioMeta: meta, portfolio, enrichedStocks: [] });
      await get().fetchAndEnrich();
    } catch {
      // Preserve the last loaded data on a temporary network failure.
      if (request === portfolioRequestId) set({ refreshError: "Actualisation impossible. Vos dernières données restent affichées. Réessayez." });
    } finally {
      if (request === portfolioRequestId) set({ isLoading: false });
    }
  },

  init: async () => {
    const request = ++portfolioRequestId;
    ++quoteRequestId;
    set({ enrichedStocks: [], isLoading: false });
    try {
      if (isLoggedIn()) {
        // ── Server mode ──
        let meta = await api.getPortfolioMeta();
        if (meta.portfolios.length === 0) {
          await api.createPortfolio("Mon portefeuille");
          meta = await api.getPortfolioMeta();
        }

        const portfolio = meta.activeId
          ? await api.getStocks(meta.activeId)
          : [];
        if (request !== portfolioRequestId) return;
        set({ portfolioMeta: meta, portfolio });

        if (portfolio.length > 0) {
          await get().fetchAndEnrich();
        }
      } else {
        // ── Local mode ──
        await pm.migrateIfNeeded();

        let meta = await pm.getPortfolioMeta();
        if (!meta) {
          await pm.createPortfolio("Mon portefeuille");
          meta = await pm.getPortfolioMeta();
        }

        const portfolio = await pm.getPortfolio();
        if (request !== portfolioRequestId) return;
        set({ portfolioMeta: meta, portfolio });

        if (portfolio.length > 0) {
          await get().fetchAndEnrich();
        }
      }
    } catch (err) {
      if (request !== portfolioRequestId) return;
      console.error("Init failed:", err);
      set({
        portfolioMeta: { portfolios: [], activeId: "" },
        portfolio: [],
      });
    }
  },

  loadPortfolioMeta: async () => {
    if (isLoggedIn()) {
      const meta = await api.getPortfolioMeta();
      set({ portfolioMeta: meta });
    } else {
      const meta = await pm.getPortfolioMeta();
      set({ portfolioMeta: meta });
    }
  },

  switchPortfolio: async (id: string) => {
    const request = ++portfolioRequestId;
    ++quoteRequestId;
    set({ enrichedStocks: [], portfolio: [], isLoading: true });
    const loggedIn = isLoggedIn();
    try {
      switchQueue = switchQueue.catch(() => {}).then(() => loggedIn ? api.setActivePortfolio(id) : pm.setActivePortfolio(id));
      await switchQueue;
      if (request !== portfolioRequestId) return;
      const meta = loggedIn ? await api.getPortfolioMeta() : await pm.getPortfolioMeta();
      const portfolio = loggedIn ? await api.getStocks(id) : await pm.getPortfolio(id);
      if (request !== portfolioRequestId) return;
      set({ portfolioMeta: meta, portfolio });
      await get().fetchAndEnrich();
    } finally {
      if (request === portfolioRequestId) set({ isLoading: false });
    }
  },

  createPortfolio: async (name: string) => {
    const request = ++portfolioRequestId;
    ++quoteRequestId;
    set({ isLoading: false });
    if (isLoggedIn()) {
      await api.createPortfolio(name);
      const meta = await api.getPortfolioMeta();
      const portfolio = meta.activeId
        ? await api.getStocks(meta.activeId)
        : [];
      if (request !== portfolioRequestId) return;
      set({ portfolioMeta: meta, portfolio, enrichedStocks: [] });
    } else {
      await pm.createPortfolio(name);
      const meta = await pm.getPortfolioMeta();
      const portfolio = await pm.getPortfolio();
      if (request !== portfolioRequestId) return;
      set({ portfolioMeta: meta, portfolio, enrichedStocks: [] });
    }
  },

  deletePortfolio: async (id: string) => {
    const request = ++portfolioRequestId;
    ++quoteRequestId;
    set({ isLoading: false });
    if (isLoggedIn()) {
      await api.deletePortfolio(id);
      const meta = await api.getPortfolioMeta();
      const portfolio = meta.activeId
        ? await api.getStocks(meta.activeId)
        : [];
      if (request !== portfolioRequestId) return;
      set({ portfolioMeta: meta, portfolio, enrichedStocks: [] });
      if (portfolio.length > 0) {
        await get().fetchAndEnrich();
      }
    } else {
      await pm.deletePortfolio(id);
      const meta = await pm.getPortfolioMeta();
      const portfolio = await pm.getPortfolio();
      if (request !== portfolioRequestId) return;
      set({ portfolioMeta: meta, portfolio, enrichedStocks: [] });
      if (portfolio.length > 0) {
        await get().fetchAndEnrich();
      }
    }
  },

  renamePortfolio: async (id: string, name: string) => {
    if (isLoggedIn()) {
      await api.renamePortfolio(id, name);
      const meta = await api.getPortfolioMeta();
      set({ portfolioMeta: meta });
    } else {
      await pm.renamePortfolio(id, name);
      const meta = await pm.getPortfolioMeta();
      set({ portfolioMeta: meta });
    }
  },

  fetchAndEnrich: async () => {
    const { portfolio } = get();
    if (portfolio.length === 0) {
      set({ enrichedStocks: [] });
      return;
    }

    const requestId = ++quoteRequestId;
    const dayStartAt = localDay().dayStartAt;
    const portfolioId = get().portfolioMeta?.activeId;
    set({ isLoading: true, enrichedStocks: get().enrichedStocks.map((stock) => ({ ...stock })) });
    try {
      // Use backend quotes when logged in, local crawlers when not
      const quotes = isLoggedIn()
        ? await api.fetchQuotes(portfolio, dayStartAt)
        : await fetchLocalQuotes(portfolio, dayStartAt);

      // Outside the branch above: sectors are needed logged out too
      const fx = await api.ratesStore.refresh();
      const sectors = await api.getSectors(collectSectorIsins(quotes));

      const enriched: EnrichedStock[] = [];
      for (let i = 0; i < portfolio.length; i++) {
        const quote = quotes[i];
        if (quote) {
          const isin = quote.info?.isin?.toUpperCase();
          enriched.push(enrichStock(portfolio[i], quote, (isin && sectors[isin]) || undefined, fx.rates));
        }
      }
      if (requestId !== quoteRequestId || portfolioId !== get().portfolioMeta?.activeId || dayStartAt !== localDay().dayStartAt) return;
      set({ enrichedStocks: enriched });
    } catch (err) {
      console.error("Failed to fetch quotes:", err);
      if (requestId === quoteRequestId && portfolioId === get().portfolioMeta?.activeId) {
        set({ enrichedStocks: get().enrichedStocks.map((stock) => ({ ...stock, quoteStatus: "stale" })) });
      }
    } finally {
      if (requestId === quoteRequestId) {
        set({ isLoading: false });
        const { portfolioMeta, enrichedStocks } = get();
        if (portfolioId === portfolioMeta?.activeId) {
          const activeName = portfolioMeta?.portfolios.find((p) => p.id === portfolioId)?.name ?? "Portefeuille";
          void updateWidgetData(enrichedStocks, activeName, "daily", portfolio, api.ratesStore.getSnapshot());
        }
      }
    }
  },

  addStock: async (code, shares, costBasis, assetType, costBasisCurrency = "EUR") => {
    const target = get().portfolioMeta?.activeId;
    if (!target) return;
    const request = portfolioRequestId;
    const loggedIn = isLoggedIn();
    if (loggedIn) await api.addStock(target, code, shares, costBasis, assetType, costBasisCurrency);
    else await pm.addStock(code, shares, costBasis, assetType, costBasisCurrency, target);
    const portfolio = loggedIn ? await api.getStocks(target) : await pm.getPortfolio(target);
    if (request !== portfolioRequestId) return;
    set({ portfolio });
    await get().fetchAndEnrich();
  },

  updateStock: async (id, data) => {
    const target = get().portfolioMeta?.activeId;
    if (!target) return;
    const request = portfolioRequestId;
    const loggedIn = isLoggedIn();
    if (loggedIn) await api.updateStock(target, id, data);
    else await pm.updateStock(id, data, target);
    const portfolio = loggedIn ? await api.getStocks(target) : await pm.getPortfolio(target);
    if (request !== portfolioRequestId) return;
    set({ portfolio });
    await get().fetchAndEnrich();
  },

  removeStock: async (id) => {
    const target = get().portfolioMeta?.activeId;
    if (!target) return;
    const request = portfolioRequestId;
    const loggedIn = isLoggedIn();
    if (loggedIn) await api.removeStock(target, id);
    else await pm.removeStock(id, target);
    const portfolio = loggedIn ? await api.getStocks(target) : await pm.getPortfolio(target);
    if (request !== portfolioRequestId) return;
    set({ portfolio });
    await get().fetchAndEnrich();
  },
}));

api.ratesStore.subscribe(() => {
  const fx = api.ratesStore.getSnapshot();
  const rates = fx.rates;
  useAppStore.setState((state) => ({ enrichedStocks: state.enrichedStocks.map((stock) => revalueStock(stock, rates)) }));
  const state = useAppStore.getState();
  const name = state.portfolioMeta?.portfolios.find((entry) => entry.id === state.portfolioMeta?.activeId)?.name ?? "Portefeuille";
  void updateWidgetData(state.enrichedStocks, name, "daily", state.portfolio, fx);
});
