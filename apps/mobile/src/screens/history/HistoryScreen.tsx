import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  useWindowDimensions,
  ScrollView,
  RefreshControl,
} from "react-native";
import { colors, spacing, radius } from "../../theme";
import { useAppStore } from "../../store/useAppStore";
import { useAuthStore } from "../../store/useAuthStore";
import { useUiStore } from "../../store/useUiStore";
import { useFilteredHistory } from "../../hooks/useFilteredHistory";
import * as api from "../../services/api";
import type { HistoryData } from "../../services/api";
import { HistoryChart, getStockColor } from "../../components/HistoryChart";
import type { Metric, Range } from "../../components/HistoryChart";
import { formatEuro, formatPercent } from "@folioma/core";
import { BENCHMARKS, type BenchmarkHistory, type BenchmarkId } from "@folioma/shared-types";

const filterLabels: Record<string, string> = {
  all: "Tous",
  stock: "Actions",
  crypto: "Crypto",
};

export function HistoryScreen() {
  const { width } = useWindowDimensions();
  const loggedIn = useAuthStore((s) => s.loggedIn);
  const portfolioMeta = useAppStore((s) => s.portfolioMeta);
  const enrichedStocks = useAppStore((s) => s.enrichedStocks);
  const assetFilter = useUiStore((s) => s.assetFilter);
  const cycleAssetFilter = useUiStore((s) => s.cycleAssetFilter);

  const [history, setHistory] = useState<HistoryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [snapshotting, setSnapshotting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [metric, setMetric] = useState<Metric>("v");
  const [range, setRange] = useState<Range>("Max");
  const [selectedStock, setSelectedStock] = useState<string | null>(null);
  const [benchmarkId, setBenchmarkId] = useState<BenchmarkId | null>(null);
  const [benchmark, setBenchmark] = useState<BenchmarkHistory | null>(null);

  useEffect(() => {
    if (!benchmarkId) {
      setBenchmark(null);
      return;
    }
    let cancelled = false;
    api
      .getBenchmarkHistory(benchmarkId)
      .then((b) => {
        if (!cancelled) setBenchmark(b);
      })
      .catch(() => {
        if (!cancelled) setBenchmark(null);
      });
    return () => {
      cancelled = true;
    };
  }, [benchmarkId]);

  const activeId = portfolioMeta?.activeId;

  const fetchData = useCallback(async () => {
    if (!loggedIn || !activeId) {
      setHistory(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.getHistory(activeId);
      setHistory(data);
    } catch (err: any) {
      setError(err.message ?? "Erreur");
    } finally {
      setLoading(false);
    }
  }, [loggedIn, activeId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSnapshot = async () => {
    if (!activeId) return;
    setSnapshotting(true);
    try {
      await api.takeSnapshot(activeId);
      await fetchData();
    } catch {
      setError("Échec de la sauvegarde");
    } finally {
      setSnapshotting(false);
    }
  };

  const filteredHistory = useFilteredHistory(history, enrichedStocks, assetFilter);

  // Clear selectedStock if it's no longer visible after filter change
  useEffect(() => {
    if (selectedStock && filteredHistory && !filteredHistory.stocks[selectedStock]) {
      setSelectedStock(null);
    }
  }, [filteredHistory, selectedStock]);

  // ── Derived summary data ───────────────────────────────────

  const summary = useMemo(() => {
    if (!filteredHistory || filteredHistory.dates.length === 0) return null;

    const portfolio = filteredHistory.portfolio;
    const latest = portfolio[portfolio.length - 1];
    const first = portfolio[0];
    if (!latest) return null;

    const change = latest.totalValue - (first?.totalValue ?? latest.totalValue);
    const changePct = first?.totalValue
      ? ((latest.totalValue - first.totalValue) / first.totalValue) * 100
      : 0;

    return {
      totalValue: latest.totalValue,
      gainLossPct: latest.gainLossPercent,
      periodChange: change,
      periodChangePct: changePct,
    };
  }, [filteredHistory]);

  // ── Stock rows data ────────────────────────────────────────

  const stockRows = useMemo(() => {
    if (!filteredHistory || filteredHistory.dates.length === 0) return [];

    const stockIds = Object.keys(filteredHistory.stocks);
    return stockIds
      .map((id) => {
        const snapshots = filteredHistory.stocks[id];
        const latest = snapshots[snapshots.length - 1];
        if (!latest) return null;

        const name = filteredHistory.names[id] ?? id;
        const color = getStockColor(id, stockIds);

        return { id, name, color, value: latest.v, price: latest.p, pl: latest.g };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null)
      .sort((a, b) => b.value - a.value);
  }, [filteredHistory]);

  // ── Not logged in ──────────────────────────────────────────

  if (!loggedIn) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyTitle}>Historique</Text>
        <Text style={styles.emptySubtext}>
          Connectez-vous pour accéder à l'historique de votre portefeuille.
        </Text>
      </View>
    );
  }

  // ── Loading ────────────────────────────────────────────────

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={[styles.emptySubtext, { marginTop: spacing.md }]}>
          Chargement…
        </Text>
      </View>
    );
  }

  // ── Error ──────────────────────────────────────────────────

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={fetchData}>
          <Text style={styles.primaryBtnText}>Réessayer</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ── Empty history ──────────────────────────────────────────

  if (!history || history.dates.length === 0 || !filteredHistory) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyTitle}>Historique</Text>
        <Text style={styles.emptySubtext}>
          Aucun historique disponible.{"\n"}
          Les données sont enregistrées chaque jour après la clôture.
        </Text>
        <TouchableOpacity
          style={[styles.primaryBtn, snapshotting && styles.btnDisabled]}
          onPress={handleSnapshot}
          disabled={snapshotting}
        >
          <Text style={styles.primaryBtnText}>
            {snapshotting ? "Sauvegarde…" : "Sauvegarder maintenant"}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ── Main view ──────────────────────────────────────────────

  const plIsUp = (summary?.gainLossPct ?? 0) >= 0;
  const periodIsUp = (summary?.periodChangePct ?? 0) >= 0;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={fetchData}
          tintColor={colors.accent}
          colors={[colors.accent]}
        />
      }
    >
      {/* ── Hero summary ──────────────────────────────────── */}
      <View style={styles.heroSection}>
        <Text style={styles.heroLabel}>
          {selectedStock
            ? stockRows.find((s) => s.id === selectedStock)?.name ?? "Action"
            : "Portefeuille"}
        </Text>

        {selectedStock ? (() => {
          const row = stockRows.find((s) => s.id === selectedStock);
          if (!row) return null;
          const stockUp = row.pl >= 0;
          return (
            <>
              <Text style={styles.heroValue}>{formatEuro(row.value)}</Text>
              <View style={[styles.heroBadge, { backgroundColor: stockUp ? colors.upBg : colors.downBg }]}>
                <Text style={[styles.heroBadgeText, { color: stockUp ? colors.up : colors.down }]}>
                  {formatPercent(row.pl)}
                </Text>
              </View>
            </>
          );
        })() : summary ? (
          <>
            <Text style={styles.heroValue}>{formatEuro(summary.totalValue)}</Text>
            <View style={styles.heroMetrics}>
              <View style={[styles.heroBadge, { backgroundColor: plIsUp ? colors.upBg : colors.downBg }]}>
                <Text style={[styles.heroBadgeText, { color: plIsUp ? colors.up : colors.down }]}>
                  P&L {formatPercent(summary.gainLossPct)}
                </Text>
              </View>
              <View style={[styles.heroBadge, { backgroundColor: periodIsUp ? colors.upBg : colors.downBg }]}>
                <Text style={[styles.heroBadgeText, { color: periodIsUp ? colors.up : colors.down }]}>
                  Période {formatPercent(summary.periodChangePct)}
                </Text>
              </View>
            </View>
          </>
        ) : null}
      </View>

      {/* ── Filter + Metric row ───────────────────────────── */}
      <View style={styles.controlRow}>
        <TouchableOpacity
          style={[styles.filterBtn, assetFilter !== "all" && styles.filterBtnActive]}
          onPress={cycleAssetFilter}
        >
          <Text style={[styles.filterBtnText, assetFilter !== "all" && styles.filterBtnTextActive]}>
            {filterLabels[assetFilter]}
          </Text>
        </TouchableOpacity>

        <View style={styles.metricRow}>
        {([
          { key: "v" as Metric, label: "Valeur" },
          { key: "p" as Metric, label: "Prix" },
          { key: "g" as Metric, label: "P&L %" },
        ]).map((m) => (
          <TouchableOpacity
            key={m.key}
            style={[styles.metricTab, metric === m.key && styles.metricTabActive]}
            onPress={() => setMetric(m.key)}
          >
            <Text style={[styles.metricTabText, metric === m.key && styles.metricTabTextActive]}>
              {m.label}
            </Text>
          </TouchableOpacity>
        ))}
        </View>
      </View>

      {/* ── Chart ─────────────────────────────────────────── */}
      <HistoryChart
        history={filteredHistory}
        metric={metric}
        range={range}
        selectedStock={selectedStock}
        onRangeChange={setRange}
        width={width}
        benchmark={benchmark}
      />

      {/* ── Benchmark pills (P&L mode only) ──────────────── */}
      {metric === "g" && (
        <View style={styles.benchmarkRow}>
          <Text style={styles.benchmarkLabel}>Comparer&nbsp;:</Text>
          <TouchableOpacity
            style={[styles.benchmarkPill, !benchmarkId && styles.benchmarkPillActive]}
            onPress={() => setBenchmarkId(null)}
          >
            <Text style={[styles.benchmarkPillText, !benchmarkId && styles.benchmarkPillTextActive]}>
              Aucun
            </Text>
          </TouchableOpacity>
          {BENCHMARKS.map((b) => {
            const active = benchmarkId === b.id;
            return (
              <TouchableOpacity
                key={b.id}
                style={[
                  styles.benchmarkPill,
                  active && { borderColor: b.color, backgroundColor: b.color + "22" },
                ]}
                onPress={() => setBenchmarkId(active ? null : b.id)}
              >
                <View style={[styles.benchmarkDot, { backgroundColor: b.color }]} />
                <Text style={[styles.benchmarkPillText, active && { color: b.color }]}>
                  {b.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* ── Stock list ────────────────────────────────────── */}
      <View style={styles.stockListHeader}>
        <Text style={styles.stockListTitle}>Positions</Text>
        <Text style={styles.stockListCount}>{stockRows.length}</Text>
      </View>

      {/* Portfolio row (deselect) */}
      <TouchableOpacity
        style={[styles.stockRow, selectedStock === null && styles.stockRowSelected]}
        onPress={() => setSelectedStock(null)}
        activeOpacity={0.7}
      >
        <View style={[styles.stockIndicator, { backgroundColor: colors.accent }]} />
        <View style={styles.stockInfo}>
          <Text style={styles.stockName}>Portefeuille</Text>
          {summary && (
            <Text style={styles.stockSub}>{formatEuro(summary.totalValue)}</Text>
          )}
        </View>
        {summary && (
          <View style={[
            styles.stockBadge,
            { backgroundColor: plIsUp ? colors.upBg : colors.downBg },
          ]}>
            <Text style={[styles.stockBadgeText, { color: plIsUp ? colors.up : colors.down }]}>
              {formatPercent(summary.gainLossPct)}
            </Text>
          </View>
        )}
      </TouchableOpacity>

      {stockRows.map((row) => {
        const up = row.pl >= 0;
        const isSelected = selectedStock === row.id;
        return (
          <TouchableOpacity
            key={row.id}
            style={[styles.stockRow, isSelected && styles.stockRowSelected]}
            onPress={() => setSelectedStock(isSelected ? null : row.id)}
            activeOpacity={0.7}
          >
            <View style={[styles.stockIndicator, { backgroundColor: row.color }]} />
            <View style={styles.stockInfo}>
              <Text style={styles.stockName} numberOfLines={1}>{row.name}</Text>
              <Text style={styles.stockSub}>
                {formatEuro(row.value)} · {row.price.toFixed(2)}€
              </Text>
            </View>
            <View style={[styles.stockBadge, { backgroundColor: up ? colors.upBg : colors.downBg }]}>
              <Text style={[styles.stockBadgeText, { color: up ? colors.up : colors.down }]}>
                {formatPercent(row.pl)}
              </Text>
            </View>
          </TouchableOpacity>
        );
      })}

      {/* ── Snapshot button ───────────────────────────────── */}
      <TouchableOpacity
        style={[styles.snapshotBtn, snapshotting && styles.btnDisabled]}
        onPress={handleSnapshot}
        disabled={snapshotting}
      >
        <Text style={styles.snapshotBtnText}>
          {snapshotting ? "Sauvegarde…" : "Sauvegarder un snapshot"}
        </Text>
      </TouchableOpacity>

      {/* Date info */}
      <Text style={styles.dateInfo}>
        {filteredHistory.dates.length} jours · {formatDateLabel(filteredHistory.dates[0])} → {formatDateLabel(filteredHistory.dates[filteredHistory.dates.length - 1])}
      </Text>
    </ScrollView>
  );
}

function formatDateLabel(iso: string): string {
  const dt = new Date(iso + "T00:00:00");
  return dt.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

// ── Styles ────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  scrollContent: {
    paddingBottom: spacing.xl * 3,
  },
  center: {
    flex: 1,
    backgroundColor: colors.bg,
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.xl,
  },

  // Hero
  heroSection: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  heroLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: "500",
    marginBottom: spacing.xs,
  },
  heroValue: {
    color: colors.white,
    fontSize: 32,
    fontWeight: "700",
    letterSpacing: -1,
    marginBottom: spacing.xs,
  },
  heroMetrics: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  heroBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.xs,
  },
  heroBadgeText: {
    fontSize: 12,
    fontWeight: "600",
  },

  // Filter + metric control row
  controlRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.xs,
    gap: spacing.sm,
  },
  filterBtn: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterBtnActive: {
    borderColor: colors.accent,
    backgroundColor: colors.surface,
  },
  filterBtnText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  filterBtnTextActive: {
    color: colors.accent,
  },

  // Metric tabs (segmented control)
  metricRow: {
    flex: 1,
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    padding: 2,
  },
  metricTab: {
    flex: 1,
    alignItems: "center",
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.sm - 1,
  },
  metricTabActive: {
    backgroundColor: colors.surfaceElevated,
  },
  metricTabText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: "500",
  },
  metricTabTextActive: {
    color: colors.text,
  },

  // Benchmark pills
  benchmarkRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    gap: spacing.xs,
  },
  benchmarkLabel: {
    color: colors.textMuted,
    fontSize: 12,
    marginRight: spacing.xs,
  },
  benchmarkPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  benchmarkPillActive: {
    borderColor: colors.accent,
  },
  benchmarkPillText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  benchmarkPillTextActive: {
    color: colors.accent,
  },
  benchmarkDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: spacing.xs,
  },

  // Stock list
  stockListHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  stockListTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  stockListCount: {
    color: colors.textMuted,
    fontSize: 12,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.xs,
    overflow: "hidden",
  },
  stockRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  stockRowSelected: {
    backgroundColor: colors.surface,
  },
  stockIndicator: {
    width: 3,
    height: 28,
    borderRadius: 2,
    marginRight: spacing.md,
  },
  stockInfo: {
    flex: 1,
  },
  stockName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "500",
  },
  stockSub: {
    color: colors.textMuted,
    fontSize: 11,
    marginTop: 1,
  },
  stockBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.xs,
    marginLeft: spacing.sm,
  },
  stockBadgeText: {
    fontSize: 12,
    fontWeight: "600",
  },

  // Snapshot
  snapshotBtn: {
    marginTop: spacing.xl,
    marginHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.sm,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  snapshotBtnText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: "500",
  },
  btnDisabled: {
    opacity: 0.5,
  },
  dateInfo: {
    color: colors.textMuted,
    fontSize: 11,
    textAlign: "center",
    marginTop: spacing.md,
  },

  // Empty states
  emptyTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "700",
    marginBottom: spacing.sm,
  },
  emptySubtext: {
    color: colors.textMuted,
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
  },
  errorText: {
    color: colors.down,
    fontSize: 14,
    textAlign: "center",
    marginBottom: spacing.md,
  },
  primaryBtn: {
    marginTop: spacing.lg,
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.sm,
  },
  primaryBtnText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: "600",
  },
});
