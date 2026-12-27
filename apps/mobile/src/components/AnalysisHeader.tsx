import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { colors } from "../theme";

export function AnalysisHeader({ title, description, refresh, loading }: {
  title: string;
  description: string;
  refresh?: () => void;
  loading?: boolean;
}) {
  return <View style={s.header}><View style={s.copy}>
    <Text accessibilityRole="header" style={s.title}>{title}</Text>
    <Text style={s.description}>{description}</Text>
  </View>{refresh && <Pressable accessibilityRole="button" accessibilityLabel="Actualiser" accessibilityState={{ disabled: loading }} disabled={loading} onPress={refresh} style={[s.refresh, loading && s.disabled]}><Text style={s.icon} accessible={false}>↻</Text></Pressable>}</View>;
}
const s = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "flex-start", gap: 12 }, copy: { flex: 1 },
  title: { color: colors.text, fontSize: 24, fontWeight: "600", letterSpacing: -.6, lineHeight: 30 },
  description: { color: colors.textSecondary, fontSize: 12, lineHeight: 19, marginTop: 6 },
  refresh: { width: 44, minHeight: 44, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  icon: { color: colors.textSecondary, fontSize: 24 }, disabled: { opacity: .45 },
});
