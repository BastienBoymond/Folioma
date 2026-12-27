import React from "react";
import { Text, TouchableOpacity, View, StyleSheet } from "react-native";
import { formatCurrency, wealthScopeLabel } from "@folioma/core";
import { useWealth } from "../hooks/useWealth";
import { colors } from "../theme";

export function WealthCard({ onPress }: { onPress: () => void }) {
  const { summary, state, currency } = useWealth();
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel="Voir mon patrimoine total" onPress={onPress} style={styles.card}>
    <View style={styles.summary}><Text style={styles.label}>PATRIMOINE TOTAL</Text><Text style={styles.total}>{summary?.totalValue != null ? formatCurrency(summary.totalValue, currency.displayCurrency) : state.loading ? "Chargement…" : "Indisponible"}</Text>
      <Text style={styles.detail}>{wealthScopeLabel(state.data)}</Text>
      {(state.error || summary?.partial) && <Text style={styles.detail}>{state.error ? "Données à actualiser" : "Valorisation partielle"}</Text>}</View>
    <Text style={styles.link}>Voir tout →</Text>
  </TouchableOpacity>;
}
const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, padding: 16, borderBottomColor: colors.border, borderBottomWidth: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  summary: { flex: 1 },
  label: { color: colors.textMuted, fontSize: 10, letterSpacing: 1 }, total: { color: colors.text, fontSize: 24, fontWeight: "700", marginTop: 4 },
  detail: { color: colors.textMuted, fontSize: 10, marginTop: 4 }, link: { color: colors.accent, fontSize: 12 },
});
