import { CurrencyPicker } from "../../components/CurrencyPicker";
import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useAppStore } from "../../store/useAppStore";
import { colors, spacing, radius } from "../../theme";
import type { PortfolioStackParams } from "../../navigation/types";

type Props = NativeStackScreenProps<PortfolioStackParams, "AddStock">;

export function AddStockScreen({ navigation, route }: Props) {
  const { addStock, updateStock } = useAppStore();
  const stock = route.params?.stock;
  const [assetType, setAssetType] = useState<"stock" | "crypto">(stock?.assetType ?? "stock");
  const [code, setCode] = useState(stock?.code ?? "");
  const [shares, setShares] = useState(stock ? String(stock.shares) : "");
  const [costBasis, setCostBasis] = useState(stock ? String(stock.costBasis) : "");
  const [costBasisCurrency, setCostBasisCurrency] = useState(stock?.costBasisCurrency ?? "EUR");
  const [currencyOpen, setCurrencyOpen] = useState(false);

  const canSubmit =
    code.trim().length > 0 &&
    parseFloat(shares) > 0 &&
    parseFloat(costBasis) >= 0;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    if (stock) await updateStock(stock.id, { shares: parseFloat(shares), costBasis: parseFloat(costBasis), costBasisCurrency });
    else await addStock(
      code.trim(),
      parseFloat(shares),
      parseFloat(costBasis),
      assetType === "crypto" ? "crypto" : undefined,
      costBasisCurrency
    );
    navigation.goBack();
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={styles.form}>
        <View style={styles.toggleRow}>
          <TouchableOpacity
            style={[styles.toggleBtn, assetType === "stock" && styles.toggleActive]}
            onPress={() => setAssetType("stock")}
          >
            <Text
              style={[
                styles.toggleText,
                assetType === "stock" && styles.toggleTextActive,
              ]}
            >
              Action
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleBtn, assetType === "crypto" && styles.toggleActive]}
            onPress={() => setAssetType("crypto")}
          >
            <Text
              style={[
                styles.toggleText,
                assetType === "crypto" && styles.toggleTextActive,
              ]}
            >
              Crypto
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Code</Text>
          <TextInput
            style={styles.input}
            value={code}
            editable={!stock}
            onChangeText={setCode}
            placeholder={
              assetType === "crypto" ? "BTC, ETH, SOL\u2026" : "ISIN ou symbole"
            }
            placeholderTextColor={colors.textMuted}
            autoCapitalize="characters"
            autoCorrect={false}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>
            {assetType === "crypto" ? "Quantit\u00e9" : "Nombre d\u2019actions"}
          </Text>
          <TextInput
            style={styles.input}
            value={shares}
            onChangeText={(t) => setShares(t.replace(",", "."))}
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            keyboardType="decimal-pad"
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>PRU ({costBasisCurrency})</Text>
          <TouchableOpacity onPress={() => setCurrencyOpen(true)}><Text style={{ color: colors.accent }}>Devise du PRU : {costBasisCurrency}</Text></TouchableOpacity>
          <CurrencyPicker visible={currencyOpen} selected={costBasisCurrency} onSelect={setCostBasisCurrency} onClose={() => setCurrencyOpen(false)} title="Devise du PRU" includePence />
          <TextInput
            style={styles.input}
            value={costBasis}
            onChangeText={(t) => setCostBasis(t.replace(",", "."))}
            placeholder="0.00"
            placeholderTextColor={colors.textMuted}
            keyboardType="decimal-pad"
          />
        </View>

        <TouchableOpacity
          style={[styles.submitBtn, !canSubmit && styles.submitDisabled]}
          onPress={handleSubmit}
          disabled={!canSubmit}
        >
          <Text style={styles.submitText}>{stock ? "Enregistrer" : "Ajouter"}</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  form: {
    padding: spacing.xl,
    gap: spacing.lg,
  },
  toggleRow: {
    flexDirection: "row",
    gap: spacing.xs,
    backgroundColor: colors.bg,
    padding: 3,
    borderRadius: radius.sm,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radius.xs,
    alignItems: "center",
    backgroundColor: "transparent",
  },
  toggleActive: {
    backgroundColor: colors.accent,
  },
  toggleText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: "500",
  },
  toggleTextActive: {
    color: colors.white,
    fontWeight: "600",
  },
  fieldGroup: {
    gap: spacing.xs,
  },
  label: {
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
    marginTop: spacing.sm,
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
