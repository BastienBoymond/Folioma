import React from "react";
import { View, Text, ScrollView, Pressable, StyleSheet } from "react-native";
import { LockKeyhole } from "lucide-react-native";
import { PREMIUM_FEATURES } from "@folioma/core";
import type { PremiumPaywallProps } from "@folioma/shared-types";
import { usePremiumCheckout } from "../hooks/usePremiumCheckout";
import { colors } from "../theme";

export function PremiumFeaturePaywall({ feature, onBack, onUpgrade }: PremiumPaywallProps) {
  const details = PREMIUM_FEATURES[feature];
  const { status, error, subscribing, handleSubscribe, retry } = usePremiumCheckout();
  return <ScrollView style={styles.root} contentContainerStyle={styles.content}>
    <View style={styles.heading}><Text accessibilityRole="header" style={styles.feature}>{details.name}</Text><Text style={styles.caption}>Aperçu illustratif</Text></View>
    <View style={styles.stage}>
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.preview}>
        {details.previewLabels.map(label => <View key={label} style={styles.tile}><Text style={styles.caption}>{label}</Text><Text style={styles.placeholder}>— —</Text><View style={styles.bars}>{[45, 85, 60, 90].map((height, i) => <View key={i} style={[styles.bar, { height }]} />)}</View></View>)}
      </View>
      <View style={styles.card}>
        <View style={styles.lock}><LockKeyhole size={22} color={colors.accent} /></View>
        <Text style={styles.eyebrow}>Réservé à Premium</Text>
        <Text accessibilityRole="header" style={styles.title}>{details.headline}</Text>
        <Text style={styles.description}>{details.description}</Text>
        <View style={styles.price}><Text style={styles.amount}>4,99 €</Text><Text style={styles.caption}>/ mois</Text></View>
        <Text style={styles.terms}>Toutes les fonctions Premium · Résiliable à tout moment.</Text>
        {error !== "" && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        {status === "loading" ? <Text accessibilityLiveRegion="polite" style={styles.description}>Vérification de votre compte…</Text>
          : status === "paid" ? <Text style={styles.description}>Vous êtes déjà Premium !</Text>
          : <Pressable accessibilityRole="button" disabled={subscribing} accessibilityState={{ disabled: subscribing }} style={[styles.primary, subscribing && styles.disabled]}
              onPress={status === "unavailable" ? retry : status === "anonymous" ? onUpgrade : handleSubscribe}>
              <Text style={styles.primaryText}>{subscribing ? "Ouverture du paiement…" : status === "unavailable" ? "Réessayer" : status === "anonymous" ? "Se connecter pour continuer" : "Débloquer avec Premium"}</Text>
            </Pressable>}
        <Text style={styles.payment}>Confirmation sur le paiement sécurisé Stripe.</Text>
        <Pressable accessibilityRole="button" onPress={onBack} style={styles.back}><Text style={styles.backText}>Revenir à la vue d’ensemble</Text></Pressable>
      </View>
    </View>
    {feature !== "contribution" && <Text style={styles.footnote}>La couverture dépend des ETF et des données disponibles. Les sources et les limites sont indiquées dans l’analyse.</Text>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg }, content: { padding: 12, paddingBottom: 32, gap: 16 },
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },
  feature: { fontSize: 19, fontWeight: "600", color: colors.text }, caption: { color: colors.textSecondary, fontSize: 11 },
  stage: { position: "relative", padding: 12, alignItems: "center" },
  preview: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, overflow: "hidden", opacity: .2, flexDirection: "row", gap: 10 },
  tile: { flex: 1, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  placeholder: { color: colors.text, fontSize: 30, marginVertical: 18 }, bars: { flexDirection: "row", alignItems: "flex-end", gap: 6 },
  bar: { flex: 1, borderRadius: 4, backgroundColor: colors.accent },
  card: { width: "100%", maxWidth: 430, padding: 20, paddingBottom: 10, alignItems: "center", borderRadius: 20, borderWidth: 1, borderColor: colors.accentGlow, backgroundColor: colors.surface },
  lock: { width: 46, height: 46, borderRadius: 14, backgroundColor: colors.accentGlow, alignItems: "center", justifyContent: "center" },
  eyebrow: { fontSize: 11, fontWeight: "600", color: colors.accent, marginTop: 14 },
  title: { color: colors.text, fontSize: 24, lineHeight: 29, fontWeight: "700", letterSpacing: -.7, textAlign: "center", marginVertical: 10 },
  description: { color: colors.textSecondary, fontSize: 13, lineHeight: 21, textAlign: "center" },
  price: { flexDirection: "row", alignItems: "baseline", justifyContent: "center", gap: 6, marginTop: 16 },
  amount: { color: colors.text, fontSize: 35, fontWeight: "700", letterSpacing: -1 },
  terms: { color: colors.textSecondary, fontSize: 10, lineHeight: 16, textAlign: "center", marginTop: 4, marginBottom: 18 },
  primary: { width: "100%", minHeight: 48, padding: 12, alignItems: "center", justifyContent: "center", borderRadius: 9, backgroundColor: colors.accent },
  primaryText: { color: colors.white, fontSize: 13, fontWeight: "600", textAlign: "center" }, disabled: { opacity: .6 },
  payment: { color: colors.textSecondary, fontSize: 10, lineHeight: 17, textAlign: "center", marginTop: 12 },
  back: { minHeight: 44, width: "100%", alignItems: "center", justifyContent: "center", marginTop: 5 },
  backText: { color: colors.textSecondary, fontSize: 12, textAlign: "center" },
  error: { padding: 12, marginBottom: 12, color: colors.text, backgroundColor: colors.accentGlow, fontSize: 12, lineHeight: 20, borderRadius: 8 },
  footnote: { color: colors.textSecondary, fontSize: 11, lineHeight: 18, textAlign: "center" },
});
