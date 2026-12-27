import { CompanyExposureView } from "./CompanyExposureView";
import { PremiumAnalysis } from "./PremiumAnalysis";
import { ContributionPlanner } from "./ContributionPlanner";
import { AnalysisHeader } from "./AnalysisHeader";
import { AllocationTab } from "./AllocationTab";
import { PremiumFeaturePaywall } from "./PremiumFeaturePaywall";
import React, { useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, Pressable, StyleSheet } from "react-native";
import Svg, { Circle, Text as SvgText } from "react-native-svg";
import type { AllocationDimension, AllocationGroup, CompanyAnalysisProps, ContributionPlannerProps, PremiumAnalysisProps } from "@folioma/shared-types";
type Props = CompanyAnalysisProps & { insights?: PremiumAnalysisProps; planner?: ContributionPlannerProps };
import {
  ALLOCATION_DIMENSIONS, ASSET_CATEGORY_LABELS, allocationColor, buildAllocationSummary,
  formatAllocationPercent as pct, formatCurrency, selectAllocationDetails,
} from "@folioma/core";
import { colors } from "../theme";

function Donut({ groups, selectedId, choose }: { groups: AllocationGroup[]; selectedId: string | null; choose: (id: string) => void }) {
  const circumference = 2 * Math.PI * 72;
  let offset = 0;
  return <View style={styles.donut}><Svg width={200} height={200} viewBox="0 0 200 200" accessible={false}>
    <Circle cx={100} cy={100} r={72} fill="none" stroke={colors.surfaceElevated} strokeWidth={22} />
    {groups.map(group => {
      const start = offset;
      offset += group.weight;
      return <Circle key={group.id} cx={100} cy={100} r={72} fill="none" stroke={group.color}
        strokeWidth={selectedId === group.id ? 28 : 22} strokeDasharray={[group.weight * circumference, circumference]}
        strokeDashoffset={-start * circumference} rotation={-90} origin="100, 100" onPress={() => choose(group.id)} />;
    })}
    <SvgText x={100} y={99} textAnchor="middle" fill={colors.text} fontSize={32} fontWeight="700">{groups.length}</SvgText>
    <SvgText x={100} y={120} textAnchor="middle" fill={colors.textSecondary} fontSize={11}>{groups.length === 1 ? "catégorie" : "catégories"}</SvgText>
  </Svg></View>;
}

function Metric({ label, value, note, primary }: { label: string; value: string; note: string; primary?: boolean }) {
  return <View style={[styles.metric, primary && styles.metricPrimary]}><Text style={styles.muted}>{label}</Text><Text style={[styles.metricValue, primary && styles.primaryValue]} adjustsFontSizeToFit numberOfLines={1}>{value}</Text><Text style={styles.small} numberOfLines={2}>{note}</Text></View>;
}

