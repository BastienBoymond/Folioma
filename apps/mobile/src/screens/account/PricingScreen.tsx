import React from "react";
import { View, Text, Pressable, ScrollView, StyleSheet } from "react-native";
import { BarChart3, Layers3, Target } from "lucide-react-native";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { AccountStackParams } from "../../navigation/types";
import { usePremiumCheckout } from "../../hooks/usePremiumCheckout";
import { colors, spacing, radius } from "../../theme";

const FEATURES = [
  { Icon: BarChart3, title: "Comprenez vos ETF", description: "Frais annuels en euros, entreprises en commun et simulation d’un nouvel ETF." },
  { Icon: Target, title: "Préparez vos versements", description: "Un budget, votre répartition cible et les achats estimés pour vous en rapprocher." },
  { Icon: Layers3, title: "Réunissez vos portefeuilles", description: "Autant de portefeuilles que nécessaire et une vue consolidée de vos placements." },
];

export function PricingScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<AccountStackParams>>();
  const { status, loggedIn, subscribing, error, handleSubscribe, retry } = usePremiumCheckout();

  const leave = () => navigation.canGoBack() ? navigation.goBack() : navigation.navigate("Account");

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>Folioma Premium</Text>
        <Text accessibilityRole="header" style={styles.title}>Comprenez vos placements.{"\n"}<Text style={styles.titleMuted}>Préparez la suite.</Text></Text>
        <Text style={styles.intro}>Vos ETF, vos prochains versements et tous vos portefeuilles, au même endroit.</Text>
      </View>

      <View style={styles.offer}>
        <View style={styles.offerHeading}><Text style={styles.offerTitle}>Tout Premium.</Text><Text style={styles.badge}>Sans engagement</Text></View>
        <View style={styles.price}><Text style={styles.priceAmount}>4,99 €</Text><Text style={styles.pricePeriod}>/ mois</Text></View>
        <Text style={styles.billing}>Abonnement mensuel, résiliable à tout moment.</Text>
        <Text style={styles.included}>✓ Toutes les fonctions Premium incluses</Text>
        {error !== "" && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        {status === "loading" ? (
          <Text accessibilityLiveRegion="polite" style={styles.note}>Vérification de votre compte…</Text>
        ) : status === "paid" ? (
          <Text style={styles.active}>Vous êtes déjà Premium !</Text>
        ) : status === "anonymous" ? (
          <Pressable accessibilityRole="button" onPress={() => navigation.navigate("Auth")} style={styles.cta}><Text style={styles.ctaText}>Se connecter pour continuer</Text></Pressable>
        ) : status === "unavailable" ? (
          <Pressable accessibilityRole="button" onPress={retry} style={styles.cta}><Text style={styles.ctaText}>Réessayer</Text></Pressable>
        ) : (
          <>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: subscribing || !loggedIn }} onPress={handleSubscribe} disabled={subscribing || !loggedIn} style={[styles.cta, subscribing && styles.disabled]}>
              <Text style={styles.ctaText}>{subscribing ? "Ouverture du paiement…" : "Passer en Premium — 4,99 €/mois"}</Text>
            </Pressable>
            <Text style={styles.note}>Vous confirmerez sur le paiement sécurisé Stripe.</Text>
          </>
        )}
        <Pressable accessibilityRole="button" onPress={leave} style={styles.freeButton}><Text style={styles.freeText}>{status === "paid" ? "Retour à mon compte" : "Continuer gratuitement"}</Text></Pressable>
      </View>

      <View style={styles.benefits}>
        {FEATURES.map(({ Icon, title, description }) => (
          <View style={styles.feature} key={title}>
            <View style={styles.featureIcon}><Icon size={20} color={colors.accent} /></View>
            <View style={styles.featureText}><Text accessibilityRole="header" style={styles.featureTitle}>{title}</Text><Text style={styles.featureDescription}>{description}</Text></View>
          </View>
        ))}
        <Text style={styles.also}>Également inclus : résumés IA de l’actualité et connexions API / MCP.</Text>
        <Text style={styles.limits}>L’analyse peut être partielle selon les ETF et les données disponibles. Les sources, les dates et la couverture restent visibles.</Text>
      </View>
      <Text style={styles.footer}>Le suivi d’un portefeuille reste gratuit. Treemap, historique, dividendes, répartition, import et partage sont déjà inclus.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.xl, paddingBottom: 40 },
  header: { gap: spacing.sm },
  eyebrow: { color: colors.accent, fontSize: 12, fontWeight: "600", letterSpacing: 1 },
  title: { color: colors.text, fontSize: 29, fontWeight: "700", lineHeight: 35, letterSpacing: -1 },
  titleMuted: { color: colors.textSecondary },
  intro: { color: colors.textSecondary, fontSize: 13, lineHeight: 21 },
  offer: { backgroundColor: colors.surface, borderColor: colors.accentGlow, borderWidth: 1, borderRadius: 20, padding: 18 },
  offerHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: spacing.sm },
  offerTitle: { fontSize: 16, fontWeight: "600", color: colors.text },
  badge: { color: colors.accent, backgroundColor: colors.accentGlow, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 5, fontSize: 10 },
  price: { flexDirection: "row", alignItems: "baseline", gap: spacing.sm, marginTop: spacing.lg },
  priceAmount: { color: colors.text, fontSize: 48, fontWeight: "700", letterSpacing: -2 },
  pricePeriod: { color: colors.textSecondary, fontSize: 13 },
  billing: { color: colors.textSecondary, fontSize: 12, lineHeight: 20, marginTop: spacing.sm },
  included: { color: colors.text, fontSize: 12, lineHeight: 20, marginTop: spacing.lg, paddingVertical: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border },
  cta: { minHeight: 48, justifyContent: "center", alignItems: "center", backgroundColor: colors.accent, borderRadius: radius.md, padding: spacing.md },
  ctaText: { color: colors.white, fontSize: 13, fontWeight: "700", textAlign: "center" },
  disabled: { opacity: .6 },
  note: { color: colors.textSecondary, fontSize: 11, lineHeight: 18, textAlign: "center", marginTop: spacing.md },
  freeButton: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: spacing.sm },
  freeText: { color: colors.textSecondary, fontSize: 12 },
  active: { color: colors.accent, fontSize: 15, fontWeight: "600", textAlign: "center", paddingVertical: spacing.md },
  error: { color: colors.text, fontSize: 12, lineHeight: 20, padding: spacing.md, backgroundColor: colors.accentGlow, borderRadius: radius.md, marginBottom: spacing.lg },
  benefits: { gap: spacing.xl },
  feature: { flexDirection: "row", alignItems: "flex-start", gap: spacing.lg },
  featureIcon: { width: 42, height: 42, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  featureText: { flex: 1, gap: spacing.xs },
  featureTitle: { color: colors.text, fontSize: 16, fontWeight: "600" },
  featureDescription: { color: colors.textSecondary, fontSize: 13, lineHeight: 21 },
  also: { color: colors.text, fontSize: 12, lineHeight: 20, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.lg },
  limits: { color: colors.textSecondary, fontSize: 11, lineHeight: 18 },
  footer: { color: colors.textSecondary, fontSize: 11, lineHeight: 18, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.lg },
});
