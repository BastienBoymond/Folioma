import React from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { colors } from "../theme";

export function AllocationTab({ label, active, onSelect }: {
  label: string;
  active: boolean;
  onSelect: () => void;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ selected: active }} onPress={onSelect}
    style={[styles.button, active && styles.active]}>
    <Text style={[styles.label, active && styles.activeLabel]}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  button: { paddingVertical: 12, minHeight: 46, justifyContent: "center", borderBottomWidth: 2, borderBottomColor: "transparent" },
  active: { borderBottomColor: colors.accent },
  label: { color: colors.textSecondary, fontSize: 12 }, activeLabel: { color: colors.text },
});
