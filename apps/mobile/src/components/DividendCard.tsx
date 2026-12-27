import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { DollarSign, ChevronDown } from "lucide-react-native";
import type { EnrichedStock, DividendInfo } from "@folioma/shared-types";
import { getDividendInfo } from "../services/api";
import { colors, spacing, radius } from "../theme";

interface Props {
  stock: EnrichedStock;
}

const FREQ_LABELS: Record<string, string> = {
  annual: "Annuel",
  "semi-annual": "Semestriel",
  quarterly: "Trimestriel",
  unknown: "Inconnu",
};

export function DividendCard({ stock }: Props) {
  const [info, setInfo] = useState<DividendInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (stock.assetType === "crypto") {
      setLoading(false);
      return;
    }
    setLoading(true);
    getDividendInfo(stock.code, stock.name, stock.currentPrice, stock.currency)
      .then(setInfo)
      .catch(() => setInfo(null))
      .finally(() => setLoading(false));
  }, [stock.code, stock.name, stock.currentPrice, stock.currency, stock.assetType]);

  if (stock.assetType === "crypto") return null;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <DollarSign size={16} color={colors.up} />
        <Text style={styles.headerText}>Dividendes</Text>
      </View>

      {loading && (
        <ActivityIndicator size="small" color={colors.textSecondary} style={{ marginVertical: spacing.md }} />
      )}

      {!loading && info && info.history.length > 0 && (
        <>
          <View style={styles.statsGrid}>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Dernier dividende</Text>
              <Text style={styles.statValue}>{info.lastAmount?.toFixed(2)} € / action</Text>
            </View>
            {info.annualYield !== null && (
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Rendement annuel</Text>
                <Text style={[styles.statValue, { color: colors.up }]}>{info.annualYield.toFixed(2)}%</Text>
              </View>
            )}
            {info.nextExDate && (
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Prochain détachement</Text>
                <Text style={styles.statValue}>
                  {new Date(info.nextExDate).toLocaleDateString("fr-FR", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </Text>
              </View>
            )}
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Revenu estimé ({stock.shares} actions)</Text>
              <Text style={[styles.statValue, { color: colors.accent }]}>
                {((info.lastAmount ?? 0) * stock.shares).toFixed(2)} €
              </Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Fréquence</Text>
              <Text style={styles.statValue}>{FREQ_LABELS[info.frequency] ?? "Inconnu"}</Text>
            </View>
          </View>

          {info.history.length > 1 && (
            <>
              <TouchableOpacity
                style={styles.toggleBtn}
                onPress={() => setExpanded(!expanded)}
              >
                <Text style={styles.toggleText}>
                  {expanded ? "Masquer" : "Voir"} l&apos;historique ({info.history.length} ans)
                </Text>
                <ChevronDown
                  size={14}
                  color={colors.textSecondary}
                  style={{ transform: [{ rotate: expanded ? "180deg" : "0deg" }] }}
                />
              </TouchableOpacity>

              {expanded && (
                <View style={styles.historyTable}>
                  <View style={styles.historyHeaderRow}>
                    <Text style={[styles.historyHeaderCell, { flex: 1 }]}>Exercice</Text>
                    <Text style={[styles.historyHeaderCell, { flex: 2 }]}>Détachement</Text>
                    <Text style={[styles.historyHeaderCell, { flex: 1, textAlign: "right" }]}>Montant</Text>
                  </View>
                  {info.history.slice(0, 10).map((d) => (
                    <View key={d.fiscalYear} style={styles.historyRow}>
                      <Text style={[styles.historyCell, { flex: 1 }]}>{d.fiscalYear}</Text>
                      <Text style={[styles.historyCellMuted, { flex: 2 }]}>
                        {new Date(d.exDate).toLocaleDateString("fr-FR", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </Text>
                      <Text style={[styles.historyCell, { flex: 1, textAlign: "right" }]}>
                        {d.amount.toFixed(2)} €
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </>
          )}
        </>
      )}

      {!loading && (!info || info.history.length === 0) && (
        <Text style={styles.emptyText}>Aucun dividende trouvé pour {stock.name}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    padding: spacing.lg,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  headerText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: "700",
  },
  statsGrid: {
    gap: spacing.sm,
  },
  statBox: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  statLabel: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.3,
    marginBottom: 2,
  },
  statValue: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  toggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    marginTop: spacing.md,
    paddingVertical: spacing.xs,
  },
  toggleText: {
    color: colors.textSecondary,
    fontSize: 11,
  },
  historyTable: {
    marginTop: spacing.sm,
  },
  historyHeaderRow: {
    flexDirection: "row",
    paddingBottom: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderStrong,
  },
  historyHeaderCell: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  historyRow: {
    flexDirection: "row",
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  historyCell: {
    color: colors.text,
    fontSize: 11,
  },
  historyCellMuted: {
    color: colors.textSecondary,
    fontSize: 11,
  },
  emptyText: {
    color: colors.textSecondary,
    fontSize: 12,
    textAlign: "center",
    marginVertical: spacing.md,
  },
});
