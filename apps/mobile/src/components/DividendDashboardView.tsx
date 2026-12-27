import React, { useEffect, useState } from "react";
import { View, Text, ScrollView, Pressable, ActivityIndicator, StyleSheet, Linking, Alert } from "react-native";
import type { CurrencyState, DividendDashboard, DividendEventStatus } from "@folioma/shared-types";
import {
  summarizeDividendDashboard, DIVIDEND_MONTHS, DIVIDEND_STATUSES, DIVIDEND_STATUS_LABELS,
  dividendDateLabel, formatCurrency, dividendCompaniesForMonth,
  distributionEntryDetails, shareDistributionCoverageLabel, DISTRIBUTION_EXPLANATION,
  distributionDate, distributionCoverage, shareDistributionApplicabilityLabel,
} from "@folioma/core";
import { getDividendDashboard } from "../services/api";
import { colors, spacing, radius } from "../theme";

interface Props { portfolioId: string; currency: CurrencyState; refreshKey?: string }
export function DividendDashboardView(props: Props) {
  return <DashboardLoader key={`${props.portfolioId}:${props.refreshKey ?? ""}`} {...props} />;
}
function DashboardLoader({ portfolioId, currency }: Props) {
  const [data, setData] = useState<DividendDashboard | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setData(null); setError(false);
    getDividendDashboard(portfolioId).then(result => { if (!cancelled) setData(result); })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [portfolioId, attempt]);
  if (error) return <View style={styles.state} accessibilityRole="alert"><Text style={styles.muted}>Impossible de charger les distributions.</Text>
    <Pressable style={styles.button} accessibilityRole="button" onPress={() => setAttempt(value => value + 1)}><Text style={styles.text}>Réessayer</Text></Pressable></View>;
  if (!data) return <View style={styles.state}><ActivityIndicator color={colors.accent} /><Text style={styles.muted}>Chargement des distributions…</Text></View>;
  return <DashboardContent data={data} currency={currency} />;
}

