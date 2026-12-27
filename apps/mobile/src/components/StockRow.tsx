import { formatDailyPercent, dailyPercent, formatPurchasePrice } from "@folioma/core";
import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { X } from "lucide-react-native";
import type { UserStock, EnrichedStock } from "@folioma/shared-types";
import { useCurrency } from "../hooks/useCurrency";
import { colors, spacing, radius } from "../theme";
import { HoldingLogo } from "./HoldingLogo";

interface Props {
  stock: UserStock;
  enriched?: EnrichedStock;
  onPress: () => void;
  onDelete: () => void;
}

export function StockRow({ stock, enriched, onPress, onDelete }: Props) {
  const { fmt } = useCurrency();
  const name = enriched?.name ?? stock.code;
  const qtyLabel = stock.assetType === "crypto" ? "unités" : "actions";
  const pct = enriched ? dailyPercent(enriched) : NaN;
  const isUp = pct > 0;
  const neutral = !Number.isFinite(pct) || pct === 0;

  return (
    <TouchableOpacity style={styles.container} onPress={onPress} activeOpacity={0.7}>
      <HoldingLogo stock={enriched ?? stock} name={name} />
      <View style={styles.info}>
        <View style={styles.stockHeader}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          {enriched && (
            <Text style={styles.value}>
              {fmt(enriched.totalValue, enriched.currency)}
            </Text>
          )}
        </View>
        <View style={styles.stockMeta}>
          <Text style={styles.details}>
            {stock.shares} {qtyLabel} · PRU {formatPurchasePrice(stock.costBasis, stock.costBasisCurrency ?? "EUR")}
          </Text>
          {!enriched && <Text style={styles.details}>Cours indisponible</Text>}
          {enriched?.quoteStatus === "stale" && <Text style={styles.details}>Dernier cours connu</Text>}
          <View
            style={[
              styles.changeBadge,
              { backgroundColor: neutral ? colors.surface : isUp ? colors.upBg : colors.downBg },
            ]}
          >
            <Text
              style={[
                styles.changeText,
                { color: neutral ? colors.textMuted : isUp ? colors.up : colors.down },
              ]}
            >
              {formatDailyPercent(pct)}
            </Text>
          </View>
        </View>
      </View>
      <TouchableOpacity onPress={onDelete} style={styles.deleteBtn} hitSlop={8}>
        <X size={16} color={colors.textMuted} />
      </TouchableOpacity>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: spacing.sm,
    marginVertical: spacing.xs / 2,
    padding: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: "transparent",
  },
  info: {
    flex: 1,
  },
  stockHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: 3,
  },
  name: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "600",
    flex: 1,
  },
  value: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
    flexShrink: 0,
  },
  stockMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  details: {
    color: colors.textMuted,
    fontSize: 11,
    flex: 1,
  },
  changeBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 3,
  },
  changeText: {
    fontSize: 10,
    fontWeight: "600",
  },
  deleteBtn: {
    padding: spacing.xs,
    marginLeft: spacing.sm,
  },
});
