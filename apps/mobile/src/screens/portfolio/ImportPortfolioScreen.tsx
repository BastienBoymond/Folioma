import React, { useState } from "react";
import { ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { ImportedHolding } from "@folioma/shared-types";
import { parsePortfolioCsv } from "@folioma/bank-sync";
import { CurrencyPicker } from "../../components/CurrencyPicker";
import { useAppStore } from "../../store/useAppStore";
import type { PortfolioStackParams } from "../../navigation/types";
import { colors, spacing } from "../../theme";

// TODO(platform): native PDF/file picking remains separate from pasted CSV import.
export function ImportPortfolioScreen({ navigation }: NativeStackScreenProps<PortfolioStackParams, "ImportPortfolio">) {
  const [csv, setCsv] = useState("");
  const [holdings, setHoldings] = useState<ImportedHolding[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const addStock = useAppStore((state) => state.addStock);
  const canImport = holdings.length > 0 && holdings.every((h) => h.costBasisCurrency);

  async function importHoldings() {
    if (!canImport || busy) return;
    setBusy(true);
    setError("");
    try {
      for (const holding of holdings) {
        await addStock(holding.isin, holding.quantity, holding.averageBuyIn, holding.assetType, holding.costBasisCurrency);
        // Remove completed entries so a retry cannot import them a second time.
        setHoldings((remaining) => remaining.filter((item) => item !== holding));
      }
      navigation.goBack();
    } catch (err) { setError(err instanceof Error ? err.message : "Échec de l’import."); }
    finally { setBusy(false); }
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <Text style={{ color: colors.text }}>Collez le contenu CSV de votre relevé, puis vérifiez la devise de chaque prix de revient.</Text>
      <TextInput accessibilityLabel="Relevé CSV" multiline value={csv} onChangeText={setCsv} editable={!busy} style={{ color: colors.text, borderColor: colors.border, borderWidth: 1, minHeight: 120, padding: spacing.md }} />
      <TouchableOpacity disabled={busy} onPress={() => {
        const parsed = parsePortfolioCsv(csv);
        setHoldings(parsed);
        setError(parsed.length ? "" : "Aucun actif reconnu dans ce CSV.");
      }}><Text style={{ color: colors.accent }}>Analyser le relevé</Text></TouchableOpacity>
      {holdings.map((holding, index) => (
        <View key={`${holding.isin}:${index}`} style={{ backgroundColor: colors.surface, padding: spacing.md, gap: spacing.sm }}>
          <Text style={{ color: colors.text }}>{holding.name} · {holding.quantity} unités</Text>
          <Text style={{ color: colors.textMuted }}>PRU : {holding.averageBuyIn} {holding.costBasisCurrency ?? "—"}</Text>
          {!holding.pruAvailable && <Text style={{ color: colors.textMuted }}>PRU estimé : à vérifier après l’import.</Text>}
          <TouchableOpacity disabled={busy} onPress={() => setSelected(index)}><Text style={{ color: colors.accent }}>Devise du PRU : {holding.costBasisCurrency ?? "à choisir"}</Text></TouchableOpacity>
        </View>
      ))}
      <CurrencyPicker title="Devise du PRU" includePence visible={selected !== null} selected={selected === null ? "" : holdings[selected]?.costBasisCurrency ?? ""} onClose={() => setSelected(null)} onSelect={(currency) => setHoldings((items) => items.map((item, i) => i === selected ? { ...item, costBasisCurrency: currency } : item))} />
      {!!error && <Text accessibilityRole="alert" style={{ color: colors.down }}>{error}</Text>}
      <TouchableOpacity disabled={!canImport || busy} onPress={importHoldings}><Text style={{ color: canImport && !busy ? colors.accent : colors.textMuted }}>{busy ? "Import en cours…" : "Importer les actifs"}</Text></TouchableOpacity>
    </ScrollView>
  );
}