function AllocationOverview({ holdings, stocks, currency, assetFilter = "all", loading }: Props) {
  const [dimension, setDimension] = useState<AllocationDimension>("category");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const summary = useMemo(() => buildAllocationSummary(holdings, stocks, currency, assetFilter), [holdings, stocks, currency, assetFilter]);
  const details = selectAllocationDetails(summary, selectedId);
  const fmt = (value: number | null) => value === null ? "—" : formatCurrency(value, currency.displayCurrency);
  const choose = (id: string) => setSelectedId(current => current === id ? null : id);
  useEffect(() => { if (selectedId && !details.group) setSelectedId(null); }, [selectedId, details.group]);
  const first = summary.topPositions[0];
  const scope = assetFilter === "all" ? "Tous les actifs" : assetFilter === "crypto" ? "Crypto" : "Titres boursiers";

  if (loading && holdings.length === 0) return <View style={styles.empty}><Text style={styles.muted}>Chargement de la répartition…</Text></View>;
  if (summary.positions.length === 0) return <View style={styles.empty}><Text style={styles.heading}>Aucun actif à analyser</Text>
    <Text style={styles.muted}>{holdings.length ? "Aucune position ne correspond au filtre sélectionné." : "Ajoutez des positions pour découvrir la répartition de votre portefeuille."}</Text></View>;

  return <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
    <AnalysisHeader title="Répartition du portefeuille" description="La composition de vos placements, en un coup d’œil. Chaque ETF compte comme une position." />
    <Text style={styles.muted}>{scope} · {currency.displayCurrency}</Text>
    {summary.notices.length > 0 && <View style={styles.notice} accessibilityLiveRegion="polite">{summary.notices.map(notice => <Text style={styles.muted} key={notice}>{notice}</Text>)}</View>}
    {loading && <Text style={styles.muted}>Actualisation des positions…</Text>}
    <View style={styles.metrics}>
      <Metric primary label="Valeur analysée" value={fmt(summary.totalValue)} note={summary.partial ? "Valeur connue · données partielles" : "Valeur des positions sélectionnées"} />
      <Metric label="Nombre de positions" value={String(summary.positions.length)} note={`${summary.valuedCount} valorisée${summary.valuedCount > 1 ? "s" : ""}`} />
      <Metric label="Première position" value={pct(first?.weight ?? null)} note={first?.name ?? "Aucune valeur disponible"} />
      <Metric label="Poids des 5 premières positions" value={pct(summary.topFiveWeight)} note={`${summary.topPositions.length} position${summary.topPositions.length > 1 ? "s" : ""} · part de la valeur analysée`} />
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dimensions}>{ALLOCATION_DIMENSIONS.map(item => <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected: dimension === item.key }} onPress={() => { setDimension(item.key); setSelectedId(null); }} style={[styles.dimension, dimension === item.key && styles.selected]}><Text style={styles.muted}>{item.title}</Text></Pressable>)}</ScrollView>
    <View style={styles.breakdowns}>{ALLOCATION_DIMENSIONS.filter(item => item.key === dimension).map(({ key, title, description }) => {
      const groups = summary.groups[key];
      return <View key={key} style={[styles.panel, { width: "100%" }]}>
        <View style={styles.headingRow}><Text style={styles.heading}>{title}</Text><Text style={styles.small}>{groups.length}</Text></View>
        <Text style={styles.muted}>{description}</Text>
        {groups.length === 0 ? <Text style={styles.chartEmpty}>{summary.totalValue === null ? "Valorisation indisponible" : "Aucune valeur positive à répartir"}</Text> : <View>
          {key === "category" && <Donut groups={groups} selectedId={details.group?.id ?? null} choose={choose} />}
          {groups.map(group => <Pressable key={group.id} accessibilityRole="button" accessibilityState={{ selected: details.group?.id === group.id }}
            accessibilityLabel={`${group.label}, ${fmt(group.value)}, ${pct(group.weight)} du portefeuille`}
            onPress={() => choose(group.id)} style={[styles.group, details.group?.id === group.id && styles.selected]}>
            <View style={styles.groupTitle}><View style={[styles.dot, { backgroundColor: group.color }]} /><Text style={styles.groupName}>{group.label}</Text></View>
            <View style={styles.figures}><Text style={styles.amount}>{fmt(group.value)}</Text><Text style={styles.amount}>{pct(group.weight)}</Text></View>
            {key !== "category" && <View style={styles.track}><View style={[styles.fill, { width: `${group.weight * 100}%`, backgroundColor: group.color }]} /></View>}
          </Pressable>)}
        </View>}
      </View>;
    })}</View>

    <View style={styles.panel}><Text style={styles.heading}>5 principales positions</Text><Text style={styles.muted}>Leur poids dans la valeur analysée, tous groupes confondus.</Text>
      {summary.topPositions.map((position, index) => <View key={position.stock.id} style={styles.position}>
        <Text style={styles.positionName}>{index + 1}. {position.name}</Text><View style={styles.detailLine}><Text style={styles.amount}>{fmt(position.value)}</Text><Text style={styles.amount}>{pct(position.weight)}</Text></View>
        <View style={styles.track}><View style={[styles.fill, { width: `${(position.weight ?? 0) * 100}%`, backgroundColor: allocationColor(ASSET_CATEGORY_LABELS[position.category]) }]} /></View>
      </View>)}
      {summary.topPositions.length === 0 && <Text style={styles.chartEmpty}>Aucune valeur positive disponible</Text>}
      <View style={styles.detailLine}><Text style={styles.muted}>Poids cumulé</Text><Text style={styles.heading}>{pct(summary.topFiveWeight)}</Text></View>
    </View>

    <View style={styles.panel}>
      <View style={styles.headingRow}><Text style={styles.heading}>Détail des positions</Text>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: !details.group }} disabled={!details.group}
          onPress={() => setSelectedId(null)} style={[styles.reset, !details.group && styles.disabled]}><Text style={styles.small}>Toutes les positions</Text></Pressable></View>
      <Text style={styles.muted} accessibilityLiveRegion="polite">{details.group?.label ?? "Toutes les positions"} · {details.positions.length}</Text>
      <Text style={styles.small}>Touchez un groupe dans les graphiques pour explorer ses positions.</Text>
      {details.positions.map(position => <View key={position.stock.id} style={styles.position}>
        <Text style={styles.positionName}>{position.name}</Text>
        <Text style={styles.small}>{ASSET_CATEGORY_LABELS[position.category]} · {position.stock.code}{position.currency ? ` · ${position.currency}` : ""}</Text>
        {position.value === null && <Text style={styles.small}>{position.currency ? "Conversion indisponible" : "Cours indisponible"}</Text>}
        {position.quoteStatus === "stale" && <Text style={styles.small}>Dernier cours connu{position.quoteFetchedAt ? ` · ${new Date(position.quoteFetchedAt).toLocaleString("fr-FR")}` : ""}</Text>}
        <View style={styles.detailLine}><Text style={styles.muted}>Valeur</Text><Text style={styles.amount}>{fmt(position.value)}</Text></View>
        <View style={styles.detailLine}><Text style={styles.muted}>Poids du portefeuille</Text><Text style={styles.amount}>{pct(position.weight)}</Text></View>
        <View style={styles.detailLine}><Text style={styles.muted}>Poids du groupe</Text><Text style={styles.amount}>{pct(position.groupWeight)}</Text></View>
      </View>)}
    </View>

    <Text style={styles.small}>Les poids sont calculés sur la valeur connue après conversion en {currency.displayCurrency}. Le poids du groupe utilise uniquement la valeur du groupe sélectionné.</Text>
  </ScrollView>;
}

