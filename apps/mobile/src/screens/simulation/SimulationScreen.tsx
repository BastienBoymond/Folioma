import React, { useState } from "react";
import { View, Text, StyleSheet, ScrollView, TextInput, Pressable, Modal, KeyboardAvoidingView, Platform, ActivityIndicator } from "react-native";
import Svg, { Path, Line, Text as SvgText, Circle } from "react-native-svg";
import { formatEuro, SIMULATION_MONTHS, simulationDateLabel, simulationHorizon, simulationMonth, simulationTargetLabel } from "@folioma/core";
import type { SimulationDraft, CompoundInterestResult } from "@folioma/shared-types";
import { useAppStore } from "../../store/useAppStore";
import { useCurrency } from "../../hooks/useCurrency";
import { useSimulation } from "../../hooks/useSimulation";

type Simulation = ReturnType<typeof useSimulation>;
const palette = { bg: "#1a1a2e", surface: "#16213e", border: "#0f3460", text: "#e0e0e0", muted: "#a6b0c9", accent: "#e94560", stocks: "#4a9eff", crypto: "#f59e0b", up: "#2ecc71", down: "#e74c3c" };
const compactEuro = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", notation: "compact", maximumFractionDigits: 0 });

function Action({ title, onPress, disabled = false, secondary = false }: { title: string; onPress: () => void; disabled?: boolean; secondary?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[styles.button, secondary && styles.secondary, disabled && styles.disabled]}><Text style={styles.buttonText}>{title}</Text></Pressable>;
}

function Field({ field, label, suffix, sim, inline = false }: { field: keyof SimulationDraft; label: string; suffix: string; sim: Simulation; inline?: boolean }) {
  return <View style={[styles.field, inline && styles.flex]}><Text style={styles.label}>{label}</Text><View style={[styles.inputWrap, !!sim.errors[field] && styles.invalid]}>
    <TextInput accessibilityLabel={`${label} (${suffix})`} keyboardType={suffix === "%" ? "numbers-and-punctuation" : "decimal-pad"} value={sim.draft[field]} onChangeText={value => sim.change(field, value)} style={styles.input} placeholder={field.startsWith("targetAmount") ? "Facultatif" : undefined} placeholderTextColor={palette.muted} />
    <Text style={styles.suffix}>{suffix}</Text></View>{sim.errors[field] && <Text style={styles.error}>{sim.errors[field]}</Text>}</View>;
}

