import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, ScrollView, Pressable, TextInput, Switch, Linking, StyleSheet } from "react-native";
import type { CompanyAnalysisProps } from "@folioma/shared-types";
import { exposureReading, buildCompanyExposure, compositionIsins, createCompositionStore, exposureCoverageItems, exposureFundExplanation, EXPOSURE_METHOD, EXPOSURE_PREMIUM_DESCRIPTION, filterCompanyExposures, formatExposurePercent as pct, formatCurrency } from "@folioma/core";
import { AnalysisHeader } from "./AnalysisHeader";
import { colors } from "../theme";

export function CompanyExposureView({ holdings, stocks, currency, assetFilter = "all", premium, loadCompositions, onUpgrade, loading }: CompanyAnalysisProps) {
  const store = useMemo(() => createCompositionStore(loadCompositions, { includeEstimates: true }), [loadCompositions]);
  const [state, setState] = useState(store.getSnapshot);
  const [query, setQuery] = useState("");
  const [overlaps, setOverlaps] = useState(false);
  const [limit, setLimit] = useState(20);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [sourceExpanded, setSourceExpanded] = useState<string | null>(null);
  const [methodOpen, setMethodOpen] = useState(false);
  const [linkError, setLinkError] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const fundOffset = useRef(0);
  const isinKey = compositionIsins(stocks, assetFilter).join(",");
  useEffect(() => { setState(store.getSnapshot()); return store.subscribe(() => setState(store.getSnapshot())); }, [store]);
  useEffect(() => {
    if (premium) void store.refresh(isinKey ? isinKey.split(",") : []); else store.reset();
    return () => store.reset();
  }, [store, isinKey, premium]);
  const summary = useMemo(() => buildCompanyExposure(holdings, stocks, currency, state.compositions, assetFilter), [holdings, stocks, currency, state.compositions, assetFilter]);
  const companies = filterCompanyExposures(summary.companies, query, overlaps);
  const coverage = exposureCoverageItems(summary);
  const reading = exposureReading(summary);
  const [coverageOpen, setCoverageOpen] = useState(false);
  const fmt = (value: number | null) => value === null ? "Indisponible" : formatCurrency(value, currency.displayCurrency);
  const retry = () => void store.refresh(isinKey ? isinKey.split(",") : []);
  const sourceLink = (name: string, url: string) => <Pressable accessibilityRole="link" onPress={() => { setLinkError(false); void Linking.openURL(url).catch(() => setLinkError(true)); }}><Text style={styles.link}>{name}</Text></Pressable>;

  if (!premium) return <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
    <Text style={styles.eyebrow}>FOLIOMA PREMIUM</Text><Text accessibilityRole="header" style={styles.title}>Vos entreprises, au-delà des ETF</Text>
    <Text style={styles.text}>{EXPOSURE_PREMIUM_DESCRIPTION}</Text><Pressable accessibilityRole="button" onPress={onUpgrade} style={styles.button}><Text style={styles.buttonText}>Découvrir Premium</Text></Pressable>
  </ScrollView>;

  return <ScrollView ref={scroll} style={styles.screen} contentContainerStyle={styles.content}>
    <AnalysisHeader title="Entreprises" description="Vos actions et les entreprises détenues à travers vos ETF, réunies au même endroit." refresh={retry} loading={state.status === "loading"} />
    {(loading || state.status === "loading") && <Text accessibilityLiveRegion="polite" style={styles.text}>Chargement de l’analyse…</Text>}
    {state.error && <View style={styles.notice}><Text accessibilityRole="alert" style={styles.text}>{state.error}</Text><Pressable accessibilityRole="button" onPress={retry}><Text style={styles.link}>Réessayer</Text></Pressable></View>}
    {linkError && <Text accessibilityRole="alert" style={styles.text}>Impossible d’ouvrir la source.</Text>}
    {state.status === "ready" && !loading && <>
      <View style={styles.hero} accessibilityLabel="Couverture de l’analyse">
        <Text style={styles.eyebrow}>{reading.label}</Text><View style={styles.row}><Text style={styles.count}>{summary.companies.length}</Text><Text accessibilityRole="header" style={styles.text}>entreprises identifiées</Text></View>
        <Text style={styles.text}>Valeur connue : {fmt(summary.totalValue)}</Text>
        <View style={styles.reading}><View style={styles.row}><Text style={[styles.small, styles.flex]}>Reliés aux entreprises</Text><Text style={styles.metric}>{fmt(summary.analysedValue)}</Text></View><Text style={styles.small}>dont {fmt(summary.coverage.estimatedValue)} estimés</Text></View>
        <View style={styles.reading}><View style={styles.row}><Text style={[styles.small, styles.flex]}>Reste à détailler</Text><Text style={styles.metric}>{fmt(summary.coverage.missingValue)}</Text></View><Text style={styles.small}>{summary.unvaluedCount ? `+ ${summary.unvaluedCount} ligne(s) sans valeur connue` : reading.incomplete ? "Données encore manquantes" : "Aucun montant connu à compléter"}</Text></View>
        <View style={styles.reading}><View style={styles.row}><Text style={[styles.small, styles.flex]}>Hors analyse des entreprises</Text><Text style={styles.metric}>{fmt(summary.coverage.otherValue)}</Text></View><Text style={styles.small}>Crypto, liquidités et autres actifs</Text></View>
        <View style={styles.coverageTrack} accessible={false}>{coverage.map(item => <View key={item.id} style={[styles.segment, segmentStyles[item.id], { width: `${item.barWeight * 100}%` }]} />)}</View>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: coverageOpen }} onPress={() => setCoverageOpen(value => !value)}><Text style={styles.link}>Voir les pourcentages et la méthode</Text></Pressable>
        {coverageOpen && <>

        <View style={styles.legend}>{coverage.map(item => <View key={item.id} style={styles.legendItem}>
          <Text style={styles.text}>{item.label}</Text><Text style={styles.metric}>{pct(item.weight)}</Text><Text style={styles.text}>{fmt(summary.totalValue === null ? null : item.value)}</Text>
        </View>)}</View>
        {summary.coverage.estimatedValue > 0 && <Text style={styles.text}>Estimations : calculées avec un ETF suivant le même indice.</Text>}
        {summary.coverage.missingValue > 0 && <Text style={styles.text}>Données manquantes : compositions incomplètes ou indisponibles, ou positions non classées.</Text>}
        </>}
        {summary.funds.length > 0 && <Pressable accessibilityRole="button" onPress={() => scroll.current?.scrollTo({ y: fundOffset.current, animated: true })}><Text style={styles.link}>{reading.missingFunds ? `${reading.missingFunds} ETF à détailler ↓` : "Voir les ETF et leurs sources ↓"}</Text></Pressable>}
      </View>
      {summary.notices.map(notice => <Text key={notice} style={[styles.text, styles.notice]}>{notice}</Text>)}
      {summary.companies.length > 0 ? <>
        <Text accessibilityRole="header" style={styles.heading}>Vos entreprises</Text>
        <TextInput accessibilityLabel="Rechercher une entreprise" style={styles.input} value={query} placeholder="Rechercher une entreprise…" placeholderTextColor={colors.textMuted} onChangeText={text => { setQuery(text); setLimit(20); }} />
        <View style={styles.row}><Text style={[styles.text, styles.flex]}>Présentes dans plusieurs investissements</Text><Switch accessibilityLabel="Présentes dans plusieurs investissements" value={overlaps} onValueChange={value => { setOverlaps(value); setLimit(20); }} trackColor={{ true: colors.accent }} /></View>
        <Text style={styles.text} accessibilityLiveRegion="polite">{companies.length} résultat(s) · Classés par montant. Les pourcentages portent sur le portefeuille, même après filtrage.</Text>
        {companies.slice(0, limit).map(company => <View key={company.id} style={styles.companyRow}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: expanded === company.id }} accessibilityLabel={`Contributions de ${company.name}`} onPress={() => setExpanded(current => current === company.id ? null : company.id)}>
            <View style={styles.row}><Text style={[styles.heading, styles.flex]}>{company.name}</Text><Text style={styles.heading}>{pct(company.weight)}</Text></View>
            <Text style={styles.rightLabel}>du portefeuille</Text>
            <View style={styles.row}><Text style={[styles.text, styles.flex]}>{company.contributions.length === 1 ? company.contributions[0].name : `${company.contributions.length} investissements`}</Text><Text style={styles.heading}>{fmt(company.value)}</Text></View>
            {company.estimatedValue > 0 && <Text style={styles.badge}>Inclut une estimation</Text>}
            <Text style={styles.link}>{expanded === company.id ? "Masquer les contributions" : "Voir les contributions"}</Text>
          </Pressable>
          {expanded === company.id && <View>
            <Text style={styles.text}>En direct : {fmt(company.directValue)} · Via les ETF : {fmt(company.fundValue)}{company.estimatedValue > 0 ? `, dont ${fmt(company.estimatedValue)} estimés` : ""}</Text>
            {company.overlap && <Text style={styles.text}>Cette entreprise est présente dans plusieurs de vos investissements.</Text>}
            {company.identity === "unresolved" && <Text style={styles.text}>Rapprochement non vérifié : ce titre peut aussi être présent sous une autre classe d’action ou dans vos détentions directes.</Text>}
            {company.contributions.map(item => <View key={`${item.kind}:${item.investmentId}`} style={styles.contribution}>
              <Text style={styles.heading}>{item.name}</Text>{item.estimate && <Text style={styles.badge}>Estimation</Text>}
              <Text style={styles.text}>{item.kind === "fund" ? `${fmt(item.investmentValue)} × ${pct(item.fundWeight ?? null)} = ${fmt(item.value)}` : `${fmt(item.value)} · Détention directe`}</Text>
              {item.kind === "fund" && <Text style={styles.text}>{pct(item.fundWeight ?? null)} de cet ETF{item.estimate ? " (poids estimé)" : " (poids publié)"}</Text>}
              {item.estimate && <Text style={styles.text}>Référence : {item.estimate.referenceName} · {item.estimate.referenceIsin} · Indice {item.estimate.benchmark}</Text>}
              {item.source && sourceLink(item.source.name, item.source.url)}
              {item.source?.detailsUrl && sourceLink("ISIN et pondérations détaillées", item.source.detailsUrl)}
              {item.asOf && <Text style={styles.text}>Composition au {item.asOf}{item.stale ? " · Données anciennes ou actualisation indisponible" : ""}</Text>}
            </View>)}
          </View>}
        </View>)}
        {!companies.length && <Text style={styles.text}>Aucune entreprise ne correspond à ces critères.</Text>}
        {companies.length > limit && <Pressable accessibilityRole="button" onPress={() => setLimit(current => current + 20)} style={styles.button}><Text style={styles.buttonText}>Afficher plus</Text></Pressable>}
      </> : <Text style={styles.text}>Aucune exposition à une entreprise ne peut être calculée pour les positions sélectionnées.</Text>}
      {summary.funds.length > 0 && <View style={styles.card} onLayout={event => { fundOffset.current = event.nativeEvent.layout.y; }}>
        <Text accessibilityRole="header" style={styles.heading}>Couverture des ETF</Text><Text style={styles.text}>Les montants manquants les plus importants apparaissent en premier.</Text>
        {summary.funds.map(fund => <View key={fund.investmentId} style={styles.contribution}>
          <Text style={styles.heading}>{fund.name}</Text>{fund.estimate && <Text style={styles.badge}>Estimation</Text>}{fund.status === "stale" && <Text style={styles.badge}>Données anciennes</Text>}
          <Text style={styles.text}>Valeur connue : {fmt(fund.totalValue)}</Text><Text style={styles.text}>Détaillé par entreprise : {pct(["unsupported", "unavailable"].includes(fund.status) ? 0 : fund.publishedWeight)}</Text>
          <Text style={styles.text}>Données manquantes : {fmt(fund.missingDataValue)}</Text><Text style={styles.text}>{exposureFundExplanation(fund)}</Text>
          {(fund.otherValue ?? 0) > 0 && <Text style={styles.text}>Autres actifs : {fmt(fund.otherValue)}</Text>}
          {fund.unvaluedCount > 0 && <Text style={styles.text}>{fund.unvaluedCount} position(s) sans cours ou conversion, exclue(s) des montants ci-dessus.</Text>}
          <Pressable accessibilityRole="button" accessibilityLabel={`Source et date de ${fund.name}`} accessibilityState={{ expanded: sourceExpanded === fund.investmentId }} onPress={() => setSourceExpanded(current => current === fund.investmentId ? null : fund.investmentId)}><Text style={styles.link}>Source et date</Text></Pressable>
          {sourceExpanded === fund.investmentId && <View>
            <Text style={styles.text}>{fund.isin ?? "ISIN indisponible"}</Text>
            {fund.estimate && <Text style={styles.text}>Référence : {fund.estimate.referenceName} · {fund.estimate.referenceIsin} · Indice {fund.estimate.benchmark}</Text>}
            {fund.asOf && <Text style={styles.text}>Composition au {fund.asOf}{fund.status === "stale" ? " · Données anciennes ou actualisation indisponible" : ""}</Text>}
            {fund.source && sourceLink(fund.source.name, fund.source.url)}
            {fund.source?.detailsUrl && sourceLink("ISIN et pondérations détaillées", fund.source.detailsUrl)}
          </View>}
        </View>)}
      </View>}
      <View style={styles.card}><Pressable accessibilityRole="button" accessibilityState={{ expanded: methodOpen }} onPress={() => setMethodOpen(value => !value)}><Text style={styles.heading}>Comprendre le calcul</Text></Pressable>
        {methodOpen && <><Text style={styles.text}>{EXPOSURE_METHOD}</Text><Text style={styles.text}>Les entreprises sont rapprochées à partir d’identifiants et de correspondances vérifiées. Certains titres restent séparés : tous les recoupements ne sont pas nécessairement détectés.</Text></>}
      </View>
    </>}
  </ScrollView>;
}