const styles = StyleSheet.create({
  dimensions: { flexDirection: "row", gap: 16 }, dimension: { paddingVertical: 12, paddingHorizontal: 4, minHeight: 44, borderBottomWidth: 2, borderColor: "transparent" },
  screen: { flex: 1, backgroundColor: colors.bg }, content: { padding: 18, gap: 22, flexGrow: 1, paddingBottom: 36 },
  eyebrow: { color: colors.textSecondary, fontSize: 9, letterSpacing: 1.4, marginBottom: 8 },
  title: { color: colors.text, fontSize: 23, fontWeight: "700", marginBottom: 8 },
  heading: { color: colors.text, fontSize: 14, fontWeight: "600", flexShrink: 1 },
  muted: { color: colors.textSecondary, fontSize: 11, lineHeight: 18 }, small: { color: colors.textSecondary, fontSize: 10, lineHeight: 16 },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: 16, paddingBottom: 22, borderBottomWidth: 1, borderBottomColor: colors.borderStrong },
  metric: { flexBasis: "27%", flexGrow: 1, gap: 8 },
  metricPrimary: { flexBasis: "100%", paddingBottom: 14 }, primaryValue: { fontSize: 40, letterSpacing: -1.5 },
  metricValue: { color: colors.text, fontSize: 24, fontWeight: "600", fontVariant: ["tabular-nums"] },
  breakdowns: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 16 },
  panel: { padding: 18, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, backgroundColor: colors.surface, gap: 8 },
  headingRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" },
  donut: { alignItems: "center", paddingVertical: 10 },
  group: { padding: 10, marginTop: 8, borderRadius: 8, borderWidth: 1, borderColor: "transparent", gap: 7 },
  selected: { borderColor: colors.accent },
  groupTitle: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 7, height: 7, borderRadius: 4 }, groupName: { color: colors.text, fontSize: 12, flexShrink: 1 },
  figures: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  amount: { color: colors.text, fontSize: 12, fontVariant: ["tabular-nums"] },
  track: { height: 5, backgroundColor: colors.surfaceElevated, borderRadius: 4, overflow: "hidden", marginTop: 4 },
  fill: { height: "100%", borderRadius: 4 },
  reset: { padding: 8, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 6 }, disabled: { opacity: 0.4 },
  position: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 5 },
  positionName: { color: colors.text, fontSize: 13, fontWeight: "500" },
  detailLine: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 4 },
  chartEmpty: { color: colors.textSecondary, fontSize: 12, textAlign: "center", paddingVertical: 40 },
  notice: { borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, padding: 12, borderRadius: 8, gap: 6 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 },
});

export function AllocationDashboardView(props: Props) {
  const [view, setView] = useState<"overview" | "companies" | "contribution" | "insights">("overview");
  return <View style={{ flex: 1 }}><ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0, backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.borderStrong }} contentContainerStyle={{ gap: 24, paddingHorizontal: 18 }}>
    <AllocationTab label="Vue d’ensemble" active={view === "overview"} onSelect={() => setView("overview")} />
    <AllocationTab label="Entreprises" active={view === "companies"} onSelect={() => setView("companies")} />
    {props.planner && <AllocationTab label="Prochain versement" active={view === "contribution"} onSelect={() => setView("contribution")} />}
    {props.insights && <AllocationTab label="Outils ETF" active={view === "insights"} onSelect={() => setView("insights")} />}
  </ScrollView>
  {!props.premium && view !== "overview" ? <PremiumFeaturePaywall key={view} feature={view} onBack={() => setView("overview")} onUpgrade={props.onUpgrade} /> : view === "insights" && props.insights ? <PremiumAnalysis key={props.insights.scopeKey} {...props.insights} /> : view === "contribution" && props.planner ? <ContributionPlanner key={props.planner.scopeKey} {...props.planner} /> : view === "companies" ? <CompanyExposureView key={props.scopeKey} {...props} /> : <AllocationOverview key={props.scopeKey} {...props} />}</View>;
}
