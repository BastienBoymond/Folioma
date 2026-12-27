"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { api } from "./api";
import { enrichStock, collectSectorIsins, revalueStock, localDay, watchLocalDay } from "@folioma/core";
import type {
  UserStock,
  HoldingInput,
  EnrichedStock,
  PortfolioMeta,
  ColorMode,
  AssetFilter,
  StockQuote,
} from "@folioma/shared-types";

export function usePortfolio(rates: Record<string, number> = { EUR: 1 }) {
  const [portfolioMeta, setPortfolioMeta] = useState<PortfolioMeta | null>(null);
  const [stocks, setStocks] = useState<UserStock[]>([]);
  const [enrichedStocks, setEnrichedStocks] = useState<EnrichedStock[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [colorMode, setColorMode] = useState<ColorMode>("daily");
  const [assetFilter, setAssetFilter] = useState<AssetFilter>("all");

  const requestId = useRef(0);
  const switchQueue = useRef<Promise<void>>(Promise.resolve());
  const metaRef = useRef(portfolioMeta);
  metaRef.current = portfolioMeta;

  const loadAll = useCallback(async () => {
    const currentRequest = ++requestId.current;
    const dayStartAt = localDay().dayStartAt;
    setLoading(true);
    setLoadError("");
    try {
      await switchQueue.current.catch(() => {});
      const meta = await api.getPortfolioMeta();
      if (currentRequest !== requestId.current) return;
      if (metaRef.current?.activeId !== meta.activeId) { setStocks([]); setEnrichedStocks([]); }
      metaRef.current = meta;
      setPortfolioMeta(meta);

      if (!meta.activeId) {
        setStocks([]);
        setEnrichedStocks([]);
        return;
      }

      const userStocks = await api.getStocks(meta.activeId);
      if (currentRequest !== requestId.current) return;
      setStocks(userStocks);

      if (userStocks.length === 0) {
        setEnrichedStocks([]);
        return;
      }

      const quotes = await api.fetchQuotes(
        userStocks.map((s) => ({ code: s.code, assetType: s.assetType })), dayStartAt
      );

      const sectors = await api.getSectors(collectSectorIsins(quotes as (StockQuote | null)[]));

      const enriched: EnrichedStock[] = [];
      for (let i = 0; i < userStocks.length; i++) {
        const q = quotes[i] as StockQuote | null;
        if (!q) continue;
        const isin = q.info?.isin?.toUpperCase();
        enriched.push(enrichStock(userStocks[i], q, (isin && sectors[isin]) || undefined));
      }
      if (currentRequest === requestId.current && dayStartAt === localDay().dayStartAt) setEnrichedStocks(enriched);
    } catch (err) {
      console.error("Failed to load portfolio:", err);
      if (currentRequest === requestId.current) {
        setLoadError("Actualisation impossible. Vos dernières données restent affichées. Réessayez avec Actualiser.");
        setEnrichedStocks((stocks) => stocks.map((stock) => ({ ...stock, quoteStatus: "stale" })));
      }
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
    const refresh = () => { setEnrichedStocks((stocks) => [...stocks]); void loadAll(); };
    const watcher = watchLocalDay(refresh);
    const resume = () => { if (document.visibilityState === "visible") { if (!watcher.check()) refresh(); } };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("focus", resume);
    return () => { watcher.stop(); document.removeEventListener("visibilitychange", resume); window.removeEventListener("focus", resume); ++requestId.current; };
  }, [loadAll]);

  const switchPortfolio = useCallback(async (id: string) => {
    const switchRequest = ++requestId.current;
    if (metaRef.current) {
      metaRef.current = { ...metaRef.current, activeId: id };
      setPortfolioMeta(metaRef.current);
    }
    setLoading(true);
    setStocks([]);
    setEnrichedStocks([]);
    switchQueue.current = switchQueue.current.catch(() => {}).then(() => api.setActivePortfolio(id));
    try {
      await switchQueue.current;
      if (switchRequest === requestId.current) await loadAll();
    } catch {
      if (switchRequest === requestId.current) {
        await loadAll();
        setLoadError("Impossible de changer de portefeuille. Réessayez.");
      }
    }
  }, [loadAll]);

  const createPortfolio = useCallback(async (name: string) => {
    await api.createPortfolio(name);
    await loadAll();
  }, [loadAll]);

  const renamePortfolio = useCallback(async (portfolioId: string, name: string) => {
    await api.renamePortfolio(portfolioId, name);
    setPortfolioMeta(meta => meta ? { ...meta, portfolios: meta.portfolios.map(p => p.id === portfolioId ? { ...p, name } : p) } : meta);
  }, []);

  const deletePortfolio = useCallback(async (portfolioId: string) => {
    if (!metaRef.current || metaRef.current.portfolios.length < 2) throw new Error("Conservez au moins un portefeuille.");
    await api.deletePortfolio(portfolioId);
    if (metaRef.current.activeId === portfolioId) await loadAll();
  }, [loadAll]);

  const addStock = useCallback(async (portfolioId: string, input: HoldingInput) => {
    await api.addStock(portfolioId, input.code, input.shares, input.costBasis, input.assetType, input.costBasisCurrency);
    if (metaRef.current?.activeId === portfolioId) await loadAll();
  }, [loadAll]);

  const updateStock = useCallback(async (portfolioId: string, stockId: string, data: { shares?: number; costBasis?: number; costBasisCurrency?: string }) => {
    await api.updateStock(portfolioId, stockId, data);
    if (metaRef.current?.activeId === portfolioId) {
      setStocks(stocks => stocks.map(stock => stock.id === stockId ? { ...stock, ...data } : stock));
      await loadAll();
    }
  }, [loadAll]);

  const removeStock = useCallback(async (portfolioId: string, stockId: string) => {
    await api.removeStock(portfolioId, stockId);
    if (metaRef.current?.activeId === portfolioId) {
      setStocks(stocks => stocks.filter(stock => stock.id !== stockId));
      setEnrichedStocks(stocks => stocks.filter(stock => stock.id !== stockId));
      await loadAll();
    }
  }, [loadAll]);

  const cycleFilter = useCallback(() => {
    setAssetFilter((f) =>
      f === "all" ? "stock" : f === "stock" ? "crypto" : "all"
    );
  }, []);

  const toggleColorMode = useCallback(() => {
    setColorMode((m) => (m === "daily" ? "gainloss" : "daily"));
  }, []);

  const valuedStocks = useMemo(() => {
    const holdings = new Map(stocks.map(stock => [stock.id, stock]));
    return enrichedStocks.flatMap(stock => {
      const holding = holdings.get(stock.id);
      return holding ? [revalueStock(stock, rates, holding)] : [];
    });
  }, [enrichedStocks, stocks, rates]);

  const filteredStocks =
    assetFilter === "all"
      ? valuedStocks
      : valuedStocks.filter((e) =>
          assetFilter === "crypto"
            ? e.assetType === "crypto"
            : e.assetType !== "crypto"
        );

  return {
    portfolioMeta,
    stocks,
    enrichedStocks: valuedStocks,
    filteredStocks,
    loading,
    loadError,
    colorMode,
    assetFilter,
    loadAll,
    switchPortfolio,
    createPortfolio,
    renamePortfolio,
    deletePortfolio,
    addStock,
    updateStock,
    removeStock,
    cycleFilter,
    toggleColorMode,
  };
}