const segmentStyles = StyleSheet.create({
  publishedValue: { backgroundColor: colors.accent }, estimatedValue: { backgroundColor: colors.accent, opacity: .45 },
  missingValue: { backgroundColor: colors.border }, otherValue: { backgroundColor: colors.textSecondary },
});
const styles = StyleSheet.create({
  reading: { paddingVertical: 5, gap: 4 },
  small: { color: colors.textSecondary, fontSize: 11, lineHeight: 18 },
  count: { color: colors.text, fontSize: 44, fontWeight: "600", letterSpacing: -1.5 },
  hero: { borderBottomWidth: 1, borderBottomColor: colors.borderStrong, paddingBottom: 16, gap: 10 },
  companyRow: { borderBottomWidth: 1, borderBottomColor: colors.borderStrong, paddingVertical: 16, gap: 8 },
  screen: { flex: 1, backgroundColor: colors.bg }, content: { padding: 18, gap: 20, paddingBottom: 36 },
  eyebrow: { color: colors.accent, fontSize: 11, fontWeight: "700", letterSpacing: 1 }, title: { color: colors.text, fontWeight: "700", fontSize: 24 },
  heading: { color: colors.text, fontSize: 16, fontWeight: "600" }, text: { color: colors.textSecondary, fontSize: 13, lineHeight: 20 }, metric: { color: colors.text, fontSize: 20, fontWeight: "600", fontVariant: ["tabular-nums"] },
  rightLabel: { color: colors.textSecondary, fontSize: 11, textAlign: "right", marginBottom: 6 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, padding: 18, borderRadius: 12, gap: 6 }, row: { flexDirection: "row", gap: 12, alignItems: "center" }, flex: { flex: 1 },
  button: { borderWidth: 1, borderColor: colors.borderStrong, minHeight: 44, justifyContent: "center", padding: 12, borderRadius: 8, alignSelf: "flex-start" }, buttonText: { color: colors.text, fontWeight: "600" },
  notice: { backgroundColor: colors.surface, padding: 12, borderLeftColor: colors.accent, borderLeftWidth: 3 }, link: { color: colors.textSecondary, fontSize: 12, paddingVertical: 12 },
  input: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, color: colors.text, borderRadius: 8, padding: 12 },
  coverageTrack: { flexDirection: "row", height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: "hidden", marginVertical: 10 }, segment: { height: 8 },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginBottom: 8 }, legendItem: { width: "46%", minWidth: 110 },
  badge: { color: colors.textSecondary, fontSize: 10, alignSelf: "flex-start", marginTop: 6 },
  contribution: { borderTopWidth: 1, borderTopColor: colors.border, marginTop: 10, paddingTop: 10, gap: 4 },
});
