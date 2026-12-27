"use client";

import { useEffect, useState, useMemo } from "react";
import { api } from "@/lib/api";
import { formatCurrency } from "@folioma/core";
import type { CurrencyState } from "@/lib/use-currency";
import type { EnrichedStock } from "@folioma/shared-types";
import { RefreshCw, AlertCircle, Lock, Zap, Check } from "lucide-react";

interface Props {
  stocks: EnrichedStock[];
  currency: CurrencyState;
}

interface StakingOption {
  duration: number;
  apy: number;
  soldOut: boolean;
}

interface AssetRates {
  flexible: number | null;
  staking: StakingOption[];
}

type Period = "daily" | "monthly" | "yearly";

// key format: "flex" | "staking:30"
type RowKey = string;

function apyToEarnings(value: number, apy: number, period: Period): number {
  if (period === "daily") return (value * apy) / 365;
  if (period === "monthly") return (value * apy) / 12;
  return value * apy;
}

const PERIOD_LABELS: { id: Period; label: string }[] = [
  { id: "daily", label: "/ jour" },
  { id: "monthly", label: "/ mois" },
  { id: "yearly", label: "/ an" },
];

function bestKey(r: AssetRates): RowKey {
  let bestApy = r.flexible ?? -1;
  let key: RowKey = "flex";
  for (const s of r.staking) {
    if (!s.soldOut && s.apy > bestApy) {
      bestApy = s.apy;
      key = `staking:${s.duration}`;
    }
  }
  return key;
}

function apyForKey(r: AssetRates, key: RowKey): number | null {
  if (key === "flex") return r.flexible;
  const dur = parseInt(key.split(":")[1], 10);
  return r.staking.find((s) => s.duration === dur)?.apy ?? null;
}

