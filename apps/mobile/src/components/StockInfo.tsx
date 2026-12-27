import { secondaryStockAmounts, formatDailyChange, formatDailyPercent, dailyUnavailableReason, ASSET_CATEGORY_LABELS, DAILY_BASIS_LABEL, dailyPercent, dailyValue, formatPurchasePrice, revalueStock, formatPercent, formatCurrency } from "@folioma/core";
import { CurrencyPicker } from "./CurrencyPicker";
import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import type { EnrichedStock } from "@folioma/shared-types";
import { useCurrency } from "../hooks/useCurrency";
import { colors, spacing, radius } from "../theme";

interface Props {
  stock: EnrichedStock;
  onSave?: (update: { shares: number; costBasis: number; costBasisCurrency: string }) => void;
}

function InfoRow({ label, value, secondary }: { label: string; value: string; secondary?: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <View style={styles.amounts}><Text style={styles.infoValue}>{value}</Text>{secondary && <Text style={styles.secondaryAmount}>{secondary}</Text>}</View>
    </View>
  );
}

export function StockInfo({ stock, onSave }: Props) {
  const currency = useCurrency();
  const { fmt, convert, displayCurrency, rates } = currency;
  const s = revalueStock(stock, rates ?? { EUR: 1 });
  const secondary = secondaryStockAmounts(s, currency);
  const typeLabel = ASSET_CATEGORY_LABELS[s.assetCategory ?? (s.assetType === "crypto" ? "crypto" : "stock")];
  const qtyLabel = s.assetType === "crypto" ? "Quantité" : "Parts";

  // Convert both sides to display currency for accurate P&L
  const totalValueConverted = convert(s.totalValue, s.currency);
  const totalCostConverted = convert(s.totalCost, s.costBasisCurrency ?? "EUR");
  const plValue = totalValueConverted - totalCostConverted;
  const plSign = plValue >= 0 ? "+" : "";
  const plColor = plValue >= 0 ? colors.up : colors.down;
  const plBg = plValue >= 0 ? colors.upBg : colors.downBg;

  const dayValue = convert(dailyValue(s) * s.shares, s.currency);
  const dayColor = !Number.isFinite(dayValue) || dayValue === 0 ? colors.textSecondary : dayValue > 0 ? colors.up : colors.down;
  const dayBg = !Number.isFinite(dayValue) || dayValue === 0 ? colors.surface : dayValue > 0 ? colors.upBg : colors.downBg;
  const unavailable = dailyUnavailableReason(s) ?? (!Number.isFinite(dayValue) ? "Conversion de devise indisponible." : null);
  const session = s.assetType !== "crypto" ? s.lastSession : undefined;

  const [shares, setShares] = useState(String(s.shares));
  const [costBasis, setCostBasis] = useState(String(s.costBasis));
  const [costBasisCurrency, setCostBasisCurrency] = useState(s.costBasisCurrency ?? "EUR");
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const canSubmit = parseFloat(shares) > 0 && parseFloat(costBasis) >= 0;

  return (
    <>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.name}>{s.name}</Text>
        <View style={styles.typeBadge}>
          <Text style={styles.typeText}>{typeLabel}</Text>
        </View>
      </View>

      <View><Text style={styles.price}>{fmt(s.currentPrice, s.currency)}</Text>
        {secondary && <Text style={styles.secondaryAmount}>{secondary.price}</Text>}
      </View>

      {s.quoteStatus === "stale" && <Text style={{ color: colors.textMuted }}>Dernier cours connu{ s.quoteFetchedAt ? ` · ${new Date(s.quoteFetchedAt).toLocaleString("fr-FR")}` : "" }</Text>}
      {/* Holdings card */}
      <View style={styles.card}>
        <InfoRow label={qtyLabel} value={String(s.shares)} />
        <View style={styles.separator} />
        <InfoRow label="PRU" value={formatPurchasePrice(s.costBasis, s.costBasisCurrency ?? "EUR")} />
        <View style={styles.separator} />
        <InfoRow
          label="Valeur totale"
          secondary={secondary?.total}
          value={formatCurrency(totalValueConverted, displayCurrency)}
        />
      </View>

      {/* Performance card */}
      <View style={styles.card}>
        <View style={styles.changeRow}>
          <Text style={styles.infoLabel}>Jour</Text>
          <View style={[styles.changeBadge, { backgroundColor: dayBg }]}>
            <Text style={[styles.changeValue, { color: dayColor }]}>
              {formatDailyChange(dayValue, dailyPercent(s), displayCurrency)}
            </Text>
            {secondary && <Text style={styles.secondaryAmount}>{secondary.daily}</Text>}
          </View>
        </View>
        <Text style={styles.caption}>{DAILY_BASIS_LABEL}</Text>
        {unavailable && <Text style={styles.unavailable}>{unavailable}</Text>}
        <View style={styles.separator} />
        <View style={styles.changeRow}>
          <Text style={styles.infoLabel}>P&L</Text>
          <View style={[styles.changeBadge, { backgroundColor: plBg }]}>
            <Text style={[styles.changeValue, { color: plColor }]}>
              {`${plSign}${formatCurrency(plValue, displayCurrency)} (${formatPercent(s.gainLossPercent)})`}
            </Text>
            {secondary && <Text style={styles.secondaryAmount}>{secondary.profit}</Text>}
          </View>
        </View>
        {session && <>
          <View style={styles.separator} />
          <InfoRow label="Dernière séance" value={formatDailyPercent(session.percent)} />
          <Text style={styles.caption}>{session.date.split("-").reverse().join("/")}</Text>
        </>}
      </View>

      {/* Edit section */}
      {onSave && (
        <View style={styles.card}>
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>
              {s.assetType === "crypto" ? "Quantité" : "Nombre d\u2019actions"}
            </Text>
            <TextInput
              style={styles.input}
              value={shares}
              onChangeText={(t) => setShares(t.replace(",", "."))}
              keyboardType="decimal-pad"
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>PRU ({costBasisCurrency})</Text>
            <TouchableOpacity onPress={() => setCurrencyOpen(true)}><Text style={{ color: colors.accent }}>Devise du PRU : {costBasisCurrency}</Text></TouchableOpacity>
            <CurrencyPicker visible={currencyOpen} selected={costBasisCurrency} onSelect={setCostBasisCurrency} onClose={() => setCurrencyOpen(false)} title="Devise du PRU" includePence />
            <TextInput
              style={styles.input}
              value={costBasis}
              onChangeText={(t) => setCostBasis(t.replace(",", "."))}
              keyboardType="decimal-pad"
            />
          </View>

          <TouchableOpacity
            style={[styles.submitBtn, !canSubmit && styles.submitDisabled]}
            onPress={() =>
              onSave({
                shares: parseFloat(shares),
                costBasis: parseFloat(costBasis),
                costBasisCurrency,
              })
            }
            disabled={!canSubmit}
          >
            <Text style={styles.submitText}>Enregistrer</Text>
          </TouchableOpacity>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  amounts: { flex: 1, alignItems: "flex-end" },
  secondaryAmount: { color: colors.textSecondary, fontSize: 11, lineHeight: 17, flexShrink: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  name: {
    color: colors.white,
    fontSize: 22,
    fontWeight: "700",
    flex: 1,
  },
  typeBadge: {
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.xs,
  },
  typeText: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  price: {
    color: colors.text,
    fontSize: 28,
    fontWeight: "300",
  },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    padding: spacing.lg,
  },
  separator: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.sm,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: spacing.xs,
  },
  infoLabel: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  caption: { color: colors.textSecondary, fontSize: 11, lineHeight: 16 },
  unavailable: { color: colors.textSecondary, fontSize: 12, lineHeight: 18, marginTop: spacing.sm },
  infoValue: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  changeRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: spacing.xs,
  },
  changeBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.xs,
    flexShrink: 1,
  },
  changeValue: {
    fontSize: 13,
    fontWeight: "600",
  },
  fieldGroup: {
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  fieldLabel: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: colors.bg,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: 14,
  },
  submitBtn: {
    backgroundColor: colors.accent,
    paddingVertical: spacing.md,
    borderRadius: radius.sm,
    alignItems: "center",
    marginTop: spacing.xs,
  },
  submitDisabled: {
    opacity: 0.5,
  },
  submitText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: "600",
  },
});
