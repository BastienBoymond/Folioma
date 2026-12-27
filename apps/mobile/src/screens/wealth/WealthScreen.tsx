import React, { useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, TextInput, Modal, KeyboardAvoidingView, Platform, StyleSheet } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { allocationColor, formatAllocationPercent, formatCurrency, MANUAL_ASSET_KINDS, parseWealthAmount, squarifyValues, WEALTH_CATEGORY_LABELS, WEALTH_EXPLANATION, wealthScopeLabel } from "@folioma/core";
import type { WealthStore } from "@folioma/core";
import type { ManualAsset, ManualAssetKind } from "@folioma/shared-types";
import { useWealth } from "../../hooks/useWealth";
import { useAppStore } from "../../store/useAppStore";
import { useAuthStore } from "../../store/useAuthStore";
import { CurrencyPicker } from "../../components/CurrencyPicker";
import { ConfirmModal } from "../../components/ConfirmModal";
import { colors } from "../../theme";
import type { TreemapStackParams } from "../../navigation/types";

export function WealthScreen(props: NativeStackScreenProps<TreemapStackParams, "Wealth">) {
  const userId = useAuthStore(state => state.user?.id);
  return <WealthContent key={userId ?? "guest"} {...props} />;
}

function WealthContent({ navigation }: NativeStackScreenProps<TreemapStackParams, "Wealth">) {
  const { store, state, summary, currency } = useWealth();
  const switchPortfolio = useAppStore(state => state.switchPortfolio);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<ManualAsset | "new" | null>(null);
  const [deleting, setDeleting] = useState<ManualAsset | null>(null);
  const [width, setWidth] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selected = summary?.positions.find(position => position.id === selectedId);
  const rects = squarifyValues((summary?.positions ?? []).map(position => ({ value: position.value ?? 0, data: position })), 0, 0, width, 320);
  const money = (value: number | null) => value === null ? "Indisponible" : formatCurrency(value, currency.displayCurrency);
  async function openPortfolio(id: string) {
    setError("");
    try { await switchPortfolio(id); navigation.navigate("Treemap"); }
    catch { setError("Impossible d’ouvrir ce portefeuille."); }
  }
  async function remove() {
    if (!deleting || busy) return;
    setBusy(true); setError("");
    try { await store.remove(deleting.id); setDeleting(null); setSelectedId(null); }
    catch (err) { setDeleting(null); setError(err instanceof Error ? err.message : "Suppression impossible."); }
    finally { setBusy(false); }
  }
  return <ScrollView style={styles.root} contentContainerStyle={styles.content}>
    <Text style={styles.eyebrow}>{wealthScopeLabel(state.data)}</Text><Text style={styles.title}>Mon patrimoine</Text>
    <Text style={styles.explanation}>{WEALTH_EXPLANATION}</Text>
    <View style={styles.actions}><Action label="Actualiser" onPress={() => void store.load()} disabled={state.loading} /><Action label="+ Ajouter un actif" onPress={() => setEditing("new")} primary /></View>
    {(error || state.error) && <Text accessibilityRole="alert" style={styles.notice}>{error || state.error}</Text>}
    {state.loading && <Text style={styles.muted}>Actualisation du patrimoine…</Text>}
    {summary && <>
      <View style={styles.total}><Text style={styles.muted}>{summary.partial ? "Patrimoine total · valeur connue" : "Patrimoine total"}</Text><Text style={styles.amount}>{money(summary.totalValue)}</Text><Text style={styles.muted}>{summary.positions.length} actifs · avant déduction des dettes</Text></View>
      {summary.notices.map(notice => <Text key={notice} style={styles.notice}>{notice}</Text>)}
      {summary.positions.some(position => (position.value ?? 0) > 0) ? <View style={styles.map} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
        {rects.map(rect => <TouchableOpacity key={rect.data.id} accessibilityRole="button" accessibilityLabel={`${rect.data.name}, ${money(rect.data.value)}, ${formatAllocationPercent(rect.data.weight)}`} accessibilityState={{ selected: selectedId === rect.data.id }} onPress={() => setSelectedId(rect.data.id)}
          style={[styles.tile, { left: rect.x, top: rect.y, width: rect.w, height: rect.h, backgroundColor: allocationColor(WEALTH_CATEGORY_LABELS[rect.data.category]) }, selectedId === rect.data.id && styles.selectedTile]}>
          {rect.w > 45 && rect.h > 30 && <Text numberOfLines={2} style={styles.tileName}>{rect.data.name}</Text>}
          {rect.w > 75 && rect.h > 65 && <Text numberOfLines={1} style={styles.tileValue}>{money(rect.data.value)}</Text>}
        </TouchableOpacity>)}
      </View> : <Text style={styles.empty}>{summary.positions.length === 0 ? "Ajoutez votre Livret A, votre épargne ou un autre actif pour compléter votre patrimoine." : summary.totalValue === 0 ? "Vos actifs ont actuellement une valeur nulle." : "La valorisation de vos actifs est indisponible."}</Text>}
      <View style={styles.legend}>{summary.groups.map(group => <View key={group.category} style={styles.legendItem}><View style={[styles.dot, { backgroundColor: group.color }]} /><Text style={styles.muted}>{group.label} {formatAllocationPercent(group.weight)}</Text></View>)}</View>
      {selected && <View style={styles.row}><Text style={styles.name}>{selected.name}</Text><Text style={styles.muted}>{WEALTH_CATEGORY_LABELS[selected.category]} · {money(selected.value)}</Text>{selected.updatedAt && <Text style={styles.muted}>Mis à jour le {new Date(selected.updatedAt).toLocaleDateString("fr-FR")}</Text>}
        {selected.source.type === "manual" ? <Action label="Modifier" onPress={() => selected.source.type === "manual" && setEditing(selected.source.asset)} /> : <Action label={`Ouvrir ${selected.source.portfolio.name}`} onPress={() => { if (selected.source.type === "holding") void openPortfolio(selected.source.portfolio.id); }} />}
      </View>}
      <Text style={styles.subtitle}>Mes actifs</Text>
      {summary.positions.map(position => <View key={position.id} style={styles.row}>
        <TouchableOpacity accessibilityRole="button" onPress={() => setSelectedId(position.id)}><View style={styles.rowHeading}><Text style={[styles.name, { flex: 1 }]}>{position.name}</Text><Text style={styles.name}>{money(position.value)}</Text></View>
          <Text style={styles.muted}>{position.source.type === "manual" ? MANUAL_ASSET_KINDS[position.source.asset.kind] : position.source.portfolio.name} · {position.currency ?? "Devise indisponible"} · {formatAllocationPercent(position.weight)}</Text>
          {position.updatedAt && <Text style={styles.muted}>{position.quoteStatus === "stale" ? "Dernier cours connu" : "Mis à jour"} le {new Date(position.updatedAt).toLocaleDateString("fr-FR")}</Text>}
        </TouchableOpacity>
        <View style={styles.actions}>{position.source.type === "manual" ? <><Action label="Modifier" onPress={() => position.source.type === "manual" && setEditing(position.source.asset)} /><Action label="Supprimer" onPress={() => position.source.type === "manual" && setDeleting(position.source.asset)} /></> : <Action label="Ouvrir le portefeuille →" onPress={() => { if (position.source.type === "holding") void openPortfolio(position.source.portfolio.id); }} />}</View>
      </View>)}
    </>}
    {editing && <AssetForm asset={editing === "new" ? undefined : editing} store={store} onClose={() => setEditing(null)} />}
    <ConfirmModal visible={deleting !== null} title="Supprimer cet actif ?" message={`« ${deleting?.name ?? ""} » sera retiré de votre patrimoine.`} confirmLabel={busy ? "Suppression…" : "Supprimer"} destructive onConfirm={() => void remove()} onCancel={() => { if (!busy) setDeleting(null); }} />
  </ScrollView>;
}

