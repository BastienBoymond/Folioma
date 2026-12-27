import React, { useState } from "react";
import { View, TouchableOpacity, Text, StyleSheet } from "react-native";
import type { AssetFilter, ColorMode } from "@folioma/shared-types";
import { useUiStore } from "../store/useUiStore";
import { CurrencyPicker } from "./CurrencyPicker";
import { colors, spacing, radius } from "../theme";

const filterLabels: Record<AssetFilter, string> = {
  all: "Tous",
  stock: "Actions",
  crypto: "Crypto",
};

interface Props {
  assetFilter: AssetFilter;
  colorMode: ColorMode;
  onFilterPress: () => void;
  onColorModePress: () => void;
}

export function FilterBar({
  assetFilter,
  colorMode,
  onFilterPress,
  onColorModePress,
}: Props) {
  const { displayCurrency, setDisplayCurrency, secondaryCurrency, setSecondaryCurrency } = useUiStore();
  const [pickerVisible, setPickerVisible] = useState(false);
  const [secondaryPickerVisible, setSecondaryPickerVisible] = useState(false);

  return (
    <>
      <View style={styles.container}>
        <View style={styles.segmentGroup}>
          <TouchableOpacity
            onPress={onFilterPress}
            style={[styles.btn, assetFilter !== "all" && styles.btnActive]}
          >
            <Text
              style={[
                styles.btnText,
                assetFilter !== "all" && styles.btnTextActive,
              ]}
            >
              {filterLabels[assetFilter]}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.segmentGroup}>
          <TouchableOpacity
            onPress={() => setPickerVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Devise principale"
            style={styles.btn}
          >
            <Text style={styles.btnText}>{displayCurrency}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setSecondaryPickerVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Devise secondaire"
            style={styles.btn}
          >
            <Text style={styles.btnText}>{secondaryCurrency ? `+ ${secondaryCurrency}` : "+ Devise"}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onColorModePress}
            style={[styles.btn, styles.modeBtn]}
          >
            <Text style={styles.btnText}>
              {colorMode === "daily" ? "Jour" : "P&L"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <CurrencyPicker
        visible={pickerVisible}
        selected={displayCurrency}
        onSelect={setDisplayCurrency}
        onClose={() => setPickerVisible(false)}
      />
      <CurrencyPicker
        visible={secondaryPickerVisible}
        selected={secondaryCurrency}
        onSelect={setSecondaryCurrency}
        onClose={() => setSecondaryPickerVisible(false)}
        title="Devise secondaire"
        allowNone
        excludeCurrency={displayCurrency}
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  segmentGroup: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  btn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 1,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
  },
  btnActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  modeBtn: {},
  btnText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  btnTextActive: {
    color: colors.white,
  },
});