export function RendementCryptoView({ stocks, currency }: Props) {
  const cryptos = useMemo(
    () => stocks.filter((s) => s.assetType === "crypto"),
    [stocks],
  );

  const [rates, setRates] = useState<Record<string, AssetRates>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [period, setPeriod] = useState<Period>("monthly");
  // per-asset selected row key
  const [selections, setSelections] = useState<Record<string, RowKey>>({});

  const symbolKey = cryptos.map((s) => s.code).join(",");

  useEffect(() => {
    if (cryptos.length === 0) return;
    setLoading(true);
    setError(false);
    api
      .getEarnRates(cryptos.map((s) => s.code.toUpperCase()))
      .then((r) => {
        setRates(r);
        // Auto-select best for each asset
        const auto: Record<string, RowKey> = {};
        for (const [sym, rates] of Object.entries(r)) {
          auto[sym] = bestKey(rates);
        }
        setSelections(auto);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [symbolKey]);

  const select = (sym: string, key: RowKey) =>
    setSelections((prev) => ({ ...prev, [sym]: key }));

  // Totals based on current selections
  const totals = useMemo(() => {
    let total = 0;
    for (const s of cryptos) {
      const sym = s.code.toUpperCase();
      const r = rates[sym];
      const key = selections[sym];
      if (!r || !key) continue;
      const apy = apyForKey(r, key);
      if (apy !== null) total += currency.convert(apyToEarnings(s.totalValue, apy, period), s.currency);
    }
    return total;
  }, [cryptos, rates, selections, period, currency]);

  if (cryptos.length === 0) {
    return (
      <div className="h-full flex items-center justify-center text-text-muted text-sm">
        Aucun actif crypto dans ce portefeuille
      </div>
    );
  }

  return (
    <div className="earn-view h-full overflow-y-auto p-6">
      {/* Header */}
      <div className="earn-heading mb-6 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white">Rendement Crypto</h2>
          <p className="text-sm text-text-muted mt-0.5">
            Taux Binance Earn & Staking · cliquez pour choisir votre stratégie
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {loading && <RefreshCw size={14} className="text-text-muted animate-spin" />}
          <div className="flex rounded-lg border border-border overflow-hidden">
            {PERIOD_LABELS.map(({ id, label }) => (
              <button
                key={id}
                onClick={() => setPeriod(id)}
                className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                  period === id ? "bg-accent text-white" : "text-text-muted hover:text-text hover:bg-border/50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 text-sm text-down mb-4">
          <AlertCircle size={14} /> Impossible de récupérer les taux Binance
        </div>
      )}

      {/* Selection summary */}
      {totals > 0 && (
        <div className="bg-surface border border-border rounded-xl px-5 py-4 mb-6 max-w-sm">
          <p className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-0.5">
            Ma sélection {PERIOD_LABELS.find((p) => p.id === period)?.label}
          </p>
          <p className="text-2xl font-bold text-up tabular-nums">{formatCurrency(totals, currency.displayCurrency)}</p>
        </div>
      )}

      {/* Per-asset */}
      <div className="space-y-5 max-w-3xl">
        {cryptos.map((s) => {
          const sym = s.code.toUpperCase();
          const r = rates[sym];
          const selectedKey = selections[sym] ?? "flex";

          const rows: { key: RowKey; icon: React.ReactNode; label: string; duration: string; apy: number | null; soldOut: boolean }[] = [];

          if (r) {
            rows.push({
              key: "flex",
              icon: <Zap size={12} className="text-accent shrink-0" />,
              label: "Flexible Earn",
              duration: "Sans blocage",
              apy: r.flexible,
              soldOut: false,
            });
            for (const opt of r.staking) {
              rows.push({
                key: `staking:${opt.duration}`,
                icon: <Lock size={12} className="text-text-muted shrink-0" />,
                label: "Staking",
                duration: opt.duration === 0 ? "Flexible" : `${opt.duration} jours`,
                apy: opt.apy,
                soldOut: opt.soldOut,
              });
            }
          }

          const selectedApy = r ? apyForKey(r, selectedKey) : null;

          return (
            <div key={sym} className="bg-surface border border-border rounded-xl overflow-hidden">
              {/* Asset header */}
              <div className="earn-asset-header px-4 py-3 border-b border-border flex items-center justify-between">
                <div>
                  <span className="font-bold text-white">{sym}</span>
                  <span className="text-text-muted text-sm ml-2">{s.name}</span>
                </div>
                <div className="earn-asset-values flex items-center gap-3 text-sm tabular-nums">
                  <span className="text-text-muted">
                    {s.shares.toLocaleString("fr-FR", { maximumSignificantDigits: 6 })} {sym}
                  </span>
                  <span className="text-white font-medium">{currency.fmt(s.totalValue, s.currency)}</span>
                  {selectedApy !== null && (
                    <span className="text-up font-semibold">
                      {currency.fmt(apyToEarnings(s.totalValue, selectedApy, period), s.currency)}
                      <span className="text-text-muted font-normal ml-1 text-xs">
                        {PERIOD_LABELS.find((p) => p.id === period)?.label}
                      </span>
                    </span>
                  )}
                </div>
              </div>

              {!r ? (
                <div className="px-4 py-3 text-sm text-text-muted">Chargement…</div>
              ) : (
                <div className="divide-y divide-border/30">
                  {rows.map((row) => {
                    const isSelected = selectedKey === row.key;
                    const isBest = row.key === bestKey(r);
                    const canSelect = row.apy !== null && !row.soldOut;
                    const euros = row.apy !== null ? apyToEarnings(s.totalValue, row.apy, period) : null;
                    const flexApy = r.flexible ?? 0;
                    const diff = row.apy !== null && row.key !== "flex" ? row.apy - flexApy : null;

                    return (
                      <div
                        key={row.key}
                        role="button"
                        tabIndex={canSelect ? 0 : -1}
                        aria-pressed={isSelected}
                        aria-disabled={!canSelect}
                        onKeyDown={event => { if (canSelect && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); select(sym, row.key); } }}
                        onClick={() => canSelect && select(sym, row.key)}
                        className={`earn-strategy flex items-center gap-3 px-4 py-3 transition-colors ${
                          !canSelect ? "opacity-40" : "cursor-pointer hover:bg-border/10"
                        } ${isSelected ? "bg-accent/8" : ""}`}
                      >
                        {/* Check indicator */}
                        <div className={`earn-check w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                          isSelected ? "bg-accent border-accent" : "border-border"
                        }`}>
                          {isSelected && <Check size={10} className="text-white" strokeWidth={3} />}
                        </div>

                        {/* Icon + label */}
                        <div className="earn-strategy-name flex items-center gap-1.5 w-36 shrink-0">
                          {row.icon}
                          <span className={`text-sm font-medium ${isSelected ? "text-white" : "text-text-muted"}`}>
                            {row.label}
                          </span>
                          {row.soldOut && (
                            <span className="text-[10px] bg-border px-1.5 py-0.5 rounded text-text-muted">Complet</span>
                          )}
                          {isBest && !row.soldOut && (
                            <span className="text-[10px] bg-accent/15 text-accent px-1.5 py-0.5 rounded font-semibold">Meilleur</span>
                          )}
                        </div>

                        {/* Duration */}
                        <span className="earn-duration text-xs text-text-muted w-24 shrink-0"><span className="earn-label">Durée</span>{row.duration}</span>

                        {/* APY */}
                        <span className={`earn-apy text-sm font-semibold tabular-nums w-16 shrink-0 ${
                          diff !== null && diff > 0 ? "text-up" : "text-white"
                        }`}>
                          <span className="earn-label">Taux annuel</span>
                          {row.apy !== null ? `${(row.apy * 100).toFixed(2)}%` : "—"}
                        </span>

                        {/* vs flexible delta */}
                        {diff !== null ? (
                          <span className={`earn-difference text-xs tabular-nums w-16 shrink-0 ${diff > 0 ? "text-up" : "text-down"}`}>
                            {diff > 0 ? "+" : ""}{(diff * 100).toFixed(2)}% vs flex
                          </span>
                        ) : (
                          <span className="earn-difference w-16 shrink-0" />
                        )}

                        {/* Earnings */}
                        <div className="earn-gain flex-1 text-right"><span className="earn-label">Gain estimé</span>
                          {euros !== null ? (
                            <>
                              <span className="text-up tabular-nums text-sm font-medium">{currency.fmt(euros, s.currency)}</span>
                              <span className="text-text-muted tabular-nums text-[11px] ml-2">
                                {apyToEarnings(s.shares, row.apy!, period).toLocaleString("fr-FR", { maximumSignificantDigits: 3 })} {sym}
                              </span>
                            </>
                          ) : (
                            <span className="text-text-muted/40 text-xs">—</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-text-muted mt-5 max-w-3xl">
        La meilleure option est présélectionnée. Cliquez pour choisir votre stratégie. Le staking bloque vos fonds. Les taux varient quotidiennement.
      </p>
    </div>
  );
}
