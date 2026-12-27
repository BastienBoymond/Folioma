"use client";

import { parseSecondaryCurrency, parseTreemapGrouping, dailyCoverageLabel, formatDailyChange, formatCurrency, formatCurrencyChange, computePortfolioSummary, quoteWarnings } from "@folioma/core";

import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { countPageView, trackAnalytics } from "@/lib/analytics";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { usePortfolio } from "@/lib/use-portfolio";
import { useWealth } from "@/lib/use-wealth";
import { WealthCard, WealthView } from "@/components/WealthView";
import { useCurrency } from "@/lib/use-currency";
import type { EnrichedStock, UserStock, HoldingInput, TreemapGrouping } from "@folioma/shared-types";

import "@/components/Dashboard.css";
import { Sidebar, type DashboardView } from "@/components/Sidebar";
import { TreemapView } from "@/components/Treemap";
import { PortfolioView } from "@/components/PortfolioView";
import { StockModal } from "@/components/StockModal";
import { ArticlePanel } from "@/components/ArticlePanel";
import { HistoryView } from "@/components/HistoryView";
import { DividendCalendarView } from "@/components/DividendCalendarView";
import { AllocationView } from "@/components/AllocationView";
import { RendementCryptoView } from "@/components/RendementCryptoView";
import { useDialog } from "@/components/DialogModal";
import { ShareModal } from "@/components/ShareModal";
import { SimulationView } from "@/components/SimulationView";
import { PortfolioImportView } from "@/components/PortfolioImportView";
import { DashboardWelcome } from "@/components/DashboardWelcome";
import { Loader2, BarChart3, CalendarDays } from "lucide-react";
import type { ImportedHolding } from "@folioma/shared-types";