function ProjectionChart({ result, details }: { result: CompoundInterestResult; details: boolean }) {
  const [width, setWidth] = useState(300);
  const [selected, setSelected] = useState<number | null>(null);
  const points = result.monthlyProjections;
  const left = 52, right = 18, top = 16, bottom = 30, height = 230;
  const innerW = Math.max(1, width - left - right), innerH = height - top - bottom;
  const max = Math.max(1, ...points.map(point => Math.max(point.totalValue, point.totalContributed))) * 1.08;
  const x = (month: number) => left + month / result.months * innerW;
  const y = (value: number) => top + innerH - value / max * innerH;
  const path = (field: "totalValue" | "totalContributed" | "stocksValue" | "cryptoValue") => points.map((point, index) => `${index ? "L" : "M"}${x(point.elapsedMonths)},${y(point[field])}`).join(" ");
  const focus = selected === null ? null : points[Math.min(selected, points.length - 1)]!;
  const ticks = [...new Set([0, Math.round(result.months / 2), result.months])];
  return <View onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    <Pressable onPress={event => setSelected(Math.max(0, Math.min(result.months, Math.round((event.nativeEvent.locationX - left) / innerW * result.months))))}
      accessibilityRole="image" accessibilityLabel={`Capital estimé de ${formatEuro(result.initialCapital)} à ${formatEuro(result.finalAmount)} sur ${result.months} mois. Gains estimés : ${formatEuro(result.totalGains)}.`}>
      <Svg width={width} height={height}>
        {[0, .25, .5, .75, 1].map(ratio => <React.Fragment key={ratio}><Line x1={left} x2={width - right} y1={y(max * ratio)} y2={y(max * ratio)} stroke="rgba(136,146,176,.15)" /><SvgText x={left - 6} y={y(max * ratio) + 4} textAnchor="end" fill={palette.muted} fontSize={10}>{compactEuro.format(max * ratio)}</SvgText></React.Fragment>)}
        <Path d={`${path("totalValue")} L${x(result.months)},${y(0)} L${x(0)},${y(0)} Z`} fill="rgba(233,69,96,.07)" />
        <Path d={path("totalContributed")} fill="none" stroke={palette.muted} strokeWidth={1.5} strokeDasharray="6 5" />
        <Path d={path("totalValue")} fill="none" stroke={palette.accent} strokeWidth={2.5} />
        {details && <><Path d={path("stocksValue")} fill="none" stroke={palette.stocks} strokeWidth={1.5} /><Path d={path("cryptoValue")} fill="none" stroke={palette.crypto} strokeWidth={1.5} /></>}
        {ticks.map((month, index) => <SvgText key={month} x={x(month)} y={height - 6} textAnchor={index === 0 ? "start" : index === ticks.length - 1 ? "end" : "middle"} fontSize={10} fill={palette.muted}>{simulationDateLabel(points[month]!.date)}</SvgText>)}
        {focus && <><Line x1={x(focus.elapsedMonths)} x2={x(focus.elapsedMonths)} y1={top} y2={y(0)} stroke={palette.muted} strokeDasharray="3 3" /><Circle cx={x(focus.elapsedMonths)} cy={y(focus.totalValue)} r={4} fill={palette.accent} /></>}
      </Svg>
    </Pressable>
    {focus ? <View style={styles.chartDetail}><Text style={styles.label}>{simulationDateLabel(focus.date)}</Text><Text style={styles.body}>Capital estimé : {formatEuro(focus.totalValue)}</Text><Text style={styles.muted}>Capital actuel + versements : {formatEuro(focus.totalContributed)}</Text><Text style={styles.muted}>Gains estimés : {formatEuro(focus.totalGains)}</Text>{details && <Text style={styles.muted}>Bourse : {formatEuro(focus.stocksValue)} · Crypto : {formatEuro(focus.cryptoValue)}</Text>}</View> : <Text style={styles.note}>Touchez la courbe pour explorer les montants.</Text>}
  </View>;
}

export function SimulationScreen() {
  const portfolioId = useAppStore(state => state.portfolioMeta?.activeId);
  return portfolioId ? <SimulationBody key={portfolioId} portfolioId={portfolioId} /> : <View style={styles.center}><Text style={styles.muted}>Sélectionnez un portefeuille pour créer votre simulation.</Text></View>;
}

