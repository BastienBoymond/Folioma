"use client";

import { secondaryStockAmounts, formatDailyPercent, lastSessionLabel, DAILY_BASIS_LABEL, dailyPercent, formatPurchasePrice, formatCurrency, formatPercent } from "@folioma/core";

import { useState, useEffect } from "react";
import type { EnrichedStock, DividendInfo } from "@folioma/shared-types";
import type { Article } from "@folioma/api-client";
import { Modal } from "./ui/Modal";
import { api } from "@/lib/api";
import type { CurrencyState } from "@/lib/use-currency";
import {
  X,
  ExternalLink,
  Lock,
  Bot,
  Loader2,
  DollarSign,
  ChevronDown,
  Newspaper,
} from "lucide-react";

interface Props {
  stock: EnrichedStock;
  isPremium: boolean;
  currency: CurrencyState;
  onClose: () => void;
  onUpgrade: () => void;
}

export function ArticlePanel({ stock, isPremium, currency, onClose, onUpgrade }: Props) {
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState("");
  const [sentiment, setSentiment] = useState<"bullish" | "bearish" | "">("");
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState("");
  const [hasNewArticles, setHasNewArticles] = useState(false);

  const [dividendInfo, setDividendInfo] = useState<DividendInfo | null>(null);
  const [dividendLoading, setDividendLoading] = useState(false);
  const [dividendExpanded, setDividendExpanded] = useState(false);

  const plSign = stock.gainLossPercent >= 0 ? "+" : "";
  const secondary = secondaryStockAmounts(stock, currency);
  const plConverted =
    currency.convert(stock.totalValue, stock.currency) -
    currency.convert(stock.totalCost, stock.costBasisCurrency ?? "EUR");
  const externalUrl =
    stock.assetType === "crypto"
      ? `https://www.binance.com/trade/${stock.code}_USDT`
      : `https://www.boursorama.com/cours/${stock.code}/`;

  useEffect(() => {
    setLoading(true);
    setError("");
    setArticles([]);
    setSummary("");
    setSentiment("");
    setSummaryError("");
    setHasNewArticles(false);
    setDividendInfo(null);
    setDividendExpanded(false);

    const assetType = stock.assetType ?? "stock";

    if (assetType !== "crypto") {
      setDividendLoading(true);
      api
        .getDividendInfo(stock.code, stock.name, stock.currentPrice, stock.currency)
        .then(setDividendInfo)
        .catch(() => setDividendInfo(null))
        .finally(() => setDividendLoading(false));
    }

    const articlesP = api.getArticles(stock.code, assetType, stock.name);
    const cachedP = isPremium
      ? api.getCachedSummary(stock.code)
      : Promise.resolve({ cached: false as const });

    Promise.all([articlesP, cachedP])
      .then(([fetched, cached]) => {
        setArticles(fetched);
        if (cached.cached && "summary" in cached && cached.summary) {
          setSummary(cached.summary);
          setSentiment(cached.sentiment ?? "bullish");
          if (fetched.length > 0 && cached.lastArticleDate) {
            const latest = Math.max(
              ...fetched.map((a) => new Date(a.publishedAt).getTime())
            );
            setHasNewArticles(latest > new Date(cached.lastArticleDate).getTime());
          }
        } else if (fetched.length > 0) {
          setHasNewArticles(true);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [stock.code, stock.assetType, stock.name, isPremium]);

  const handleGenerate = async () => {
    if (!isPremium) return;
    setSummaryLoading(true);
    setSummaryError("");
    try {
      const result = await api.getAiSummary(
        stock.code,
        stock.assetType ?? "stock",
        stock.name
      );
      setSummary(result.summary);
      setSentiment(result.sentiment);
      setHasNewArticles(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erreur";
      setSummaryError(
        msg === "PREMIUM_REQUIRED"
          ? "Abonnement Premium requis pour le résumé IA."
          : msg
      );
    } finally {
      setSummaryLoading(false);
    }
  };

  return (
    <Modal onClose={onClose} ariaLabel={stock.name} panelClassName="article-panel max-w-2xl p-0 shadow-2xl">
        {/* ── Header ── */}
        <div className="flex items-start justify-between px-4 sm:px-6 py-4 border-b border-border shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <h2 className="text-base font-bold text-white truncate">{stock.name}</h2>
              <span className="text-[10px] bg-border/60 px-1.5 py-0.5 rounded text-text-muted shrink-0">
                {stock.assetType === "crypto" ? "Crypto" : "Action"}
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-2">
              <div className="min-w-0">
                <span className="text-2xl font-bold text-white tabular-nums">{currency.fmt(stock.currentPrice, stock.currency)}</span>
                {secondary && <span className="secondary-amount">{secondary.price}</span>}
              </div>
              <span
                className={`text-sm font-semibold tabular-nums ${
                  !Number.isFinite(dailyPercent(stock)) || dailyPercent(stock) === 0 ? "text-text-muted" : dailyPercent(stock) > 0 ? "text-up" : "text-down"
                }`}
              >
                {formatDailyPercent(dailyPercent(stock))}
              </span>
            </div>
            <p className="text-xs text-text-muted">{DAILY_BASIS_LABEL}</p>
            {lastSessionLabel(stock) && <p className="text-xs text-text-muted">{lastSessionLabel(stock)}</p>}
          </div>
          <div className="flex items-center gap-1 shrink-0 ml-4">
            <a
              href={externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 rounded-lg hover:bg-border/50 text-text-muted hover:text-text transition-colors"
              title="Ouvrir sur Boursorama"
            >
              <ExternalLink size={16} />
            </a>
            <button
              onClick={onClose}
              aria-label="Fermer"
              className="p-2 rounded-lg hover:bg-border/50 text-text-muted hover:text-text transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {stock.quoteStatus === "stale" && <p className="px-6 py-2 text-xs text-text-muted">Dernier cours connu{stock.quoteFetchedAt ? ` · ${new Date(stock.quoteFetchedAt).toLocaleString("fr-FR")}` : ""}</p>}
        {/* ── Key metrics strip ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-border shrink-0">
          {[
            { label: "Quantité", value: `${stock.shares} ${stock.assetType === "crypto" ? "u." : "act."}` },
            { label: "PRU", value: formatPurchasePrice(stock.costBasis, stock.costBasisCurrency ?? "EUR") },
            { label: "Valeur", value: currency.fmt(stock.totalValue, stock.currency), secondaryValue: secondary?.total },
            {
              label: "P&L",
              secondaryValue: secondary?.profit,
              value: formatPercent(stock.gainLossPercent),
              colored: true,
              up: plConverted >= 0,
              sub: `${plConverted >= 0 ? "+" : ""}${formatCurrency(plConverted, currency.displayCurrency)}`,
            },
          ].map(({ label, value, colored, up, sub, secondaryValue }) => (
            <div key={label} className="min-w-0 px-3 sm:px-5 py-3 border-r border-border last:border-r-0 [overflow-wrap:anywhere]">
              <p className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-0.5">
                {label}
              </p>
              <p className={`text-sm font-bold tabular-nums ${colored ? (up ? "text-up" : "text-down") : "text-white"}`}>
                {value}
              </p>
              {sub && (
                <p className={`text-xs tabular-nums ${up ? "text-up" : "text-down"}`}>{sub}</p>
              )}
              {secondaryValue && <span className="secondary-amount">{secondaryValue}</span>}
            </div>
          ))}
        </div>

        {/* ── Scrollable body ── */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          {/* AI Summary */}
          <div className="px-4 sm:px-6 py-4 border-b border-border">
            <div className="flex items-center gap-2 mb-3">
              <Bot size={15} className="text-accent" />
              <span className="text-sm font-semibold text-white">Résumé IA</span>
              {sentiment && (
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    sentiment === "bullish"
                      ? "bg-up/10 text-up"
                      : "bg-down/10 text-down"
                  }`}
                >
                  {sentiment === "bullish" ? "▲ Bullish" : "▼ Bearish"}
                </span>
              )}
            </div>

            {!isPremium ? (
              <button
                onClick={onUpgrade}
                className="w-full flex items-center gap-2 p-3 rounded-xl bg-border/20 hover:bg-border/40 text-text-muted hover:text-text transition-colors text-sm"
              >
                <Lock size={14} />
                Passer en Premium pour le résumé IA
              </button>
            ) : (
              <>
                {summary && (
                  <p className="text-sm text-text leading-relaxed">{summary}</p>
                )}
                {summaryError && (
                  <p className="text-sm text-accent">{summaryError}</p>
                )}
                {hasNewArticles && (
                  <button
                    onClick={handleGenerate}
                    disabled={summaryLoading}
                    className="mt-2 w-full py-2 bg-accent/10 hover:bg-accent/20 text-accent text-sm font-medium rounded-xl transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {summaryLoading ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        Analyse en cours…
                      </>
                    ) : summary ? (
                      "Regénérer le résumé"
                    ) : (
                      "Générer le résumé IA"
                    )}
                  </button>
                )}
              </>
            )}
          </div>

          {/* Dividends */}
          {stock.assetType !== "crypto" && (
            <div className="px-4 sm:px-6 py-4 border-b border-border">
              <div className="flex items-center gap-2 mb-3">
                <DollarSign size={15} className="text-up" />
                <span className="text-sm font-semibold text-white">Dividendes</span>
              </div>

              {dividendLoading && (
                <div className="flex items-center gap-2 text-text-muted text-sm">
                  <Loader2 size={13} className="animate-spin" />
                  Chargement…
                </div>
              )}

              {!dividendLoading && dividendInfo && dividendInfo.history.length > 0 && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-3 rounded-xl bg-bg/60 border border-border/50">
                      <p className="text-[10px] text-text-muted uppercase tracking-wide mb-1">Dernier dividende</p>
                      <p className="text-sm font-bold text-white tabular-nums">{dividendInfo.lastAmount?.toFixed(2)} € / action</p>
                    </div>
                    {dividendInfo.annualYield !== null && (
                      <div className="p-3 rounded-xl bg-bg/60 border border-border/50">
                        <p className="text-[10px] text-text-muted uppercase tracking-wide mb-1">Rendement annuel</p>
                        <p className="text-sm font-bold text-up tabular-nums">{dividendInfo.annualYield.toFixed(2)}%</p>
                      </div>
                    )}
                    {dividendInfo.nextExDate && (
                      <div className="p-3 rounded-xl bg-bg/60 border border-border/50">
                        <p className="text-[10px] text-text-muted uppercase tracking-wide mb-1">Prochain détachement</p>
                        <p className="text-sm font-bold text-white">
                          {new Date(dividendInfo.nextExDate).toLocaleDateString("fr-FR", {
                            day: "numeric", month: "long",
                          })}
                        </p>
                      </div>
                    )}
                    <div className="p-3 rounded-xl bg-bg/60 border border-border/50">
                      <p className="text-[10px] text-text-muted uppercase tracking-wide mb-1">Revenu estimé ({stock.shares} act.)</p>
                      <p className="text-sm font-bold text-accent tabular-nums">
                        {formatCurrency((dividendInfo.lastAmount ?? 0) * stock.shares, "EUR")}
                      </p>
                    </div>
                  </div>

                  {dividendInfo.history.length > 1 && (
                    <>
                      <button
                        onClick={() => setDividendExpanded(!dividendExpanded)}
                        className="text-xs text-text-muted hover:text-text transition-colors flex items-center gap-1"
                      >
                        {dividendExpanded ? "Masquer" : "Voir"} l&apos;historique ({dividendInfo.history.length} ans)
                        <ChevronDown size={13} className={`transition-transform ${dividendExpanded ? "rotate-180" : ""}`} />
                      </button>
                      {dividendExpanded && (
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-text-muted text-left">
                              <th className="pb-2 font-semibold">Exercice</th>
                              <th className="pb-2 font-semibold">Détachement</th>
                              <th className="pb-2 font-semibold text-right">Montant</th>
                            </tr>
                          </thead>
                          <tbody>
                            {dividendInfo.history.slice(0, 10).map((d) => (
                              <tr key={d.fiscalYear} className="border-t border-border/30">
                                <td className="py-1.5 text-white">{d.fiscalYear}</td>
                                <td className="py-1.5 text-text-muted">
                                  {new Date(d.exDate).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}
                                </td>
                                <td className="py-1.5 text-white text-right tabular-nums">{d.amount.toFixed(2)} €</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </>
                  )}
                </div>
              )}

              {!dividendLoading && (!dividendInfo || dividendInfo.history.length === 0) && (
                <p className="text-sm text-text-muted">Aucun dividende trouvé pour {stock.name}</p>
              )}
            </div>
          )}

          {/* Articles */}
          <div className="px-6 py-5">
            <div className="flex items-center gap-2 mb-4">
              <Newspaper size={15} className="text-text-muted" />
              <span className="text-sm font-semibold text-white">Actualités</span>
              {!loading && articles.length > 0 && (
                <span className="text-xs text-text-muted">{articles.length} articles</span>
              )}
            </div>

            {loading && (
              <div className="flex items-center gap-2 text-text-muted text-sm py-4">
                <Loader2 size={14} className="animate-spin" />
                Chargement des articles…
              </div>
            )}

            {error && <p className="text-sm text-accent">{error}</p>}

            {!loading && !error && articles.length === 0 && (
              <p className="text-sm text-text-muted">Aucun article trouvé pour {stock.name}</p>
            )}

            <div className="space-y-2">
              {articles.map((article, i) => (
                <a
                  key={i}
                  href={article.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block p-4 rounded-xl bg-bg/50 border border-border/50 hover:border-border hover:bg-bg/80 transition-colors group"
                >
                  <div className="flex items-center gap-2 text-xs text-text-muted mb-1.5">
                    <span className="font-medium">{article.source}</span>
                    <span>·</span>
                    <span>
                      {new Date(article.publishedAt).toLocaleDateString("fr-FR", {
                        day: "numeric", month: "short",
                      })}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-white group-hover:text-accent transition-colors leading-snug mb-1">
                    {article.title}
                  </p>
                  {(article.content || article.description) && (
                    <p className="text-xs text-text-muted leading-relaxed line-clamp-2">
                      {(article.content || article.description).slice(0, 300)}
                    </p>
                  )}
                </a>
              ))}
            </div>
          </div>
        </div>
    </Modal>
  );
}
