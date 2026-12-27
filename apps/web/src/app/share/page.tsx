"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { TreemapView } from "@/components/Treemap";
import type { ColorMode, SharedPortfolioData } from "@folioma/shared-types";
import { parseSecondaryCurrency, formatCurrency, formatCurrencyChange, SUPPORTED_CURRENCIES, computePortfolioSummary, revalueStock, quoteWarnings, localDay, watchLocalDay, formatDailyChange, DAILY_BASIS_LABEL, dailyCoverageLabel, DAILY_PARTIAL_EXPLANATION } from "@folioma/core";
import { useCurrency } from "@/lib/use-currency";

import { api } from "@/lib/api";

function ShareContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [data, setData] = useState<SharedPortfolioData | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "not_found" | "expired" | "error">(
    "loading",
  );
  const [colorMode, setColorMode] = useState<ColorMode>("daily");
  const [displayCurrency, setDisplayCurrency] = useState("EUR");
  const [secondaryCurrency, setSecondaryCurrency] = useState<string | null>(null);
  const currency = useCurrency(displayCurrency, secondaryCurrency);

  const stocks = (data?.stocks ?? []).map((stock) => revalueStock(stock, currency.rates ?? { EUR: 1 }));
  const holdings = data?.holdings ?? stocks;
  const summary = computePortfolioSummary(stocks, colorMode, currency.convert, holdings);
  const totalValue = !stocks.length && holdings.length ? NaN : summary.totalValue;
  const changeAbs = !stocks.length && holdings.length ? NaN : summary.changeValue;
  const changePct = summary.changePct;
  const dailyNotice = dailyCoverageLabel(summary);
  const warnings = quoteWarnings(holdings, stocks, currency);

  useEffect(() => {
    if (!token) { setStatus("not_found"); return; }
    let request = 0;
    let active = true;
    let loaded = false;
    setData(null);
    setStatus("loading");
    const refresh = async () => {
      const id = ++request;
      const start = localDay().dayStartAt;
      setData((previous) => previous ? { ...previous } : previous);
      try {
        const next = await api.getSharedPortfolio(token, start);
        if (!active || id !== request || start !== localDay().dayStartAt) return;
        loaded = true;
        setData(next);
        setStatus("ok");
      } catch (error) {
        if (!active || id !== request) return;
        const reason = error instanceof Error ? error.message : "error";
        if (reason === "expired" || reason === "not_found") setStatus(reason);
        else if (!loaded) setStatus("error");
        else setData((previous) => previous ? { ...previous, stocks: previous.stocks.map((stock) => ({ ...stock, quoteStatus: "stale" })) } : previous);
      }
    };
    const watcher = watchLocalDay(() => { void refresh(); });
    const resume = () => { if (document.visibilityState === "visible" && !watcher.check()) void refresh(); };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("focus", resume);
    void refresh();
    return () => { active = false; watcher.stop(); document.removeEventListener("visibilitychange", resume); window.removeEventListener("focus", resume); };
  }, [token]);

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

  if (status === "loading") {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center">
        <p className="text-text-muted text-sm">Chargement du portefeuille…</p>
      </div>
    );
  }

  if (status === "not_found") {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center">
        <p className="text-text-muted text-sm">Ce lien de partage est introuvable.</p>
      </div>
    );
  }

  if (status === "expired") {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center">
        <p className="text-text-muted text-sm">Ce lien de partage a expiré.</p>
      </div>
    );
  }

  if (status === "error" || !data) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center">
        <p className="text-text-muted text-sm">Impossible de charger ce portefeuille.</p>
      </div>
    );
  }

  return (
    <div className="share-page h-dvh bg-bg flex flex-col overflow-y-auto">
      <div className="border-b border-border px-4 py-4 flex flex-wrap gap-3 items-center justify-between shrink-0">
        <div>
          <h1 className="text-lg font-semibold text-text">{data.portfolioName}</h1>
          <p className="text-xs text-text-muted mt-0.5">
            Partagé le {formatDate(data.sharedAt)}
            {data.expiresAt
              ? ` · Expire le ${formatDate(data.expiresAt)}`
              : " · Lien permanent"}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xl font-bold text-white tabular-nums">{formatCurrency(totalValue, displayCurrency)}</p>
          <p className={`text-sm font-medium tabular-nums ${!Number.isFinite(changeAbs) || changeAbs === 0 ? "text-text-muted" : changeAbs > 0 ? "text-up" : "text-down"}`}>
            {(colorMode === "daily" ? formatDailyChange : formatCurrencyChange)(changeAbs, changePct, displayCurrency)}
          </p>
          {colorMode === "daily" && <>
            {dailyNotice && <p className="text-xs text-text-muted mt-1" title={DAILY_PARTIAL_EXPLANATION}>{dailyNotice}</p>}
            <p className="text-xs text-text-muted">{DAILY_BASIS_LABEL}</p>
          </>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Devise principale"
            value={displayCurrency}
            onChange={e => { setDisplayCurrency(e.target.value); setSecondaryCurrency(previous => parseSecondaryCurrency(previous, e.target.value)); }}
            className="bg-bg border border-border rounded-lg px-2.5 py-1.5 text-xs text-text outline-none focus:border-accent cursor-pointer"
          >
            {SUPPORTED_CURRENCIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-xs text-text-muted">
            Devise secondaire
            <select aria-label="Devise secondaire" value={secondaryCurrency ?? ""} onChange={e => setSecondaryCurrency(parseSecondaryCurrency(e.target.value, displayCurrency))}
              className="bg-bg border border-border rounded-lg px-2.5 py-1.5 text-xs text-text outline-none focus:border-accent cursor-pointer">
              <option value="">Aucune</option>
              {SUPPORTED_CURRENCIES.filter(code => code !== displayCurrency).map(code => <option key={code} value={code}>{code}</option>)}
            </select>
          </label>
          <button
            onClick={() => setColorMode("daily")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              colorMode === "daily"
                ? "bg-accent text-white"
                : "bg-surface text-text-muted hover:text-text"
            }`}
          >
            Variation journalière
          </button>
          <button
            onClick={() => setColorMode("gainloss")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              colorMode === "gainloss"
                ? "bg-accent text-white"
                : "bg-surface text-text-muted hover:text-text"
            }`}
          >
            Plus / Moins-value
          </button>
        </div>
      </div>

      {warnings.length > 0 && <div className="px-6 py-2 text-xs text-text-muted" role="status">{warnings.map((warning) => <p key={warning}>{warning}</p>)}</div>}
      <div className="flex-1 min-h-0 relative">
        <TreemapView
          stocks={stocks}
          holdings={holdings}
          selectionKey={token ?? "share"}
          totalStockCount={holdings.length}
          colorMode={colorMode}
          currency={currency}
        />
      </div>

      <div className="border-t border-border px-6 py-3 text-center shrink-0">
        <p className="text-xs text-text-muted">
          Partagé via{" "}
          <a href="/" className="text-accent hover:underline">
            Folioma
          </a>
        </p>
      </div>
    </div>
  );
}

export default function SharePage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-bg flex items-center justify-center">
        <p className="text-text-muted text-sm">Chargement…</p>
      </div>
    }>
      <ShareContent />
    </Suspense>
  );
}
