import { formatDailyChange, DAILY_BASIS_LABEL, dailyCoverageLabel, DAILY_PARTIAL_EXPLANATION, formatCurrency, formatCurrencyChange } from "@folioma/core";
import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronDown, RefreshCw } from "lucide-react-native";
import type { EnrichedStock, ColorMode } from "@folioma/shared-types";
import { usePortfolioSummary } from "../hooks/usePortfolioSummary";
import { useCurrency } from "../hooks/useCurrency";
import { colors, spacing, radius } from "../theme";

interface Props {
  stocks: EnrichedStock[];
  colorMode: ColorMode;
  portfolioName: string;
  onPortfolioPress: () => void;
  onRefresh: () => void;
  isLoading: boolean;
}

export function HeaderBar({
  stocks,
  colorMode,
  portfolioName,
  onPortfolioPress,
  onRefresh,
  isLoading,
}: Props) {
  const insets = useSafeAreaInsets();
  const { displayCurrency } = useCurrency();
  const summary = usePortfolioSummary(stocks, colorMode);
  const dailyNotice = dailyCoverageLabel(summary);
  const isUp = summary.changeValue > 0;
  const neutral = !Number.isFinite(summary.changeValue) || summary.changeValue === 0;

  const totalText = formatCurrency(summary.totalValue, displayCurrency);
  const changeText = (colorMode === "daily" ? formatDailyChange : formatCurrencyChange)(summary.changeValue, summary.changePct, displayCurrency);

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.sm }]}>
      <View style={styles.topRow}>
        <TouchableOpacity onPress={onPortfolioPress} style={styles.portfolioBtn}>
          <Text style={styles.portfolioName} numberOfLines={1}>
            {portfolioName}
          </Text>
          <ChevronDown size={14} color={colors.textSecondary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={onRefresh} style={styles.refreshBtn}>
          {isLoading ? (
            <ActivityIndicator size="small" color={colors.textSecondary} />
          ) : (
            <RefreshCw size={18} color={colors.textSecondary} />
          )}
        </TouchableOpacity>
      </View>
      <View style={styles.bottomRow}>
        <Text style={styles.total}>{totalText}</Text>
        {(stocks.length > 0 || !Number.isFinite(summary.changeValue)) && (
          <View
            style={[
              styles.changeBadge,
              { backgroundColor: neutral ? colors.surface : isUp ? colors.upBg : colors.downBg },
            ]}
          >
            <Text
              style={[
                styles.changeText,
                { color: neutral ? colors.textSecondary : isUp ? colors.up : colors.down },
              ]}
            >
              {changeText}
            </Text>
          </View>
        )}
      </View>
      {colorMode === "daily" && <View style={styles.dailyContext}>
        {dailyNotice && <Text style={styles.dailyNotice}>{dailyNotice}</Text>}
        {dailyNotice && Number.isFinite(summary.changeValue) && <Text style={styles.dailyBasis}>{DAILY_PARTIAL_EXPLANATION}</Text>}
        <Text style={styles.dailyBasis}>{DAILY_BASIS_LABEL}</Text>
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.xs,
  },
  portfolioBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    gap: 6,
    maxWidth: "70%",
  },
  portfolioName: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  refreshBtn: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
  bottomRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  total: {
    color: colors.white,
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  changeBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.xs,
  },
  changeText: {
    fontSize: 12,
    fontWeight: "600",
  },
  dailyContext: { marginTop: spacing.xs, gap: 2 },
  dailyNotice: { color: colors.textSecondary, fontSize: 12, fontWeight: "600" },
  dailyBasis: { color: colors.textSecondary, fontSize: 11 },
});
