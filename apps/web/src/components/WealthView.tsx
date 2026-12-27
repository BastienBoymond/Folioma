"use client";
import { useEffect, useRef, useState } from "react";
import { allocationColor, formatAllocationPercent, formatCurrency, MANUAL_ASSET_KINDS, parseWealthAmount, squarifyValues, SUPPORTED_CURRENCIES, WEALTH_CATEGORY_LABELS, WEALTH_EXPLANATION, wealthScopeLabel } from "@folioma/core";
import type { WealthStore, WealthState } from "@folioma/core";
import type { CurrencyState, ManualAsset, ManualAssetKind, WealthSummary } from "@folioma/shared-types";
import "./WealthView.css";

interface CardProps { summary: WealthSummary | null; state: WealthState; currency: CurrencyState; onOpen: () => void }
export function WealthCard({ summary, state, currency, onOpen }: CardProps) {
  return <button type="button" className="wealth-card" onClick={onOpen}>
    <span><span className="wealth-eyebrow">Patrimoine total</span><strong>{summary?.totalValue != null ? formatCurrency(summary.totalValue, currency.displayCurrency) : state.loading ? "Chargement…" : "Indisponible"}</strong></span>
    <span className="wealth-card-detail">{wealthScopeLabel(state.data)}{(state.error || summary?.partial) && <span>{state.error ? "Données à actualiser" : "Valorisation partielle"}</span>}<span>Voir mon patrimoine →</span></span>
  </button>;
}

interface Props { summary: WealthSummary | null; state: WealthState; store: WealthStore; currency: CurrencyState; onPortfolio: (id: string) => void }
export function WealthView({ summary, state, store, currency, onPortfolio }: Props) {
  const mapRef = useRef<HTMLDivElement>(null);
  const [mapSize, setMapSize] = useState({ width: 0, height: 0 });
  const hasValues = summary?.positions.some(position => (position.value ?? 0) > 0) ?? false;
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const measure = () => setMapSize({ width: map.clientWidth, height: map.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(map);
    return () => observer.disconnect();
  }, [hasValues]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<ManualAsset | "new" | null>(null);
  const [deleting, setDeleting] = useState<ManualAsset | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!editing && !deleting) return;
    const dialog = document.querySelector<HTMLElement>(".wealth-dialog");
    if (!dialog) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy && dialog?.getAttribute("aria-busy") !== "true") { event.preventDefault(); setEditing(null); setDeleting(null); }
      if (event.key !== "Tab" || !dialog) return;
      const elements = [...dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled)')];
      const first = elements[0], last = elements[elements.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) { event.preventDefault(); first?.focus(); }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [editing, deleting, busy]);
  const selected = summary?.positions.find(position => position.id === selectedId);
  const valueText = (value: number | null) => value === null ? "Indisponible" : formatCurrency(value, currency.displayCurrency);
  const rects = squarifyValues((summary?.positions ?? []).map(position => ({ value: position.value ?? 0, data: position })), 0, 0, mapSize.width, mapSize.height);

  async function remove() {
    if (!deleting || busy) return;
    setBusy(true); setError("");
    try { await store.remove(deleting.id); setDeleting(null); setSelectedId(null); }
    catch (err) { setError(err instanceof Error ? err.message : "Suppression impossible."); }
    finally { setBusy(false); }
  }
  return <section className="wealth-view" aria-label="Patrimoine">
    <div className="wealth-heading"><div><p className="wealth-eyebrow">{wealthScopeLabel(state.data)}</p><h1>Mon patrimoine</h1></div>
      <div className="wealth-actions"><button type="button" onClick={() => void store.load()} disabled={state.loading}>Actualiser</button><button type="button" className="wealth-primary" onClick={() => setEditing("new")}>+ Ajouter un actif</button></div></div>
    <p className="wealth-explanation">{WEALTH_EXPLANATION}</p>
    {state.error && <p role="alert" className="wealth-error">{state.error} {summary ? "Dernières données chargées affichées." : ""}</p>}
    {state.loading && <p role="status">Actualisation du patrimoine…</p>}
    {summary && <>
      <div className="wealth-total"><span>{summary.partial ? "Patrimoine total · valeur connue" : "Patrimoine total"}</span><strong>{valueText(summary.totalValue)}</strong><small>{summary.positions.length} actif{summary.positions.length !== 1 ? "s" : ""} · avant déduction des dettes</small></div>
      {summary.notices.map(notice => <p key={notice} role="status" className="wealth-notice">{notice}</p>)}
      {hasValues ? <div ref={mapRef} className="wealth-map" aria-label="Répartition du patrimoine">
        {rects.map(rect => <button type="button" key={rect.data.id} className={`wealth-tile ${selectedId === rect.data.id ? "selected" : ""}`}
          style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h, background: allocationColor(WEALTH_CATEGORY_LABELS[rect.data.category]) }}
          title={`${rect.data.name} : ${valueText(rect.data.value)} (${formatAllocationPercent(rect.data.weight)})`}
          aria-label={`${rect.data.name}, ${valueText(rect.data.value)}, ${formatAllocationPercent(rect.data.weight)}`} aria-pressed={selectedId === rect.data.id}
          onClick={() => setSelectedId(rect.data.id)}>
          {rect.w > 65 && rect.h > 32 && <><strong>{rect.data.name}</strong>{rect.w > 85 && rect.h > 60 && <span>{valueText(rect.data.value)}</span>}{rect.h > 85 && <small>{formatAllocationPercent(rect.data.weight)}</small>}</>}
        </button>)}
      </div> : <div className="wealth-empty">{summary.positions.length === 0 ? "Ajoutez votre Livret A, votre épargne ou un autre actif pour compléter votre patrimoine." : summary.totalValue === 0 ? "Vos actifs ont actuellement une valeur nulle." : "Le graphique sera disponible lorsque vos actifs pourront être valorisés."}</div>}
      <div className="wealth-legend">{summary.groups.map(group => <span key={group.category}><i style={{ background: group.color }} />{group.label} <strong>{formatAllocationPercent(group.weight)}</strong></span>)}</div>
      {selected && <div className="wealth-selection"><div><strong>{selected.name}</strong><p>{WEALTH_CATEGORY_LABELS[selected.category]} · {valueText(selected.value)}</p>
        {selected.updatedAt && <small>Mis à jour le {new Date(selected.updatedAt).toLocaleString("fr-FR")}</small>}</div>
        {selected.source.type === "manual" ? <button type="button" onClick={() => setEditing(selected.source.type === "manual" ? selected.source.asset : null)}>Modifier</button>
          : <button type="button" onClick={() => selected.source.type === "holding" && onPortfolio(selected.source.portfolio.id)}>Ouvrir {selected.source.portfolio.name}</button>}
      </div>}
      <h2>Mes actifs</h2>
      <div className="wealth-list">{summary.positions.map(position => <div key={position.id} className={`wealth-row ${position.id === selectedId ? "selected" : ""}`}>
        <button type="button" className="wealth-row-name" onClick={() => setSelectedId(position.id)}><strong>{position.name}</strong><small>{position.source.type === "manual" ? MANUAL_ASSET_KINDS[position.source.asset.kind] : position.source.portfolio.name} · {position.currency ?? "Devise indisponible"}</small>
          {position.updatedAt && <small>{position.source.type === "manual" ? "Mis à jour" : position.quoteStatus === "stale" ? "Dernier cours connu" : "Cours récupéré"} le {new Date(position.updatedAt).toLocaleDateString("fr-FR")}</small>}</button>
        <div className="wealth-row-value"><strong>{valueText(position.value)}</strong><small>{formatAllocationPercent(position.weight)}</small></div>
        <div className="wealth-row-actions">{position.source.type === "manual" ? <><button type="button" onClick={() => position.source.type === "manual" && setEditing(position.source.asset)} aria-label={`Modifier ${position.name}`}>Modifier</button><button type="button" onClick={() => { setError(""); if (position.source.type === "manual") setDeleting(position.source.asset); }} aria-label={`Supprimer ${position.name}`}>Supprimer</button></>
          : <button type="button" onClick={() => position.source.type === "holding" && onPortfolio(position.source.portfolio.id)}>Portefeuille →</button>}</div>
      </div>)}</div>
    </>}
    {editing && <AssetForm key={editing === "new" ? "new" : editing.id} asset={editing === "new" ? undefined : editing} store={store} onClose={() => setEditing(null)} />}
    {deleting && <div className="wealth-overlay"><div className="wealth-dialog" role="alertdialog" aria-modal="true" aria-label="Supprimer un actif"><h2>Supprimer cet actif ?</h2><p>« {deleting.name} » sera retiré de votre patrimoine.</p>{error && <p role="alert" className="wealth-error">{error}</p>}<div className="wealth-actions"><button type="button" disabled={busy} onClick={() => setDeleting(null)} autoFocus>Annuler</button><button type="button" className="wealth-primary" disabled={busy} onClick={() => void remove()}>{busy ? "Suppression…" : "Supprimer"}</button></div></div></div>}
  </section>;
}