function SimulationBody({ portfolioId }: { portfolioId: string }) {
  const holdings = useAppStore(state => state.portfolio);
  const enriched = useAppStore(state => state.enrichedStocks);
  const loading = useAppStore(state => state.isLoading);
  const currency = useCurrency();
  const sim = useSimulation(portfolioId, holdings, enriched, currency, loading);
  const [tab, setTab] = useState<"projection" | "versements">("projection");
  const [details, setDetails] = useState(false);
  const [optional, setOptional] = useState(false);
  const [datePicker, setDatePicker] = useState<"month" | "year" | null>(null);
  const result = sim.result;
  const monthly = sim.goal ? sim.goal.monthlyContributionStocks + sim.goal.monthlyContributionCrypto : null;
  const selectedYear = Number(sim.draft.targetDate.slice(0, 4));
  const years = [...new Set([...Array.from({ length: 31 }, (_, index) => new Date().getFullYear() + index), selectedYear].filter(Number.isFinite))].sort((a, b) => a - b);
  const unavailable = sim.projectionError || sim.capital.notice || "Corrigez les champs indiqués pour afficher la projection.";
  const saveStatus = sim.saving ? "Enregistrement en cours…" : sim.dirty ? "Modifications non enregistrées" : sim.saved ? "Simulation enregistrée" : "Paramètres enregistrés";

  return <View style={styles.container}><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <View><Text style={styles.eyebrow}>VOTRE AVENIR FINANCIER</Text><Text style={styles.title} accessibilityRole="header">Simulation de capital</Text><Text style={styles.muted}>Explorez l’évolution de votre portefeuille selon vos hypothèses.</Text><Text style={styles.currency}>Simulation en EUR</Text></View>
    <View style={styles.tabs}>{(["projection", "versements"] as const).map(value => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: tab === value }} onPress={() => setTab(value)} style={[styles.tab, tab === value && styles.tabActive]}><Text style={[styles.muted, tab === value && styles.tabText]}>{value === "projection" ? "Projection" : "Versements"}</Text></Pressable>)}</View>
    {sim.loading ? <View style={styles.center}><ActivityIndicator color={palette.accent} accessibilityLabel="Chargement de la simulation" /></View> : sim.loadError ? <View style={styles.panel}><Text style={styles.error}>{sim.loadError}</Text><Action title="Réessayer" onPress={sim.retry} secondary /></View> : tab === "projection" ? <>
      <View style={styles.hero}>
        <Text style={styles.label}>Capital estimé en {simulationDateLabel(sim.draft.targetDate)}</Text><Text style={styles.amount} adjustsFontSizeToFit numberOfLines={1}>{result ? formatEuro(result.finalAmount) : "—"}</Text>
        <Text style={styles.muted}>{result && monthly !== null ? `Avec ${formatEuro(monthly)} par mois pendant ${result.months} mois.` : unavailable}</Text>
        {result && <View style={styles.equation}>{[{ label: "Capital actuel", value: result.initialCapital }, { label: "Versements à venir", value: result.futureContributions }, { label: "Gains estimés", value: result.totalGains, color: result.totalGains < 0 ? palette.down : palette.up }].map(item => <View style={styles.figureRow} key={item.label}><Text style={styles.muted}>{item.label}</Text><Text style={[styles.figure, item.color ? { color: item.color } : undefined]}>{formatEuro(item.value)}</Text></View>)}</View>}
      </View>
      <View style={styles.panel}><Text style={styles.heading} accessibilityRole="header">Évolution du capital</Text><Text style={styles.muted}>Le temps et vos versements, mois après mois.</Text>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: details }} onPress={() => setDetails(value => !value)} style={styles.detailToggle}><Text style={styles.body}>{details ? "☑" : "☐"} Détail Bourse / Crypto</Text></Pressable>
        <View style={styles.legend}><Text style={[styles.legendText, { color: palette.accent }]}>━ Capital estimé</Text><Text style={styles.legendText}>┄ Capital actuel + versements</Text>{details && <><Text style={[styles.legendText, { color: palette.stocks }]}>━ Bourse</Text><Text style={[styles.legendText, { color: palette.crypto }]}>━ Crypto</Text></>}</View>
        {result ? <ProjectionChart result={result} details={details} /> : <View style={styles.chartEmpty}><Text style={styles.muted}>{unavailable}</Text></View>}
        <Text style={styles.note}>L’écart entre les courbes correspond aux gains ou pertes estimés.</Text>
      </View>
      {result && <View style={styles.row}>{[{ name: "Bourse", color: palette.stocks, value: result.finalStocks, current: sim.capital.stocks, target: sim.goal?.targetAmountStocks }, { name: "Crypto", color: palette.crypto, value: result.finalCrypto, current: sim.capital.crypto, target: sim.goal?.targetAmountCrypto }].map(item => <View key={item.name} style={[styles.panel, styles.flex]}><Text style={[styles.category, { color: item.color }]}>{item.name}</Text><Text style={styles.note}>à l’horizon choisi</Text><Text style={styles.categoryAmount} adjustsFontSizeToFit numberOfLines={1}>{formatEuro(item.value)}</Text><Text style={styles.note}>Aujourd’hui : {formatEuro(item.current)}</Text>{item.target !== undefined && <View style={styles.target}><Text style={styles.note}>Objectif : {formatEuro(item.target)}</Text><Text style={styles.note}>{simulationTargetLabel(item.value, item.target)}</Text></View>}</View>)}</View>}
      {result && sim.capital.notice && <Text style={styles.notice}>{sim.capital.notice}</Text>}
      <Text style={styles.note}>Estimation fondée sur vos hypothèses, hors frais, fiscalité et inflation. Les taux annuels sont divisés par 12 ; les versements sont ajoutés en fin de mois. Les rendements futurs ne sont pas garantis.</Text>
      <View style={styles.panel}>
        <Text style={styles.heading} accessibilityRole="header">Vos hypothèses</Text><Text style={styles.muted}>La projection s’actualise à chaque modification.</Text>
        <Text style={styles.sectionLabel}>01   Horizon</Text><View style={styles.row}>{[5, 10, 20].map(year => <Pressable key={year} accessibilityRole="button" accessibilityState={{ selected: sim.draft.targetDate === simulationHorizon(year) }} onPress={() => sim.change("targetDate", simulationHorizon(year))} style={[styles.preset, sim.draft.targetDate === simulationHorizon(year) && styles.presetActive]}><Text style={styles.body}>{year} ans</Text></Pressable>)}</View>
        <View style={[styles.row, styles.spaced]}><View style={styles.flex}><Text style={styles.label}>Mois</Text><Action secondary title={SIMULATION_MONTHS[Number(sim.draft.targetDate.slice(5, 7)) - 1] ?? "Choisir"} onPress={() => setDatePicker("month")} /></View><View style={styles.flex}><Text style={styles.label}>Année</Text><Action secondary title={String(selectedYear)} onPress={() => setDatePicker("year")} /></View></View>
        {sim.errors.targetDate && <Text style={styles.error}>{sim.errors.targetDate}</Text>}
        <Text style={styles.sectionLabel}>02   Versements mensuels</Text><View style={styles.row}><Field inline field="monthlyContributionStocks" label="Bourse" suffix="€" sim={sim} /><Field inline field="monthlyContributionCrypto" label="Crypto" suffix="€" sim={sim} /></View><Text style={styles.note}>Montants ajoutés chaque mois au capital actuel.</Text>
        <Text style={styles.sectionLabel}>03   Rendements annuels supposés</Text><View style={styles.row}><Field inline field="annualRateOverrideStocks" label="Bourse" suffix="%" sim={sim} /><Field inline field="annualRateOverrideCrypto" label="Crypto" suffix="%" sim={sim} /></View><Text style={styles.note}>Hypothèses modifiables, indépendantes de votre performance passée.</Text>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: optional }} onPress={() => setOptional(value => !value)} style={styles.optional}><Text style={styles.body}>{optional ? "−" : "+"} Objectifs facultatifs</Text></Pressable>
        {optional && <View style={styles.gap}><Text style={styles.note}>Comparez le capital estimé à vos objectifs.</Text><Field field="targetAmountStocks" label="Objectif Bourse" suffix="€" sim={sim} /><Field field="targetAmountCrypto" label="Objectif Crypto" suffix="€" sim={sim} /></View>}
        <View style={styles.save}><Action title={sim.saving ? "Enregistrement…" : "Enregistrer la simulation"} onPress={() => void sim.save()} disabled={!sim.canSave} /><Text style={styles.saveStatus} accessibilityLiveRegion="polite">{saveStatus}</Text>{sim.saveError && <Text style={styles.error} accessibilityRole="alert">{sim.saveError}</Text>}</View>
      </View>
    </> : <View style={styles.panel}>
      <Text style={styles.heading} accessibilityRole="header">Suivi des versements</Text><Text style={styles.muted}>Vos montants réellement investis, mois par mois.</Text><Text style={styles.currency}>{sim.monthlyTarget > 0 ? `Objectif enregistré : ${formatEuro(sim.monthlyTarget)} / mois` : "Aucun objectif mensuel enregistré"}</Text>
      {sim.contributionError && <View><Text style={styles.error}>{sim.contributionError}</Text><Action title="Réessayer" onPress={sim.retryContributions} secondary /></View>}
      {sim.contributionsLoading ? <ActivityIndicator color={palette.accent} /> : sim.months.map((month, index) => {
        const record = sim.byMonth.get(month), total = (record?.amountStocks ?? 0) + (record?.amountCrypto ?? 0);
        const met = !!record && sim.monthlyTarget > 0 && total >= sim.monthlyTarget;
        const status = !record ? "Non saisi" : sim.monthlyTarget === 0 ? "Enregistré" : met ? "Objectif atteint" : "Objectif non atteint";
        return <View key={month}>{(index === 0 || month.slice(0, 4) !== sim.months[index - 1]!.slice(0, 4)) && <Text style={styles.sectionLabel}>{month.slice(0, 4)}</Text>}
          <View style={styles.contribution}><View style={styles.figureRow}><Text style={styles.body}>{simulationDateLabel(month)}</Text>{month === simulationMonth() && <Text style={styles.currentMonth}>Ce mois</Text>}</View>
            {record && <Text style={styles.note}>Bourse {formatEuro(record.amountStocks)} · Crypto {formatEuro(record.amountCrypto)}</Text>}<Text style={[styles.note, met && { color: palette.up }]}>{status}</Text>
            <View style={[styles.row, styles.spaced]}><View style={styles.flex}><Action title="Modifier" secondary onPress={() => sim.editContribution(month)} disabled={sim.contributionBusy} /></View><View style={styles.flex}><Action title={record ? "Supprimer" : "Ignorer ce mois"} secondary onPress={() => void sim.deleteContribution(month)} disabled={sim.contributionBusy} /></View></View>
          </View></View>;
      })}
    </View>}
  </ScrollView>
  <Modal visible={datePicker !== null} transparent animationType="fade" onRequestClose={() => setDatePicker(null)}><Pressable style={styles.backdrop} onPress={() => setDatePicker(null)}><Pressable style={styles.modal} onPress={event => event.stopPropagation()}><Text style={styles.heading}>{datePicker === "month" ? "Choisir le mois" : "Choisir l’année"}</Text><ScrollView style={styles.dateList}>{(datePicker === "month" ? SIMULATION_MONTHS.map((label, index) => ({ label, value: String(index + 1).padStart(2, "0") })) : years.map(year => ({ label: String(year), value: String(year) }))).map(option => <Pressable key={option.value} accessibilityRole="radio" accessibilityState={{ selected: datePicker === "month" ? sim.draft.targetDate.slice(5, 7) === option.value : String(selectedYear) === option.value }} style={styles.dateOption} onPress={() => { sim.change("targetDate", datePicker === "month" ? `${sim.draft.targetDate.slice(0, 4)}-${option.value}` : `${option.value}-${sim.draft.targetDate.slice(5, 7)}`); setDatePicker(null); }}><Text style={styles.body}>{option.label}</Text></Pressable>)}</ScrollView><Action secondary title="Fermer" onPress={() => setDatePicker(null)} /></Pressable></Pressable></Modal>
  <Modal visible={sim.editingMonth !== null} transparent animationType="fade" onRequestClose={sim.closeEditor}><KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.backdrop}><View style={styles.modal}><ScrollView keyboardShouldPersistTaps="handled"><Text style={styles.heading}>Versement de {simulationDateLabel(sim.editingMonth ?? "")}</Text><Text style={styles.muted}>Montants réellement investis, en euros.</Text><Text style={styles.sectionLabel}>Bourse (€)</Text><TextInput accessibilityLabel="Versement Bourse en euros" keyboardType="decimal-pad" value={sim.editStocks} onChangeText={sim.setEditStocks} style={styles.modalInput} /><Text style={styles.sectionLabel}>Crypto (€)</Text><TextInput accessibilityLabel="Versement Crypto en euros" keyboardType="decimal-pad" value={sim.editCrypto} onChangeText={sim.setEditCrypto} style={styles.modalInput} />{sim.editError && <Text style={styles.error}>{sim.editError}</Text>}<View style={[styles.gap, styles.save]}><Action title={sim.contributionBusy ? "Enregistrement…" : "Enregistrer"} onPress={() => void sim.saveContribution()} disabled={sim.contributionBusy} /><Action title="Annuler" onPress={sim.closeEditor} secondary disabled={sim.contributionBusy} /></View></ScrollView></View></KeyboardAvoidingView></Modal>
  </View>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.bg },
  content: { padding: 16, gap: 18, paddingBottom: 32 },
  center: { flex: 1, minHeight: 200, padding: 24, alignItems: "center", justifyContent: "center", backgroundColor: palette.bg },
  eyebrow: { color: palette.muted, fontSize: 9, fontWeight: "600", letterSpacing: 1.7 },
  title: { color: "#fff", fontSize: 27, fontWeight: "700", letterSpacing: -.6, marginVertical: 8 },
  muted: { color: palette.muted, fontSize: 12, lineHeight: 19 },
  body: { color: palette.text, fontSize: 13, lineHeight: 20 },
  label: { color: "#b7c1dd", fontSize: 12, lineHeight: 18 },
  note: { color: palette.muted, fontSize: 10, lineHeight: 17, marginTop: 6 },
  currency: { color: "#b7c1dd", fontSize: 10, borderWidth: 1, borderColor: palette.border, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, alignSelf: "flex-start", marginTop: 12 },
  tabs: { flexDirection: "row", padding: 4, borderRadius: 10, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, alignSelf: "flex-start" },
  tab: { paddingHorizontal: 20, minHeight: 42, justifyContent: "center", borderRadius: 6 },
  tabActive: { backgroundColor: "rgba(233,69,96,.13)" },
  tabText: { color: "#fff", fontWeight: "600" },
  hero: { backgroundColor: palette.surface, borderWidth: 1, borderColor: "rgba(233,69,96,.35)", padding: 20, borderRadius: 14 },
  amount: { color: "#fff", fontSize: 38, fontWeight: "700", letterSpacing: -1.5, marginVertical: 14, fontVariant: ["tabular-nums"] },
  equation: { borderTopWidth: 1, borderColor: "rgba(136,146,176,.16)", marginTop: 20, paddingTop: 18, gap: 13 },
  figureRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 },
  figure: { color: palette.text, fontSize: 16, fontWeight: "600", flexShrink: 1, textAlign: "right", fontVariant: ["tabular-nums"] },
  panel: { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, borderRadius: 12, padding: 16 },
  heading: { color: "#fff", fontSize: 16, fontWeight: "600", marginBottom: 6 },
  detailToggle: { paddingVertical: 12, minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 8, marginBottom: 18 },
  legendText: { color: palette.muted, fontSize: 10 },
  chartEmpty: { minHeight: 200, alignItems: "center", justifyContent: "center" },
  chartDetail: { borderTopWidth: 1, borderColor: palette.border, marginTop: 8, paddingTop: 10, gap: 4 },
  row: { flexDirection: "row", gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  category: { fontSize: 13, fontWeight: "600" },
  categoryAmount: { fontSize: 22, fontWeight: "600", color: "#fff", marginTop: 12, fontVariant: ["tabular-nums"] },
  target: { borderTopWidth: 1, borderColor: palette.border, paddingTop: 8, marginTop: 10 },
  notice: { color: "#b7c1dd", fontSize: 12, lineHeight: 19, padding: 14, backgroundColor: "rgba(136,146,176,.06)", borderRadius: 8 },
  sectionLabel: { color: palette.text, fontSize: 12, fontWeight: "600", marginTop: 24, marginBottom: 12 },
  preset: { flex: 1, alignItems: "center", justifyContent: "center", minHeight: 44, borderRadius: 7, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.bg },
  presetActive: { borderColor: palette.accent, backgroundColor: "rgba(233,69,96,.08)" },
  spaced: { marginTop: 12 },
  field: { minWidth: 0, gap: 7 },
  inputWrap: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#23446c", backgroundColor: palette.bg, borderRadius: 7 },
  input: { flex: 1, minWidth: 0, color: "#fff", padding: 12, minHeight: 46, fontSize: 15 },
  suffix: { color: palette.muted, fontSize: 12, paddingRight: 12 },
  invalid: { borderColor: palette.down },
  error: { color: "#ff8994", fontSize: 11, lineHeight: 17, marginTop: 5 },
  optional: { marginTop: 24, borderTopWidth: 1, borderColor: palette.border, paddingTop: 18, paddingBottom: 14 },
  gap: { gap: 12 },
  save: { marginTop: 24 },
  button: { alignItems: "center", justifyContent: "center", backgroundColor: palette.accent, borderWidth: 1, borderColor: palette.accent, paddingVertical: 12, paddingHorizontal: 12, minHeight: 44, borderRadius: 7 },
  secondary: { backgroundColor: palette.bg, borderColor: "#23446c" },
  buttonText: { color: "#fff", fontSize: 12, fontWeight: "600", textAlign: "center" },
  disabled: { opacity: .5 },
  saveStatus: { color: palette.muted, fontSize: 10, textAlign: "center", marginTop: 10 },
  contribution: { borderBottomWidth: 1, borderColor: "rgba(136,146,176,.15)", paddingVertical: 14 },
  currentMonth: { color: palette.accent, fontSize: 10 },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,.65)", alignItems: "center", justifyContent: "center", padding: 20 },
  modal: { width: "100%", maxWidth: 440, maxHeight: "90%", backgroundColor: palette.surface, borderWidth: 1, borderColor: "#23446c", borderRadius: 14, padding: 22 },
  dateList: { maxHeight: 360, marginVertical: 12 },
  dateOption: { minHeight: 46, justifyContent: "center", paddingHorizontal: 12, borderBottomWidth: 1, borderColor: palette.border },
  modalInput: { color: "#fff", backgroundColor: palette.bg, borderWidth: 1, borderColor: "#23446c", padding: 12, borderRadius: 7, minHeight: 46, fontSize: 15 },
});
