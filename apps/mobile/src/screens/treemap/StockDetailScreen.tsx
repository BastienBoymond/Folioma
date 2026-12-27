import React, { useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Linking,
} from "react-native";
import { Newspaper, ExternalLink } from "lucide-react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useAppStore } from "../../store/useAppStore";
import { StockInfo } from "../../components/StockInfo";
import { DividendCard } from "../../components/DividendCard";
import { colors, spacing, radius } from "../../theme";
import type { TreemapStackParams } from "../../navigation/types";

type Props = NativeStackScreenProps<TreemapStackParams, "StockDetail">;

export function StockDetailScreen({ route, navigation }: Props) {
  const stock = useAppStore((state) => state.enrichedStocks.find((s) => s.id === route.params.stock.id)) ?? { ...route.params.stock, quoteStatus: "stale" as const };
  const { updateStock } = useAppStore();

  const handleSave = useCallback(
    async (update: { shares: number; costBasis: number; costBasisCurrency: string }) => {
      await updateStock(stock.id, update);
      navigation.goBack();
    },
    [updateStock, stock.id, navigation]
  );

  const assetType = stock.assetType ?? "stock";
  const externalUrl =
    assetType === "crypto"
      ? `https://www.binance.com/trade/${stock.code}_USDT`
      : `https://www.boursorama.com/cours/${stock.code}/`;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <StockInfo stock={stock} onSave={handleSave} />

        {/* Dividend info (stocks only) */}
        {stock.assetType !== "crypto" && <DividendCard stock={stock} />}

        {/* Action buttons */}
        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => navigation.navigate("Articles", { stock })}
          >
            <Newspaper size={18} color={colors.accent} />
            <Text style={styles.actionText}>Actualités & Résumé IA</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionBtnSecondary}
            onPress={() => Linking.openURL(externalUrl)}
          >
            <ExternalLink size={18} color={colors.text} />
            <Text style={styles.actionTextSecondary}>
              {assetType === "crypto"
                ? "Voir sur Binance"
                : "Voir sur Boursorama"}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: spacing.xl,
    gap: spacing.md,
  },
  actions: {
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.accentGlow,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
  },
  actionText: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: "600",
  },
  actionBtnSecondary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
  },
  actionTextSecondary: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "500",
  },
});
