import { useNavigation, type NavigationProp } from "@react-navigation/native";
import { useAuthStore } from "../../store/useAuthStore";
import React, { useState, useEffect, useMemo } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { useAppStore } from "../../store/useAppStore";
import { useCurrency } from "../../hooks/useCurrency";
import { getEarnRates, getEtfCompositions, getContributionPlan, saveContributionPlan, getPremiumAnalysis, getEtfFees } from "../../services/api";
import { AllocationDashboardView } from "../../components/AllocationDashboardView";
import { useUiStore } from "../../store/useUiStore";
import { DividendDashboardView as DividendsTab } from "../../components/DividendDashboardView";
import type { EnrichedStock, CurrencyState } from "@folioma/shared-types";
import { formatCurrency } from "@folioma/core";
import { colors, spacing, radius } from "../../theme";

// ── Shared ────────────────────────────────────────────────────────────────────

type SubView = "allocation" | "dividends" | "earn";

// ── Earn ──────────────────────────────────────────────────────────────────────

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

function EarnTab({ stocks, currency }: { stocks: EnrichedStock[]; currency: CurrencyState }) {
  const cryptos = useMemo(() => stocks.filter((s) => s.assetType === "crypto"), [stocks]);
  const [rates, setRates] = useState<Record<string, AssetRates>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [period, setPeriod] = useState<Period>("monthly");
  const [selections, setSelections] = useState<Record<string, RowKey>>({});

  const symbolKey = cryptos.map((s) => s.code).join(",");

  useEffect(() => {
    if (cryptos.length === 0) return;
    setLoading(true);
    setError(false);
    getEarnRates(cryptos.map((s) => s.code.toUpperCase()))
      .then((r) => {
        setRates(r);
        const auto: Record<string, RowKey> = {};
        for (const [sym, assetRates] of Object.entries(r)) {
          auto[sym] = bestKey(assetRates);
        }
        setSelections(auto);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [symbolKey]);

  const select = (sym: string, key: RowKey) =>
    setSelections((prev) => ({ ...prev, [sym]: key }));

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
      <View style={allStyles.empty}>
        <Text style={allStyles.emptyText}>Aucun actif crypto dans ce portefeuille</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={allStyles.scrollContent}>
      <View style={earnStyles.header}>
        <View>
          <Text style={allStyles.pageTitle}>Rendement Crypto</Text>
          <Text style={allStyles.pageSubtitle}>
            Taux Binance Earn & Staking{loading ? " · Chargement…" : ""}
          </Text>
        </View>
        <View style={earnStyles.periodRow}>
          {PERIOD_LABELS.map(({ id, label }) => (
            <TouchableOpacity
              key={id}
              onPress={() => setPeriod(id)}
              style={[earnStyles.periodBtn, period === id && earnStyles.periodBtnActive]}
            >
              <Text style={[earnStyles.periodBtnText, period === id && earnStyles.periodBtnTextActive]}>
                {label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {error && (
        <Text style={{ color: colors.down, fontSize: 12, marginBottom: spacing.md }}>
          Impossible de récupérer les taux Binance
        </Text>
      )}

      {totals > 0 && (
        <View style={earnStyles.totalCard}>
          <Text style={earnStyles.totalLabel}>
            Ma sélection {PERIOD_LABELS.find((p) => p.id === period)?.label}
          </Text>
          <Text style={earnStyles.totalValue}>{formatCurrency(totals, currency.displayCurrency)}</Text>
        </View>
      )}

      {cryptos.map((s) => {
        const sym = s.code.toUpperCase();
        const r = rates[sym];
        const selectedKey = selections[sym] ?? "flex";

        const rows: {
          key: RowKey;
          label: string;
          duration: string;
          apy: number | null;
          soldOut: boolean;
          isFlexible: boolean;
        }[] = [];

        if (r) {
          rows.push({
            key: "flex",
            label: "Flexible",
            duration: "Sans blocage",
            apy: r.flexible,
            soldOut: false,
            isFlexible: true,
          });
          for (const opt of r.staking) {
            rows.push({
              key: `staking:${opt.duration}`,
              label: "Staking",
              duration: opt.duration === 0 ? "Flexible" : `${opt.duration} j`,
              apy: opt.apy,
              soldOut: opt.soldOut,
              isFlexible: false,
            });
          }
        }

        const selectedApy = r ? apyForKey(r, selectedKey) : null;

        return (
          <View key={sym} style={earnStyles.assetCard}>
            <View style={earnStyles.assetHeader}>
              <View>
                <Text style={earnStyles.assetSym}>{sym}</Text>
                <Text style={earnStyles.assetName}>{s.name}</Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={earnStyles.assetValue}>{currency.fmt(s.totalValue, s.currency)}</Text>
                {selectedApy !== null && (
                  <Text style={earnStyles.assetEarning}>
                    {currency.fmt(apyToEarnings(s.totalValue, selectedApy, period), s.currency)}{" "}
                    <Text style={{ color: colors.textSecondary, fontSize: 10 }}>
                      {PERIOD_LABELS.find((p) => p.id === period)?.label}
                    </Text>
                  </Text>
                )}
              </View>
            </View>

            {!r ? (
              <Text style={{ padding: spacing.sm, fontSize: 12, color: colors.textSecondary }}>
                Chargement…
              </Text>
            ) : (
              rows.map((row) => {
                const isSelected = selectedKey === row.key;
                const isBest = row.key === bestKey(r);
                const canSelect = row.apy !== null && !row.soldOut;
                const euros = row.apy !== null ? apyToEarnings(s.totalValue, row.apy, period) : null;

                return (
                  <TouchableOpacity
                    key={row.key}
                    onPress={() => canSelect && select(sym, row.key)}
                    disabled={!canSelect}
                    style={[earnStyles.row, isSelected && earnStyles.rowSelected, !canSelect && earnStyles.rowDisabled]}
                  >
                    <View style={[earnStyles.radio, isSelected && earnStyles.radioSelected]}>
                      {isSelected && <View style={earnStyles.radioDot} />}
                    </View>
                    <View style={earnStyles.rowLabelGroup}>
                      <Text style={[earnStyles.rowLabel, isSelected && { color: colors.text }]}>
                        {row.label}
                      </Text>
                      {isBest && !row.soldOut && (
                        <View style={earnStyles.bestBadge}>
                          <Text style={earnStyles.bestBadgeText}>Meilleur</Text>
                        </View>
                      )}
                      {row.soldOut && (
                        <View style={earnStyles.soldOutBadge}>
                          <Text style={earnStyles.soldOutBadgeText}>Complet</Text>
                        </View>
                      )}
                    </View>
                    <Text style={earnStyles.rowDuration}>{row.duration}</Text>
                    <Text style={earnStyles.rowApy}>
                      {row.apy !== null ? `${(row.apy * 100).toFixed(2)}%` : "—"}
                    </Text>
                    <Text style={earnStyles.rowEarning}>
                      {euros !== null ? currency.fmt(euros, s.currency) : "—"}
                    </Text>
                  </TouchableOpacity>
                );
              })
            )}
          </View>
        );
      })}

      <Text style={{ fontSize: 10, color: colors.textSecondary, marginTop: spacing.md }}>
        La meilleure option est présélectionnée. Le staking bloque vos fonds. Les taux varient quotidiennement.
      </Text>
    </ScrollView>
  );
}

// ── Main Screen ───────────────────────────────────────────────────────────────

export function AnalyseScreen() {
  const auth = useAuthStore();
  const navigation = useNavigation<NavigationProp<{ AccountTab: { screen: "Pricing" | "Auth" } }>>();
  const [activeView, setActiveView] = useState<SubView>("allocation");
  const { enrichedStocks, portfolioMeta, portfolio, isLoading } = useAppStore();
  const assetFilter = useUiStore(state => state.assetFilter);
  const currency = useCurrency();

  const tabs: { id: SubView; label: string }[] = [
    { id: "allocation", label: "Répartition" },
    { id: "dividends", label: "Dividendes" },
    { id: "earn", label: "Rendement" },
  ];

  return (
    <View style={styles.container}>
      {/* Sub-tab bar */}
      <View style={styles.tabBar}>
        {tabs.map(({ id, label }) => (
          <TouchableOpacity
            key={id}
            onPress={() => setActiveView(id)}
            style={[styles.tab, activeView === id && styles.tabActive]}
          >
            <Text style={[styles.tabText, activeView === id && styles.tabTextActive]}>
              {label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Content */}
      {activeView === "allocation" && (
        <AllocationDashboardView key={`${auth.user?.id}:${auth.user?.tier}`} scopeKey={`${portfolioMeta?.activeId}:${assetFilter}`}
          insights={{ premium: auth.loggedIn && auth.user?.tier === "paid", scopeKey: `${auth.user?.id}:${auth.user?.tier}:${portfolioMeta?.activeId}`, initialPortfolioId: portfolioMeta?.activeId, load: getPremiumAnalysis, loadFees: getEtfFees, loadCompositions: getEtfCompositions, onUpgrade: () => navigation.getParent()?.navigate("AccountTab", { screen: auth.loggedIn ? "Pricing" : "Auth" }) }}
          planner={portfolioMeta ? { premium: auth.loggedIn && auth.user?.tier === "paid", scopeKey: `${auth.user?.id}:${auth.user?.tier}:${portfolioMeta.activeId}`, load: signal => getContributionPlan(portfolioMeta.activeId, signal), save: (settings, signal) => saveContributionPlan(portfolioMeta.activeId, settings, signal), onUpgrade: () => navigation.getParent()?.navigate("AccountTab", { screen: auth.loggedIn ? "Pricing" : "Auth" }) } : undefined}
          premium={auth.loggedIn && auth.user?.tier === "paid"} loadCompositions={getEtfCompositions}
          onUpgrade={() => navigation.getParent()?.navigate("AccountTab", { screen: auth.loggedIn ? "Pricing" : "Auth" })} holdings={portfolio}
          stocks={enrichedStocks} currency={currency} assetFilter={assetFilter} loading={isLoading} />
      )}
      {activeView === "dividends" && portfolioMeta && (
        <DividendsTab portfolioId={portfolioMeta.activeId} currency={currency} refreshKey={enrichedStocks.map(s => `${s.id}:${s.shares}`).join("|")} />
      )}
      {activeView === "dividends" && !portfolioMeta && (
        <View style={allStyles.empty}>
          <Text style={allStyles.emptyText}>Portefeuille non disponible</Text>
        </View>
      )}
      {activeView === "earn" && (
        <EarnTab stocks={enrichedStocks} currency={currency} />
      )}
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  tabBar: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingHorizontal: spacing.md,
  },
  tab: {
    flex: 1,
    paddingVertical: spacing.sm + 2,
    alignItems: "center",
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  tabActive: {
    borderBottomColor: colors.accent,
  },
  tabText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  tabTextActive: {
    color: colors.accent,
  },
});

const allStyles = StyleSheet.create({
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xl * 2,
  },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  emptyText: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: "center",
  },
  pageTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.text,
    marginBottom: 2,
  },
  pageSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginBottom: spacing.lg,
  },

});

const earnStyles = StyleSheet.create({
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: spacing.lg,
    gap: spacing.sm,
  },
  periodRow: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    overflow: "hidden",
  },
  periodBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: "transparent",
  },
  periodBtnActive: {
    backgroundColor: colors.accent,
  },
  periodBtnText: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  periodBtnTextActive: {
    color: colors.white,
  },
  totalCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  totalLabel: {
    fontSize: 9,
    fontWeight: "600",
    color: colors.textSecondary,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  totalValue: {
    fontSize: 22,
    fontWeight: "700",
    color: colors.up,
  },
  assetCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    overflow: "hidden",
    marginBottom: spacing.md,
  },
  assetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  assetSym: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
  },
  assetName: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  assetValue: {
    fontSize: 13,
    fontWeight: "500",
    color: colors.text,
  },
  assetEarning: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.up,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.04)",
  },
  rowSelected: {
    backgroundColor: "rgba(233,69,96,0.08)",
  },
  rowDisabled: {
    opacity: 0.4,
  },
  radio: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  radioSelected: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  radioDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.white,
  },
  rowLabelGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    width: 110,
    flexShrink: 0,
  },
  rowLabel: {
    fontSize: 12,
    fontWeight: "500",
    color: colors.textSecondary,
  },
  bestBadge: {
    backgroundColor: "rgba(233,69,96,0.15)",
    borderRadius: 3,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  bestBadgeText: {
    fontSize: 9,
    fontWeight: "600",
    color: colors.accent,
  },
  soldOutBadge: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 3,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  soldOutBadgeText: {
    fontSize: 9,
    color: colors.textSecondary,
  },
  rowDuration: {
    fontSize: 11,
    color: colors.textSecondary,
    width: 60,
  },
  rowApy: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.text,
    width: 52,
  },
  rowEarning: {
    flex: 1,
    fontSize: 12,
    fontWeight: "500",
    color: colors.up,
    textAlign: "right",
  },
});
