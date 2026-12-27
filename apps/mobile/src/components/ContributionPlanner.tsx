import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { View, Text, ScrollView, Pressable, TextInput, Switch, StyleSheet } from "react-native";
import { createContributionPlanner, contributionPreview, currentContributionTargets, formatEuro, CONTRIBUTION_METHOD } from "@folioma/core";
import type { ContributionPlannerProps } from "@folioma/shared-types";

import { AnalysisHeader } from "./AnalysisHeader";
import { colors } from "../theme";

const percent = (value: number) => `${value.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;
function Action({ title, onPress, disabled = false, secondary = false }: { title: string; onPress: () => void; disabled?: boolean; secondary?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[styles.button, secondary && styles.secondary, disabled && styles.disabled]}><Text style={styles.buttonText}>{title}</Text></Pressable>;
}
export function ContributionPlanner(props: ContributionPlannerProps) {
  const store = useMemo(() => createContributionPlanner(props), [props.scopeKey, props.premium]);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  useEffect(() => { void store.refresh(); return () => store.dispose(); }, [store]);
  const { context, draft } = state;
  const preview = context && draft ? contributionPreview(context, draft) : null;
  const result = preview?.result;
  const [editTargets, setEditTargets] = useState(false);
  const [details, setDetails] = useState<string | null>(null);
  const [method, setMethod] = useState(false);
  return <ScrollView style={styles.root} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <AnalysisHeader title="Prochain versement" description="Définissez votre budget et vos objectifs pour estimer les achats à prévoir." refresh={props.premium ? () => void store.refresh() : undefined} loading={state.status === "loading" || state.saving} />
    {!props.premium && <View style={styles.panel}><Text style={styles.heading}>Essayez avec un portefeuille fictif</Text><Text style={styles.muted}>Modifiez le budget et les objectifs de cet exemple. Premium utilise vos propres placements.</Text><Action title="Découvrir Premium · 4,99 €/mois" onPress={props.onUpgrade} /></View>}
    {state.status === "loading" && <Text accessibilityLiveRegion="polite" style={styles.muted}>Chargement des placements et des cours…</Text>}
    {state.error && <View style={styles.panel}><Text accessibilityRole="alert" style={styles.text}>{state.error}</Text>{state.status === "error" && <Action title="Réessayer" onPress={() => void store.refresh()} />}{state.status === "forbidden" && <Action title="Voir mon abonnement" onPress={props.onUpgrade} />}</View>}
    {state.status === "ready" && context && draft && preview && <>
      <Text style={styles.muted}>{context.portfolioName} · EUR · Simulation, aucun ordre passé</Text>
      {context.notices.map(message => <Text key={message} style={styles.notice}>{message}</Text>)}
      {!context.positions.length ? <Text style={styles.muted}>Ajoutez d’abord un placement à ce portefeuille pour préparer un versement.</Text> : <>
        <View style={styles.panel}>
        <View style={styles.settingsSection}><Text accessibilityRole="header" style={styles.heading}>Votre budget</Text><Text style={styles.muted}>Montant à investir (€)</Text><TextInput accessibilityLabel="Montant à investir (€)" keyboardType="decimal-pad" placeholder="300" placeholderTextColor={colors.textSecondary} value={draft.budget} onChangeText={store.budget} style={[styles.input, styles.budget]} />
          <View style={styles.switchRow}><Text style={[styles.text, styles.flex]}>Autoriser les fractions d’actions et d’ETF</Text><Switch accessibilityLabel="Autoriser les fractions d’actions et d’ETF" value={draft.fractionalShares} onValueChange={store.fractional} trackColor={{ true: colors.accent }} /></View><Text style={styles.small}>Activez cette option si votre courtier le permet. Les cryptos utilisent toujours des fractions.</Text></View>
        <View style={styles.settingsSection}><Text accessibilityRole="header" style={styles.heading}>Votre répartition cible</Text><Text style={styles.small}>Conservez vos proportions ou définissez vos objectifs.</Text><Action secondary title="Reprendre la répartition actuelle" disabled={!currentContributionTargets(context.positions)} onPress={() => { store.useCurrent(); setEditTargets(false); }} /><Action secondary title={editTargets ? "Masquer les pourcentages" : "Définir mes pourcentages"} onPress={() => setEditTargets(value => !value)} />
          {editTargets && <>{context.positions.map(position => <View style={styles.target} key={position.key}><View style={styles.flex}><Text style={styles.text}>{position.name}</Text><Text style={styles.small}>{position.priceEur === null ? "Cours ou conversion indisponible" : `${formatEuro(position.shares * position.priceEur)} actuellement`}</Text>{position.stale && <Text style={styles.small}>Dernier cours connu{position.quoteDate ? ` · ${position.quoteDate}` : ""}</Text>}</View><TextInput accessibilityLabel={`Objectif de ${position.name} (%)`} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={colors.textSecondary} value={draft.targets[position.key] ?? ""} onChangeText={value => store.target(position.key, value)} style={[styles.input, styles.targetInput]} /><Text style={styles.muted}>%</Text></View>)}
          <Text accessibilityLiveRegion="polite" style={styles.text}>Total des objectifs : {Number.isFinite(preview.totalPercent) ? percent(preview.totalPercent) : "—"} / 100 %</Text></>}

        </View>
        </View>
        <View style={styles.results}><Text accessibilityRole="header" style={styles.heading}>Les achats à prévoir</Text>
          {preview.guidance && <Text accessibilityLiveRegion="polite" style={styles.notice}>{preview.guidance}</Text>}
          {result ? <>
            <Text style={styles.muted}>À répartir entre vos placements</Text><Text style={styles.amount}>{formatEuro(result.invested)}</Text><Text style={styles.small}>Sur {formatEuro(preview.settings.budget)} de versement · {formatEuro(result.remainingCash)} restent disponibles</Text>
            <View style={styles.metrics}><View style={styles.metric}><Text style={styles.small}>Valeur après versement</Text><Text style={styles.metricValue}>{formatEuro(result.afterValue)}</Text></View><View style={styles.metric}><Text style={styles.small}>Solde en liquidités</Text><Text style={styles.metricValue}>{formatEuro(result.remainingCash)}</Text></View></View>
            {result.rows.map(row => <View style={styles.result} key={row.key}><Text style={styles.heading}>{row.name}</Text><Text style={styles.small}>Cible : {percent(row.targetPercent)}</Text>
              <Text style={styles.text}>{row.buyShares > 0 ? `+ ${row.buyShares.toLocaleString("fr-FR", { maximumFractionDigits: 8 })} ${row.assetType === "crypto" ? "unités" : "parts"} · ${formatEuro(row.buyValue)} estimés` : "Aucun achat prévu avec ce budget."}</Text><Action secondary title={`Effet sur la répartition de ${row.name}`} onPress={() => setDetails(value => value === row.key ? null : row.key)} />{details === row.key && <View style={styles.metrics}><View style={styles.flex}><Text style={styles.small}>Avant</Text><Text style={styles.metricValue}>{percent(row.beforePercent)}</Text><Text style={styles.small}>{formatEuro(row.beforeValue)}</Text></View><Text style={styles.muted}>→</Text><View style={styles.flex}><Text style={styles.small}>Après</Text><Text style={[styles.metricValue, styles.accent]}>{percent(row.afterPercent)}</Text><Text style={styles.small}>{formatEuro(row.afterValue)}</Text></View></View>}{row.quoteDate && <Text style={styles.small}>{row.stale ? "Dernier cours connu" : "Cours utilisé"} : {row.quoteDate}</Text>}</View>)}
            <Text style={styles.small}>Liquidités après versement : {formatEuro(result.remainingCash)} ({percent(result.cashPercent)}). Ce solde est inclus dans les pourcentages ci-dessus.</Text>
          </> : <Text style={styles.muted}>Votre liste d’achats apparaîtra ici dès que le montant et la répartition sont renseignés.</Text>}
          <Action secondary title="Comprendre le calcul" onPress={() => setMethod(value => !value)} />{method && <Text style={styles.small}>{CONTRIBUTION_METHOD}</Text>}<Text style={styles.small}>La répartition cible peut rester hors d’atteinte avec ce seul versement. Les objectifs sont ceux que vous avez choisis.</Text><Text style={styles.small}>Simulation uniquement : aucun achat ni versement n’est exécuté. Les quantités et montants seront à vérifier auprès de votre courtier.</Text>
        </View>
        {props.premium && <View style={styles.savebar}><Action title={state.saving ? "Enregistrement…" : "Enregistrer mon plan"} disabled={!preview.canSave || state.saving} onPress={() => void store.save()} /><Text accessibilityLiveRegion="polite" style={styles.small}>{state.saved ? "Plan enregistré pour vos prochains versements." : state.dirty ? "Modifications non enregistrées." : context.settings ? "Paramètres enregistrés." : "Vos objectifs sont à définir."}</Text>
        </View>}
      </>}
    </>}
  </ScrollView>;
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg }, content: { padding: 18, gap: 22, paddingBottom: 40 },
  heading: { color: colors.text, fontSize: 16, fontWeight: "600" }, text: { color: colors.text, fontSize: 13, lineHeight: 21 }, muted: { color: colors.textSecondary, fontSize: 12, lineHeight: 20 }, small: { color: colors.textSecondary, fontSize: 11, lineHeight: 18 },
  panel: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, padding: 18, gap: 22 },
  settingsSection: { gap: 12 }, results: { gap: 14 }, savebar: { borderTopWidth: 1, borderTopColor: colors.borderStrong, paddingTop: 22, gap: 10 },
  button: { backgroundColor: colors.accent, padding: 12, minHeight: 44, justifyContent: "center", borderRadius: 8, alignItems: "center" }, buttonText: { color: colors.text, fontSize: 12, fontWeight: "600", textAlign: "center" }, secondary: { backgroundColor: "transparent", borderWidth: 1, borderColor: colors.borderStrong }, disabled: { opacity: .45 },
  input: { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.borderStrong, color: colors.text, padding: 12, borderRadius: 8 }, budget: { fontSize: 30, fontWeight: "500", letterSpacing: -1 }, targetInput: { width: 72, textAlign: "right" },
  target: { flexDirection: "row", alignItems: "center", gap: 8, borderBottomWidth: 1, borderColor: colors.borderStrong, paddingVertical: 15 }, flex: { flex: 1 }, switchRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  notice: { color: colors.textSecondary, backgroundColor: colors.surface, borderLeftWidth: 2, borderLeftColor: colors.accent, padding: 14, fontSize: 12, lineHeight: 20 },
  amount: { color: colors.text, fontSize: 42, fontWeight: "600", letterSpacing: -1.5 }, metrics: { flexDirection: "row", gap: 20, alignItems: "center", paddingVertical: 12 }, metric: { flex: 1, gap: 8 }, metricValue: { color: colors.text, fontSize: 24, fontWeight: "600", fontVariant: ["tabular-nums"] },
  result: { borderTopWidth: 1, borderColor: colors.borderStrong, paddingVertical: 18, gap: 12 }, accent: { color: colors.accent },
});