function AssetForm({ asset, store, onClose }: { asset?: ManualAsset; store: WealthStore; onClose: () => void }) {
  const [name, setName] = useState(asset?.name ?? "Livret A");
  const [kind, setKind] = useState<ManualAssetKind>(asset?.kind ?? "livret_a");
  const [amount, setAmount] = useState(asset ? String(asset.value).replace(".", ",") : "");
  const [currency, setCurrency] = useState(asset?.currency ?? "EUR");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit() {
    if (busy) return;
    setBusy(true); setError("");
    try { await store.save({ name, kind, value: parseWealthAmount(amount), currency }, asset?.id); onClose(); }
    catch (err) { setError(err instanceof Error ? err.message : "Enregistrement impossible."); }
    finally { setBusy(false); }
  }
  return <div className="wealth-overlay"><form className="wealth-dialog" aria-busy={busy} role="dialog" aria-modal="true" aria-label={asset ? "Modifier un actif" : "Ajouter un actif"} onSubmit={event => { event.preventDefault(); void submit(); }}>
    <h2>{asset ? "Modifier un actif" : "Ajouter un actif"}</h2>
    <label>Type d’actif<select value={kind} onChange={event => { const next = event.currentTarget.value as ManualAssetKind; if (name === MANUAL_ASSET_KINDS[kind]) setName(MANUAL_ASSET_KINDS[next]); setKind(next); }}>{Object.entries(MANUAL_ASSET_KINDS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    <label>Nom<input value={name} maxLength={100} onChange={event => setName(event.currentTarget.value)} autoFocus required /></label>
    <label>Valeur actuelle<input value={amount} inputMode="decimal" placeholder="10 000,00" onChange={event => setAmount(event.currentTarget.value)} required /></label>
    <label>Devise<select value={currency} onChange={event => setCurrency(event.currentTarget.value)}>{SUPPORTED_CURRENCIES.map(code => <option key={code}>{code}</option>)}</select></label>
    <p className="wealth-explanation">Indiquez la valeur de votre part uniquement, sans les actifs déjà suivis dans vos portefeuilles.</p>
    {error && <p role="alert" className="wealth-error">{error}</p>}
    <div className="wealth-actions"><button type="button" disabled={busy} onClick={onClose}>Annuler</button><button type="submit" className="wealth-primary" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer"}</button></div>
  </form></div>;
}
