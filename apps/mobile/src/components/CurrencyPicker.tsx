import React from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  TouchableWithoutFeedback,
} from "react-native";
import { SUPPORTED_CURRENCIES } from "@folioma/core";
import { colors, spacing, radius } from "../theme";

const CURRENCY_LABELS: Record<string, string> = {
  EUR: "Euro",
  USD: "Dollar américain",
  GBP: "Livre sterling",
  CHF: "Franc suisse",
  JPY: "Yen japonais",
  CAD: "Dollar canadien",
  AUD: "Dollar australien",
  HKD: "Dollar de Hong Kong",
  SGD: "Dollar de Singapour",
  KRW: "Won sud-coréen",
  CNY: "Yuan chinois",
  SEK: "Couronne suédoise",
  NOK: "Couronne norvégienne",
  DKK: "Couronne danoise",
  NZD: "Dollar néo-zélandais",
  MXN: "Peso mexicain",
  BRL: "Réal brésilien",
  INR: "Roupie indienne",
  ZAR: "Rand sud-africain",
  TWD: "Dollar taïwanais",
};

const CURRENCIES = SUPPORTED_CURRENCIES.map((code) => ({
  code,
  label: CURRENCY_LABELS[code] ?? code,
}));

interface Props {
  visible: boolean;
  selected: string | null;
  onSelect: (currency: string) => void;
  onClose: () => void;
  title?: string;
  includePence?: boolean;
  allowNone?: boolean;
  excludeCurrency?: string;
}

export function CurrencyPicker({ visible, selected, onSelect, onClose, title = "Devise d’affichage", includePence = false, allowNone = false, excludeCurrency }: Props) {
  const choices = (includePence ? [...CURRENCIES, { code: "GBX", label: "Pence sterling" }] : CURRENCIES).filter(item => item.code !== excludeCurrency);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <View style={styles.sheet}>
              <View style={styles.header}>
                <Text style={styles.title}>{title}</Text>
              </View>
              <FlatList
                data={allowNone ? [{ code: "", label: "Aucune" }, ...choices] : choices}
                keyExtractor={(item) => item.code}
                renderItem={({ item }) => {
                  const isActive = item.code === (selected ?? "");
                  return (
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={item.code ? `${item.code} · ${item.label}` : item.label}
                      accessibilityState={{ selected: isActive }}
                      style={[styles.row, isActive && styles.rowActive]}
                      onPress={() => {
                        onSelect(item.code);
                        onClose();
                      }}
                    >
                      <Text style={[styles.code, isActive && styles.codeActive]}>
                        {item.code || "—"}
                      </Text>
                      <Text style={[styles.label, isActive && styles.labelActive]}>
                        {item.label}
                      </Text>
                      {isActive && <View style={styles.dot} />}
                    </TouchableOpacity>
                  );
                }}
              />
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    paddingBottom: 32,
    maxHeight: "60%",
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
    textAlign: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  rowActive: {
    backgroundColor: colors.surfaceElevated,
  },
  code: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    width: 44,
  },
  codeActive: {
    color: colors.accent,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 14,
    flex: 1,
  },
  labelActive: {
    color: colors.text,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
  },
});