export default function DashboardPage() {
  const router = useRouter();
  const { user } = useAuth();
  const dialog = useDialog();

  // UI state
  const [activeView, setActiveView] = useState<DashboardView>("home");
  const [initialInsights, setInitialInsights] = useState(false);
  const [initialPlanner, setInitialPlanner] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("view") === "etf") { setInitialInsights(true); setActiveView("allocation"); }
    if (new URLSearchParams(window.location.search).get("view") === "contribution") { setInitialPlanner(true); setActiveView("allocation"); }
  }, []);
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => { mainRef.current?.scrollTo({ top: 0 }); }, [activeView]);
  useEffect(() => {
    void countPageView("/dashboard", activeView);
    const track = () => { void trackAnalytics("view_changed", "/dashboard", activeView); };
    track(); window.addEventListener("folioma:consent", track);
    return () => window.removeEventListener("folioma:consent", track);
  }, [activeView]);
  const [treemapGrouping, setTreemapGrouping] = useState<TreemapGrouping>("positions");
  useEffect(() => { setTreemapGrouping(parseTreemapGrouping(localStorage.getItem("folioma_treemap_grouping"))); }, []);
  const handleTreemapGrouping = useCallback((grouping: TreemapGrouping) => {
    setTreemapGrouping(grouping);
    localStorage.setItem("folioma_treemap_grouping", grouping);
  }, []);
  const [displayCurrency, setDisplayCurrency] = useState(() =>
    typeof window !== "undefined"
      ? (localStorage.getItem("folioma_display_currency") ?? "EUR")
      : "EUR"
  );

  const [secondaryCurrency, setSecondaryCurrency] = useState<string | null>(null);
  useEffect(() => {
    setSecondaryCurrency(parseSecondaryCurrency(localStorage.getItem("folioma_secondary_currency"), localStorage.getItem("folioma_display_currency") ?? "EUR"));
  }, []);
  const handleSecondaryCurrencyChange = useCallback((value: string | null) => {
    const next = parseSecondaryCurrency(value, displayCurrency);
    setSecondaryCurrency(next);
    if (next) localStorage.setItem("folioma_secondary_currency", next);
    else localStorage.removeItem("folioma_secondary_currency");
  }, [displayCurrency]);
  const currency = useCurrency(displayCurrency, secondaryCurrency);
  const portfolio = usePortfolio(currency.rates);
  const wealth = useWealth(user?.id, portfolio.stocks, currency, portfolio.portfolioMeta);

  const handleCurrencyChange = useCallback((c: string) => {
    setDisplayCurrency(c);
    localStorage.setItem("folioma_display_currency", c);
    if (secondaryCurrency === c) {
      setSecondaryCurrency(null);
      localStorage.removeItem("folioma_secondary_currency");
    }
  }, [secondaryCurrency]);

  // Snapshot the target and form values when opening; quote refreshes cannot reset a draft.
  const [editing, setEditing] = useState<{ portfolioId: string; portfolioName: string; stock?: UserStock; stockName?: string } | null>(null);
  const [importTarget, setImportTarget] = useState<{ id: string; name: string } | null>(null);
  const [notice, setNotice] = useState<{ portfolioId: string; message: string } | null>(null);
  const [actionError, setActionError] = useState("");
  const activePortfolioId = portfolio.portfolioMeta?.activeId;
  useEffect(() => { setEditing(null); setImportTarget(null); setNotice(null); setActiveView(view => view === "import" ? "portfolio" : view); }, [activePortfolioId]);

  // Article panel
  const [articleStock, setArticleStock] = useState<EnrichedStock | null>(null);

  // Share modal
  const [shareModalOpen, setShareModalOpen] = useState(false);

  // Derived values
  const treemapHoldings = useMemo(() => portfolio.stocks.filter(stock => portfolio.assetFilter === "all" || (stock.assetType === "crypto" ? "crypto" : "stock") === portfolio.assetFilter), [portfolio.stocks, portfolio.assetFilter]);
  const portfolioInfo = useMemo(() => {
    const managing = activeView === "portfolio" || activeView === "import";
    const list = managing ? portfolio.enrichedStocks : portfolio.filteredStocks;
    const filter = managing ? "all" : portfolio.assetFilter;

    const holdings = portfolio.stocks.filter((s) => filter === "all" || (s.assetType === "crypto" ? "crypto" : "stock") === filter);
    const summary = computePortfolioSummary(
      list,
      portfolio.colorMode,
      currency.convert,
      holdings,
    );
    const { totalValue, changeValue, changePct } = summary;
    return {
      dailyNotice: dailyCoverageLabel(summary),
      totalText: formatCurrency(totalValue, currency.displayCurrency),
      changeText: holdings.length ? (portfolio.colorMode === "daily" ? formatDailyChange : formatCurrencyChange)(changeValue, changePct, currency.displayCurrency) : "",
      neutral: !Number.isFinite(changeValue) || changeValue === 0,
      isUp: changeValue >= 0,
    };
  }, [activeView, portfolio.enrichedStocks, portfolio.filteredStocks, portfolio.stocks, portfolio.assetFilter, portfolio.colorMode, currency]);

  // Handlers
  const openAdd = useCallback(() => {
    const meta = portfolio.portfolioMeta;
    const current = meta?.portfolios.find(p => p.id === meta.activeId);
    if (!current) return;
    setActiveView("portfolio");
    setEditing({ portfolioId: current.id, portfolioName: current.name });
  }, [portfolio.portfolioMeta]);

  const openEdit = useCallback((stock: UserStock) => {
    const meta = portfolio.portfolioMeta;
    const current = meta?.portfolios.find(p => p.id === meta.activeId);
    if (!current) return;
    setEditing({ portfolioId: current.id, portfolioName: current.name, stock: { ...stock }, stockName: portfolio.enrichedStocks.find(s => s.id === stock.id)?.name });
  }, [portfolio.portfolioMeta, portfolio.enrichedStocks]);

  const openImport = useCallback(() => {
    const meta = portfolio.portfolioMeta;
    const current = meta?.portfolios.find(p => p.id === meta.activeId);
    if (!current) return;
    setImportTarget({ id: current.id, name: current.name });
    setActiveView("import");
  }, [portfolio.portfolioMeta]);

  const handlePortfolioChange = useCallback((id: string) => {
    setEditing(null); setImportTarget(null); setNotice(null); setActionError("");
    if (activeView === "import") setActiveView("portfolio");
    void portfolio.switchPortfolio(id);
  }, [activeView, portfolio.switchPortfolio]);

  const handleCreatePortfolio = useCallback(async () => {
    const isPremium = user?.tier === "paid";
    const atLimit = (portfolio.portfolioMeta?.portfolios.length ?? 0) >= 1;
    if (atLimit && !isPremium) {
      router.push("/pricing");
      return;
    }
    const name = await dialog.prompt({
      title: "Nouveau portefeuille",
      placeholder: "Nom du portefeuille",
      confirmLabel: "Créer",
    });
    if (!name) return;
    try { await portfolio.createPortfolio(name); }
    catch { setActionError("Impossible de créer le portefeuille. Réessayez."); }
  }, [user, portfolio, router]);

  const handleTreemapClick = useCallback((stock: EnrichedStock) => {
    setArticleStock(stock);
  }, []);

  const handleViewChange = useCallback(
    (view: DashboardView) => {
      setActiveView(view);
    },
    []
  );

  const portfolioId = portfolio.portfolioMeta?.activeId ?? "none";
  const emptyPortfolio = !!portfolio.portfolioMeta && !portfolio.loading && !portfolio.loadError && portfolio.stocks.length === 0;
  const assetTypes = useMemo(
    () =>
      Object.fromEntries(
        portfolio.enrichedStocks.map((s) => [s.id, s.assetType ?? "stock"])
      ),
    [portfolio.enrichedStocks]
  );

  if (portfolio.loading && !portfolio.portfolioMeta) {
    return (
      <div className="min-h-dvh flex flex-col gap-4 items-center justify-center" role="status">
        <Loader2 size={28} className="animate-spin text-accent" aria-hidden="true" />
        <p className="text-sm text-text-muted">Chargement de votre portefeuille…</p>
      </div>
    );
  }

  return (
    <div className="dashboard-shell">
      {/* Left sidebar */}
      <Sidebar
        portfolioMeta={portfolio.portfolioMeta}
        totalText={portfolioInfo.totalText}
        changeText={portfolioInfo.changeText}
        changeUp={portfolioInfo.isUp}
        changeNeutral={portfolioInfo.neutral}
        dailyNotice={portfolioInfo.dailyNotice}
        colorMode={portfolio.colorMode}
        assetFilter={portfolio.assetFilter}
        activeView={activeView}
        userTier={user?.tier ?? "free"}
        billingEnabled={user?.billingEnabled !== false}
        onPortfolioChange={handlePortfolioChange}
        onCreatePortfolio={handleCreatePortfolio}
        onFilterClick={portfolio.cycleFilter}
        onToggleMode={portfolio.toggleColorMode}
        onViewChange={handleViewChange}
        onRefresh={() => { void portfolio.loadAll(); void wealth.store.load(); }}
        onAccountClick={() => router.push("/account")}
        onShareClick={() => setShareModalOpen(true)}
        displayCurrency={displayCurrency}
        secondaryCurrency={secondaryCurrency}
        onSecondaryCurrencyChange={handleSecondaryCurrencyChange}
        onCurrencyChange={handleCurrencyChange}
      />

      {/* Main content */}
      <main ref={mainRef} className="dashboard-main" id="dashboard-content">
        {(portfolio.loadError || actionError) && <p role="alert" className="px-5 py-3 text-sm text-down bg-surface border-b border-border">{actionError || portfolio.loadError}</p>}
        {((activeView === "home" && !emptyPortfolio) || activeView === "treemap") && <WealthCard {...wealth} currency={currency} onOpen={() => { setActiveView("wealth"); void wealth.store.load(); }} />}
        {activeView !== "wealth" && activeView !== "portfolio" && !portfolio.loading && quoteWarnings(portfolio.stocks, portfolio.enrichedStocks, currency).length > 0 && (
          <div role="status" className="px-4 py-2 text-xs text-text-muted bg-surface border-b border-border max-h-32 overflow-auto">
            {quoteWarnings(portfolio.stocks, portfolio.enrichedStocks, currency).map((message) => <p key={message}>{message}</p>)}
          </div>
        )}
        {activeView === "home" && emptyPortfolio ? <DashboardWelcome onAdd={openAdd} onImport={openImport} /> : activeView === "home" ? (
          /* Home view: treemap + side widgets */
          <div className="dashboard-overview">
            {/* Treemap (takes ~65%) */}
            <div className="dashboard-overview-map">
              <TreemapView
                key={portfolioId}
                stocks={portfolio.filteredStocks}
                holdings={treemapHoldings}
                selectionKey={`${portfolioId}:${portfolio.assetFilter}`}
                grouping={treemapGrouping}
                onGroupingChange={handleTreemapGrouping}
                totalStockCount={portfolio.stocks.length}
                colorMode={portfolio.colorMode}
                currency={currency}
                onStockClick={handleTreemapClick}
                onAddStock={openAdd}
              />
            </div>

            {/* Right widgets panel */}
            <div className="dashboard-widgets">
              {/* History widget — takes ~65% */}
              <section className="dashboard-history-widget" aria-label="Historique du portefeuille">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-border shrink-0">
                  <div className="flex items-center gap-2 text-xs font-semibold text-text-muted uppercase tracking-wider">
                    <BarChart3 size={13} />
                    Historique
                  </div>
                  <button
                    onClick={() => setActiveView("history")}
                    className="text-xs text-accent hover:text-accent/80 transition-colors font-medium"
                  >
                    Voir tout →
                  </button>
                </div>
                <div className="flex-1 min-h-0 flex flex-col">
                  {portfolioId ? (
                    <HistoryView
                      portfolioId={portfolioId}
                      assetFilter={portfolio.assetFilter}
                      assetTypes={assetTypes}
                      currency={currency}
                    />
                  ) : (
                    <div className="h-full flex items-center justify-center text-text-muted text-sm">
                      Aucun portefeuille
                    </div>
                  )}
                </div>
              </section>

              {/* Dividends widget — takes ~35% */}
              <section className="dashboard-dividends-widget" aria-label="Dividendes du portefeuille">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-border shrink-0">
                  <div className="flex items-center gap-2 text-xs font-semibold text-text-muted uppercase tracking-wider">
                    <CalendarDays size={13} />
                    Dividendes
                  </div>
                  <button
                    onClick={() => setActiveView("dividends")}
                    className="text-xs text-accent hover:text-accent/80 transition-colors font-medium"
                  >
                    Voir tout →
                  </button>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto">
                  {portfolioId ? (
                    <DividendCalendarView portfolioId={portfolioId} currency={currency} refreshKey={portfolio.enrichedStocks.map(s => `${s.id}:${s.shares}`).join("|")} compact />
                  ) : (
                    <div className="h-full flex items-center justify-center text-text-muted text-sm">
                      Aucun portefeuille
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>
        ) : activeView === "portfolio" && portfolio.portfolioMeta ? (
          <PortfolioView key={portfolio.portfolioMeta.activeId} stocks={portfolio.stocks} enrichedStocks={portfolio.enrichedStocks}
            metadata={portfolio.portfolioMeta} currency={currency} loading={portfolio.loading}
            notice={notice?.portfolioId === portfolio.portfolioMeta.activeId ? notice.message : undefined}
            onAdd={openAdd} onImport={openImport} onEdit={openEdit} onRemove={portfolio.removeStock}
            onRename={portfolio.renamePortfolio} onDeletePortfolio={portfolio.deletePortfolio} onSwitch={handlePortfolioChange} />
        ) : activeView === "treemap" ? (
          <TreemapView
            key={portfolioId}
            stocks={portfolio.filteredStocks}
            holdings={treemapHoldings}
            selectionKey={`${portfolioId}:${portfolio.assetFilter}`}
            grouping={treemapGrouping}
            onGroupingChange={handleTreemapGrouping}
            totalStockCount={portfolio.stocks.length}
            colorMode={portfolio.colorMode}
            currency={currency}
            onStockClick={handleTreemapClick}
            onAddStock={openAdd}
          />
        ) : activeView === "wealth" ? (
          <WealthView key={user?.id} {...wealth} currency={currency} onPortfolio={(id) => { setActiveView("portfolio"); handlePortfolioChange(id); }} />
        ) : activeView === "allocation" ? (
          <AllocationView key={`${user?.id}:${user?.tier}`} scopeKey={`${portfolioId}:${portfolio.assetFilter}`} premium={user?.tier === "paid"}
            insights={{ premium: user?.tier === "paid", scopeKey: `${user?.id}:${user?.tier}:${portfolioId}`, initialPortfolioId: portfolioId ?? undefined, load: api.getPremiumAnalysis, loadFees: api.getEtfFees, loadCompositions: api.getEtfCompositions, onUpgrade: () => router.push("/pricing") }}
            initialInsights={initialInsights} initialPlanner={initialPlanner} planner={portfolioId ? { premium: user?.tier === "paid", scopeKey: `${user?.id}:${user?.tier}:${portfolioId}`, load: signal => api.getContributionPlan(portfolioId, signal), save: (settings, signal) => api.saveContributionPlan(portfolioId, settings, signal), onUpgrade: () => router.push("/pricing") } : undefined}
            loadCompositions={api.getEtfCompositions} onUpgrade={() => router.push("/pricing")} holdings={portfolio.stocks}
            stocks={portfolio.enrichedStocks} currency={currency} assetFilter={portfolio.assetFilter} loading={portfolio.loading} />
        ) : activeView === "earn" ? (
          <RendementCryptoView stocks={portfolio.enrichedStocks} currency={currency} />
        ) : activeView === "history" && portfolioId ? (
          <HistoryView
            portfolioId={portfolioId}
            assetFilter={portfolio.assetFilter}
            assetTypes={assetTypes}
            currency={currency}
          />
        ) : activeView === "dividends" && portfolioId ? (
          <DividendCalendarView portfolioId={portfolioId} currency={currency} refreshKey={portfolio.enrichedStocks.map(s => `${s.id}:${s.shares}`).join("|")} />
        ) : activeView === "simulation" && portfolioId ? (
          <SimulationView
            key={portfolioId}
            holdings={portfolio.stocks}
            loading={portfolio.loading}
            portfolioId={portfolioId}
            enrichedStocks={portfolio.enrichedStocks}
            currency={currency}
          />
        ) : activeView === "import" && importTarget ? (
          <PortfolioImportView key={importTarget.id} portfolioName={importTarget.name} onBack={() => setActiveView("portfolio")}
            onImport={async (holdings: ImportedHolding[]) => {
              for (const h of holdings) {
                await portfolio.addStock(importTarget.id, { code: h.isin, shares: h.quantity, costBasis: h.averageBuyIn, assetType: h.assetType, costBasisCurrency: h.costBasisCurrency ?? "EUR" });
              }
            }}
          />
        ) : null}
      </main>

      {editing && editing.portfolioId === activePortfolioId && <StockModal
        key={`${editing.portfolioId}:${editing.stock?.id ?? "new"}`}
        stock={editing.stock} stockName={editing.stockName} portfolioName={editing.portfolioName}
        onClose={() => setEditing(current => current === editing ? null : current)}
        onSubmit={async (input: HoldingInput) => {
          if (editing.stock) await portfolio.updateStock(editing.portfolioId, editing.stock.id, { shares: input.shares, costBasis: input.costBasis, costBasisCurrency: input.costBasisCurrency });
          else await portfolio.addStock(editing.portfolioId, input);
          setNotice({ portfolioId: editing.portfolioId, message: editing.stock ? "Actif modifié." : "Actif ajouté au portefeuille." });
        }}
      />}

      {articleStock && (
        <ArticlePanel
          stock={portfolio.enrichedStocks.find((s) => s.id === articleStock.id) ?? { ...articleStock, quoteStatus: "stale" }}
          isPremium={user?.tier === "paid"}
          currency={currency}
          onClose={() => setArticleStock(null)}
          onUpgrade={() => {
            setArticleStock(null);
            router.push("/pricing");
          }}
        />
      )}

      {/* Share modal */}
      {shareModalOpen && portfolio.portfolioMeta && (
        <ShareModal
          portfolioId={portfolio.portfolioMeta.activeId}
          portfolioName={
            portfolio.portfolioMeta.portfolios.find(
              (p) => p.id === portfolio.portfolioMeta!.activeId
            )?.name ?? "Portefeuille"
          }
          onClose={() => setShareModalOpen(false)}
        />
      )}

      {/* Loading overlay */}
      {portfolio.loading && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-40 pointer-events-none">
          <Loader2 size={28} className="animate-spin text-white" />
        </div>
      )}
    </div>
  );
}