const statusColors: Record<DividendEventStatus, string> = { historical: colors.up, announced: colors.textSecondary, forecast: colors.accent };
function DashboardContent({ data, currency }: { data: DividendDashboard; currency: CurrencyState }) {
  const [year, setYear] = useState(data.currentYear);
  const [month, setMonth] = useState<number | null>(null);
  const [showMonthly, setShowMonthly] = useState(false);
  const summaries = summarizeDividendDashboard(data, currency.displayCurrency, currency.rates ?? {}, currency.status === "fresh");
  const summary = summaries.find(item => item.year === year)!;
  const fmt = (value: number) => formatCurrency(value, currency.displayCurrency);
  const chooseYear = (value: number) => { setYear(value); setMonth(null); };
  const companies = dividendCompaniesForMonth(summary, month);
  const maxMonth = Math.max(1, ...summary.months.map(item => item.total));
  const maxYear = Math.max(1, ...summaries.map(item => item.total));
  const entries = summary.entries.filter(entry => month === null || Number(distributionDate(entry).slice(5, 7)) === month);
  const shareNotice = shareDistributionCoverageLabel(data, year);
  const applicabilityNote = shareDistributionApplicabilityLabel(data);
  const needsFx = summaries.some(item => item.entries.some(entry => entry.currency !== null && entry.currency !== currency.displayCurrency));
  const missingFx = summaries.some(item => item.entries.some(entry => entry.displayAmount === null));
  const latest = [...data.coverage, ...(distributionCoverage(data) ?? [])].map(item => item.updatedAt).filter((date): date is string => date !== null).sort()[0];
  const change = summary.changePercent;
  const stats = [
    { label: "Distributions annuelles estimées", value: summary.available ? fmt(summary.total) : "—", note: `Espèces : ${summary.cashAvailable ? fmt(summary.cashTotal) : "—"}\nActions et rompus : ${summary.shareAvailable ? fmt(summary.shareTotal) : "—"}\n${year} · brut${!summary.complete ? " · partiel" : ""}`, primary: true },
    { label: "Équivalent mensuel", value: summary.available ? fmt(summary.monthlyAverage) : "—", note: "Distributions annuelles ÷ 12 mois" },
    { label: "Évolution annuelle", value: change === null ? "—" : `${change >= 0 ? "+" : ""}${change.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`, note: change === null ? "Comparaison indisponible" : `Par rapport à ${year - 1}` },
    { label: "Positions distributrices", value: summary.available || summary.payerCount > 0 ? String(summary.payerCount) : "—", note: "Entreprises avec distributions connues" },
  ];
  return <ScrollView contentContainerStyle={styles.content}>
    <Text style={styles.eyebrow}>DISTRIBUTIONS DU PORTEFEUILLE</Text>
    <Text style={styles.title}>Dividendes et actions gratuites</Text>
    <Text style={styles.muted}>Estimation brute basée sur vos positions actuelles.</Text>
    <View style={styles.yearControl}>
      <Pressable style={[styles.button, year === data.years[0] && styles.disabled]} accessibilityRole="button" accessibilityLabel="Année précédente" disabled={year === data.years[0]} onPress={() => chooseYear(year - 1)}><Text style={styles.arrow}>‹</Text></Pressable>
      <View style={styles.yearTitle}><Text style={styles.year}>{year}</Text><Text style={styles.small}>{year > data.currentYear ? "Prévision" : year === data.currentYear ? "Année en cours" : "Historique"}</Text></View>
      <Pressable style={[styles.button, year === data.years.at(-1) && styles.disabled]} accessibilityRole="button" accessibilityLabel="Année suivante" disabled={year === data.years.at(-1)} onPress={() => chooseYear(year + 1)}><Text style={styles.arrow}>›</Text></Pressable>
    </View>
    {data.coverage.length === 0 && <Text style={styles.fxNote}>Aucune position en actions dans ce portefeuille.</Text>}
    {!summary.complete && <View style={styles.notice}><Text style={styles.text}>{summary.available ? "Estimation partielle" : "Données indisponibles"}</Text><Text style={styles.small}>Certaines données ou prévisions manquent. Les totaux incluent uniquement les montants connus.</Text>
      <Text style={styles.small}>{data.coverage.filter(item => item.status !== "complete" || (year >= data.currentYear && (!item.forecastSupported || item.announcementsAvailable === false))).map(item => item.name).join(", ")}</Text></View>}
    {shareNotice && <Text style={styles.fxNote}>{shareNotice}</Text>}
    {applicabilityNote && <Text style={styles.fxNote}>{applicabilityNote}</Text>}
    {needsFx && currency.status !== "fresh" && <Text style={styles.fxNote}>Conversion indicative : taux de change {currency.status === "loading" ? "en cours de chargement" : currency.status === "stale" ? "anciens" : "indisponibles"}.</Text>}
    {missingFx && <Text style={styles.fxNote}>Certaines valorisations ou conversions sont indisponibles. Les événements restent visibles et leurs montants sont exclus des totaux.</Text>}
    <View style={styles.stats}>{stats.map(stat => <View style={[styles.stat, stat.primary && styles.statPrimary]} key={stat.label}>
      <Text style={styles.small}>{stat.label}</Text><Text adjustsFontSizeToFit numberOfLines={1} style={[styles.statValue, stat.primary && { color: colors.up }]}>{stat.value}</Text><Text style={styles.statNote}>{stat.note}</Text>
    </View>)}</View>

    <View style={styles.panel}><Text style={styles.heading}>Votre année en un regard</Text><Text style={styles.small}>Par mois de détachement ou d’attribution · {year}</Text>
      <View style={styles.legend}>{DIVIDEND_STATUSES.map(status => <View key={status} style={styles.legendItem}><View style={[styles.swatch, { backgroundColor: statusColors[status] }, status === "forecast" && styles.forecast]} /><Text style={styles.tiny}>{DIVIDEND_STATUS_LABELS[status]}</Text></View>)}</View>
      <View style={styles.chart}>{summary.months.map(item => <Pressable key={item.month} style={[styles.month, month === item.month && styles.selectedMonth]} accessibilityRole="button" accessibilityState={{ selected: month === item.month }}
        accessibilityLabel={`${DIVIDEND_MONTHS[item.month - 1]} ${year} : ${summary.available ? fmt(item.total) : "données indisponibles"} · Espèces : ${fmt(item.cashTotal)} · Actions et rompus : ${fmt(item.shareTotal)}${!summary.complete ? ", données partielles" : ""}`} onPress={() => setMonth(month === item.month ? null : item.month)}>
        <View style={styles.barArea}><View style={[styles.stack, { height: `${item.total / maxMonth * 100}%` }]}>
          {DIVIDEND_STATUSES.map(status => item.amounts[status] > 0 && <View key={status} style={[{ height: `${item.amounts[status] / item.total * 100}%`, backgroundColor: statusColors[status] }, status === "forecast" && styles.forecast]} />)}
        </View></View><Text style={styles.monthName} numberOfLines={1} adjustsFontSizeToFit>{DIVIDEND_MONTHS[item.month - 1].slice(0, item.month === 6 || item.month === 7 ? 4 : 3)}</Text>
      </Pressable>)}</View>
      <Text style={[styles.small, { marginTop: 12 }]}>{month === null ? "Touchez un mois pour voir le détail." : `${DIVIDEND_MONTHS[month - 1]} : ${fmt(summary.months[month - 1].total)} · Espèces : ${fmt(summary.months[month - 1].cashTotal)} · Actions et rompus : ${fmt(summary.months[month - 1].shareTotal)}`}</Text>
      {summary.entries.length === 0 && <Text style={styles.small}>Aucune distribution connue pour cette année.</Text>}
    </View>

    <View style={styles.panel}><Text style={styles.heading}>D’une année à l’autre</Text><Text style={styles.small}>Mêmes positions, distributions comparées</Text>
      {summaries.map(item => <Pressable key={item.year} style={[styles.yearRow, year === item.year && styles.activeYear]} accessibilityRole="button" accessibilityState={{ selected: item.year === year }} onPress={() => chooseYear(item.year)}>
        <View style={styles.yearLabel}><Text style={styles.text}>{item.year}</Text><Text style={styles.tiny}>{item.year > data.currentYear ? "Prévision" : item.year === data.currentYear ? "En cours" : "Historique"}</Text></View>
        <View style={styles.track}><View style={[styles.yearBar, { width: `${item.total / maxYear * 100}%`, backgroundColor: item.year >= data.currentYear ? colors.accent : colors.up }, item.year >= data.currentYear && styles.forecast]} /></View>
        <View style={styles.yearAmount}><Text style={styles.text}>{item.available ? fmt(item.total) : "—"}</Text>{!item.complete && <Text style={styles.tiny}>Partiel</Text>}</View>
      </Pressable>)}
    </View>

    <View style={styles.panel}><View style={styles.detailsHeading}><View style={{ flex: 1 }}><Text style={styles.heading}>Vos distributions par entreprise</Text><Text style={styles.small}>Contribution par entreprise · {month === null ? year : `${DIVIDEND_MONTHS[month - 1]} ${year}`}</Text></View><Pressable style={styles.button} accessibilityRole="button" accessibilityState={{ expanded: showMonthly }} onPress={() => setShowMonthly(!showMonthly)}><Text style={styles.small}>Par mois</Text></Pressable></View>
      {companies.length === 0 && <Text style={styles.empty}>Aucune distribution connue pour {month === null ? "cette année" : "ce mois"}.</Text>}
      {companies.map(company => <View key={company.code} style={styles.company}>
        <View style={styles.companyLine}><Text numberOfLines={1} style={[styles.text, { flex: 1 }]}>{company.name}</Text><Text style={styles.text}>{fmt(company.total)}</Text><Text style={styles.small}>{company.contribution.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %</Text></View>
        <View style={styles.companyTrack}><View style={[styles.companyBar, { width: `${company.contribution}%` }]} /></View>
      </View>)}
    </View>

    {showMonthly && <View style={styles.panel}>
      <Text style={styles.heading}>Distributions par entreprise et par mois</Text><Text style={styles.small}>{year} · montants bruts estimés{!summary.complete ? " · données partielles" : ""}</Text>
      <Text style={styles.small}>Faites défiler les mois horizontalement.</Text>
      <View style={styles.matrix}>
        <View style={styles.matrixNames}><Text style={styles.matrixName}>Entreprise</Text>{summary.companies.map(company => <Text key={company.code} numberOfLines={2} style={styles.matrixName}>{company.name}</Text>)}<Text style={styles.matrixName}>Total</Text></View>
        <ScrollView horizontal showsHorizontalScrollIndicator>
          <View><View style={styles.matrixRow}>{DIVIDEND_MONTHS.map(label => <Text key={label} style={styles.matrixCell}>{label.slice(0, 4)}</Text>)}<Text style={styles.matrixCell}>Année</Text></View>
            {summary.companies.map(company => <View key={company.code} style={styles.matrixRow}>{company.monthlyAmounts.map((value, index) => <Text key={index} style={styles.matrixCell} accessibilityLabel={`${company.name}, ${DIVIDEND_MONTHS[index]} : ${fmt(value)}`}>{fmt(value)}</Text>)}<Text style={[styles.matrixCell, { color: colors.up }]}>{fmt(company.total)}</Text></View>)}
            <View style={styles.matrixRow}>{summary.months.map(item => <Text key={item.month} style={styles.matrixCell}>{summary.available ? fmt(item.total) : "—"}</Text>)}<Text style={[styles.matrixCell, { color: colors.up }]}>{summary.available ? fmt(summary.total) : "—"}</Text></View>
          </View>
        </ScrollView>
      </View>
    </View>}

    <View style={styles.panel}><View style={styles.detailsHeading}><View style={{ flex: 1 }}><Text style={styles.heading}>Détail des distributions</Text><Text style={styles.small}>{month === null ? year : `${DIVIDEND_MONTHS[month - 1]} ${year}`} · {entries.length} événement{entries.length > 1 ? "s" : ""}</Text></View>
      <Pressable style={[styles.button, month === null && styles.activeYear]} accessibilityRole="button" accessibilityState={{ selected: month === null }} onPress={() => setMonth(null)}><Text style={styles.small}>Toute l’année</Text></Pressable></View>
      {entries.length === 0 && <Text style={styles.empty}>Aucune distribution connue pour {month === null ? "cette année" : "ce mois"}.</Text>}
      {entries.map(entry => {
        const details = distributionEntryDetails(entry, currency.displayCurrency);
        return <View key={entry.id} style={styles.entry}>
          <View style={styles.entryTop}><Text style={[styles.entryName, { flex: 1 }]}>{entry.name}</Text><Text style={styles.entryAmount}>{entry.displayAmount === null ? "—" : fmt(entry.displayAmount)}</Text></View>
          <Text style={styles.small}>{details.type}</Text>
          {!!details.recipient && <Text style={styles.small}>{details.recipient}</Text>}
          <Text style={styles.small}>{details.dateLabel} : {entry.status === "forecast" ? "≈ " : ""}{dividendDateLabel(distributionDate(entry))}</Text>
          {entry.payDate && details.dateLabel !== "Attribution" && <Text style={styles.small}>{details.payment} : {dividendDateLabel(entry.payDate)}</Text>}
          <View style={styles.entryBottom}><Text style={[styles.small, { flex: 1 }]}>{details.basis} · {details.quantity}</Text>
            <View style={[styles.badge, { borderColor: statusColors[entry.status] }, entry.status === "forecast" && { borderStyle: "dashed" }]}><Text style={[styles.tiny, { color: statusColors[entry.status] }]}>{DIVIDEND_STATUS_LABELS[entry.status]}</Text></View></View>
          {entry.kind !== "cash" && <Text style={styles.tiny}>Sur {entry.shares.toLocaleString("fr-FR", { maximumFractionDigits: 6 })} titres actuels</Text>}
          {!!details.note && <Text style={styles.tiny}>{details.note}</Text>}
          {entry.kind !== "cash" && entry.sources[0] && <Pressable accessibilityRole="link" onPress={() => Linking.openURL(entry.sources[0]).catch(() => Alert.alert("Lien indisponible", "Impossible d’ouvrir la source."))}>
            <Text style={[styles.small, { textDecorationLine: "underline" }]}>{entry.status === "forecast" ? "Historique utilisé" : "Source de l’attribution"}</Text>
          </Pressable>}
        </View>;
      })}
    </View>
    <Text style={styles.footnote}>{DISTRIBUTION_EXPLANATION}{needsFx ? " Conversion aux taux de change actuels." : ""}</Text>
    {latest && <Text style={styles.footnote}>Données au {dividendDateLabel(latest.slice(0, 10))}.</Text>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: 40 },
  state: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
  text: { color: colors.text, fontSize: 12 }, muted: { color: colors.textSecondary, fontSize: 12, lineHeight: 18 },
  small: { color: colors.textSecondary, fontSize: 10, lineHeight: 16 }, tiny: { color: colors.textSecondary, fontSize: 9 },
  eyebrow: { color: colors.textSecondary, fontSize: 9, letterSpacing: 1.8, marginBottom: 8 },
  title: { color: colors.text, fontSize: 27, fontWeight: "700", letterSpacing: -0.6, marginBottom: 8 },
  yearControl: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginVertical: 20 },
  yearTitle: { alignItems: "center" }, year: { color: colors.text, fontSize: 20, fontWeight: "700" },
  button: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 7, paddingHorizontal: 12, paddingVertical: 8, minHeight: 40, justifyContent: "center" },
  arrow: { color: colors.text, fontSize: 22 }, disabled: { opacity: 0.3 },
  notice: { borderWidth: 1, borderColor: colors.accentGlow, borderRadius: radius.md, padding: 12, marginBottom: 12, gap: 4 },
  fxNote: { color: colors.textSecondary, fontSize: 10, marginBottom: 12 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 16 },
  stat: { flexBasis: "47%", flexGrow: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: 14, gap: 8 },
  statPrimary: { borderColor: colors.up, backgroundColor: colors.upBg },
  statValue: { color: colors.text, fontSize: 25, fontWeight: "700", fontVariant: ["tabular-nums"] },
  statNote: { color: colors.textSecondary, fontSize: 9, lineHeight: 14 },
  panel: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface, padding: 14, marginBottom: 16 },
  heading: { color: colors.text, fontSize: 14, fontWeight: "600", marginBottom: 4 },
  legend: { flexDirection: "row", gap: 12, marginTop: 14, marginBottom: 18 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  swatch: { width: 8, height: 8, borderRadius: 2 },
  forecast: { opacity: 0.6, borderWidth: 1, borderColor: colors.accent, borderStyle: "dashed" },
  chart: { flexDirection: "row", gap: 2 },
  month: { flex: 1, paddingTop: 6, paddingBottom: 6, borderRadius: 4, borderWidth: 1, borderColor: "transparent" },
  selectedMonth: { borderColor: colors.accent, backgroundColor: colors.accentGlow },
  barArea: { height: 130, justifyContent: "flex-end", alignItems: "center", borderBottomWidth: 1, borderColor: colors.borderStrong },
  stack: { width: "72%", minHeight: 2, flexDirection: "column-reverse", overflow: "hidden", borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: colors.border },
  monthName: { color: colors.textSecondary, fontSize: 8, textAlign: "center", marginTop: 9 },
  yearRow: { flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: 10, paddingHorizontal: 6, borderRadius: 6, marginTop: 5 },
  activeYear: { backgroundColor: colors.accentGlow }, yearLabel: { width: 48, gap: 3 },
  track: { flex: 1, height: 13, backgroundColor: colors.border, borderRadius: 3 },
  yearBar: { height: "100%", borderRadius: 3 }, yearAmount: { minWidth: 72, alignItems: "flex-end", gap: 3 },
  company: { marginTop: 20 }, companyLine: { flexDirection: "row", alignItems: "center", gap: 10 },
  companyTrack: { height: 4, backgroundColor: colors.border, borderRadius: 2, marginTop: 9 },
  companyBar: { height: 4, backgroundColor: colors.up, borderRadius: 2, opacity: 0.65 },
  detailsHeading: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  entry: { borderTopWidth: 1, borderTopColor: colors.border, paddingVertical: 12, gap: 5 },
  entryTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  entryName: { color: colors.text, fontSize: 12, fontWeight: "600" },
  entryAmount: { color: colors.up, fontSize: 13, fontWeight: "600", fontVariant: ["tabular-nums"] },
  entryBottom: { flexDirection: "row", gap: 8, alignItems: "center" },
  badge: { borderWidth: 1, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 3 },
  matrix: { flexDirection: "row", marginTop: 10 },
  matrixNames: { width: 112 },
  matrixName: { color: colors.text, fontSize: 10, height: 44, paddingTop: 14, paddingRight: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  matrixRow: { flexDirection: "row" },
  matrixCell: { color: colors.textSecondary, fontSize: 10, width: 80, height: 44, textAlign: "right", paddingTop: 14, paddingRight: 8, borderBottomWidth: 1, borderBottomColor: colors.border, fontVariant: ["tabular-nums"] },
  empty: { color: colors.textSecondary, fontSize: 12, textAlign: "center", paddingVertical: 24 },
  footnote: { color: colors.textSecondary, fontSize: 10, lineHeight: 17, marginBottom: 4 },
});