function Action({ label, onPress, primary, disabled }: { label: string; onPress: () => void; primary?: boolean; disabled?: boolean }) {
  return <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button, primary && styles.primary, disabled && { opacity: 0.5 }]}><Text style={styles.buttonText}>{label}</Text></TouchableOpacity>;
}

function AssetForm({ asset, store, onClose }: { asset?: ManualAsset; store: WealthStore; onClose: () => void }) {
  const [name, setName] = useState(asset?.name ?? "Livret A");
  const [kind, setKind] = useState<ManualAssetKind>(asset?.kind ?? "livret_a");
  const [amount, setAmount] = useState(asset ? String(asset.value).replace(".", ",") : "");
  const [currency, setCurrency] = useState(asset?.currency ?? "EUR");
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    if (busy) return;
    setBusy(true); setError("");
    try { await store.save({ name, kind, value: parseWealthAmount(amount), currency }, asset?.id); onClose(); }
    catch (err) { setError(err instanceof Error ? err.message : "Enregistrement impossible."); }
    finally { setBusy(false); }
  }
  return <Modal visible animationType="slide" transparent onRequestClose={() => { if (!busy) onClose(); }}><KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === "ios" ? "padding" : undefined}>
    <ScrollView style={styles.form} contentContainerStyle={{ padding: 20 }} keyboardShouldPersistTaps="handled">
      <Text style={styles.subtitle}>{asset ? "Modifier un actif" : "Ajouter un actif"}</Text><Text style={styles.muted}>Type d’actif</Text>
      <View style={styles.choices}>{(Object.entries(MANUAL_ASSET_KINDS) as [ManualAssetKind, string][]).map(([key, label]) => <TouchableOpacity key={key} accessibilityRole="radio" accessibilityState={{ checked: kind === key }} onPress={() => { if (name === MANUAL_ASSET_KINDS[kind]) setName(label); setKind(key); }} style={[styles.choice, kind === key && styles.primary]}><Text style={styles.buttonText}>{label}</Text></TouchableOpacity>)}</View>
      <Text style={styles.label}>Nom</Text><TextInput accessibilityLabel="Nom de l’actif" value={name} onChangeText={setName} maxLength={100} style={styles.input} />
      <Text style={styles.label}>Valeur actuelle</Text><TextInput accessibilityLabel="Valeur actuelle" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="10 000,00" placeholderTextColor={colors.textMuted} style={styles.input} />
      <Text style={styles.label}>Devise</Text><Action label={currency} onPress={() => setPicker(true)} />
      <Text style={styles.explanation}>Indiquez la valeur de votre part uniquement, sans les actifs déjà suivis dans vos portefeuilles.</Text>
      {!!error && <Text accessibilityRole="alert" style={styles.notice}>{error}</Text>}
      <View style={styles.actions}><Action label="Annuler" onPress={onClose} disabled={busy} /><Action label={busy ? "Enregistrement…" : "Enregistrer"} onPress={() => void save()} disabled={busy} primary /></View>
    </ScrollView>
    <CurrencyPicker visible={picker} selected={currency} onSelect={setCurrency} onClose={() => setPicker(false)} title="Devise de l’actif" />
  </KeyboardAvoidingView></Modal>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg }, content: { padding: 16, paddingBottom: 40, gap: 12 },
  eyebrow: { color: colors.textMuted, fontSize: 10, letterSpacing: 1 }, title: { color: colors.text, fontSize: 28, fontWeight: "700" },
  explanation: { color: colors.textMuted, fontSize: 12, lineHeight: 19, marginVertical: 10 }, muted: { color: colors.textMuted, fontSize: 11, lineHeight: 18 },
  total: { gap: 5, paddingVertical: 8 }, amount: { color: colors.text, fontSize: 32, fontWeight: "700" },
  subtitle: { color: colors.text, fontSize: 18, fontWeight: "600", marginVertical: 12 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, button: { padding: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 8 },
  primary: { backgroundColor: colors.accent, borderColor: colors.accent }, buttonText: { color: colors.text, fontSize: 12 },
  map: { height: 320, position: "relative", overflow: "hidden", borderRadius: 10 }, tile: { position: "absolute", borderWidth: 2, borderColor: colors.bg, padding: 5, alignItems: "center", justifyContent: "center" },
  selectedTile: { borderColor: colors.text }, tileName: { color: colors.bg, fontWeight: "700", fontSize: 12, textAlign: "center" }, tileValue: { color: colors.bg, fontSize: 10, marginTop: 4 },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 12 }, legendItem: { flexDirection: "row", alignItems: "center", gap: 5 }, dot: { width: 8, height: 8, borderRadius: 3 },
  row: { padding: 14, borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: colors.surface, gap: 10 }, rowHeading: { flexDirection: "row", justifyContent: "space-between", gap: 12 }, name: { color: colors.text, fontSize: 13, fontWeight: "600" },
  notice: { color: colors.text, fontSize: 12, padding: 12, borderColor: colors.accent, borderWidth: 1, borderRadius: 8 }, empty: { color: colors.textMuted, padding: 24, textAlign: "center", lineHeight: 21 },
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", justifyContent: "center", padding: 16 }, form: { flexGrow: 0, backgroundColor: colors.surface, borderRadius: 14, maxHeight: "90%" },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 10 }, choice: { padding: 9, borderWidth: 1, borderColor: colors.border, borderRadius: 8 },
  label: { color: colors.textMuted, fontSize: 12, marginTop: 14, marginBottom: 6 }, input: { backgroundColor: colors.bg, color: colors.text, padding: 12, borderColor: colors.border, borderWidth: 1, borderRadius: 8 },
});
