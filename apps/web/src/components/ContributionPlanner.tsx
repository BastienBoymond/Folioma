"use client";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { ArrowRight, Target } from "lucide-react";
import { createContributionPlanner, contributionPreview, currentContributionTargets, formatEuro, CONTRIBUTION_METHOD } from "@folioma/core";
import type { ContributionPlannerProps } from "@folioma/shared-types";
import { AnalysisHeader } from "./AnalysisHeader";
import "./ContributionPlanner.css";

const percent = (value: number) => `${value.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;
const quantity = (value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 8 });

export function ContributionPlanner(props: ContributionPlannerProps) {
  const store = useMemo(() => createContributionPlanner(props), [props.scopeKey, props.premium]);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  useEffect(() => { void store.refresh(); return () => store.dispose(); }, [store]);
  const { context, draft } = state;
  const preview = context && draft ? contributionPreview(context, draft) : null;
  const result = preview?.result;
  const [editTargets, setEditTargets] = useState(false);
  return <section className="cp-view" aria-labelledby="cp-title">
    <AnalysisHeader id="cp-title" title="Prochain versement" description="Définissez votre budget et vos objectifs pour estimer les achats à prévoir." refresh={props.premium ? () => void store.refresh() : undefined} loading={state.status === "loading" || state.saving} />
    {!props.premium && <div className="cp-demo"><div><strong>Essayez avec un portefeuille fictif</strong><p>Modifiez le budget et les objectifs de cet exemple. Premium utilise vos propres placements.</p></div><button className="cp-primary" onClick={props.onUpgrade}>Découvrir Premium · 4,99 €/mois</button></div>}
    {state.status === "loading" && <p className="cp-state" role="status">Chargement des placements et des cours…</p>}
    {state.error && <div className="cp-notice" role="alert"><p>{state.error}</p>{state.status === "error" && <button className="cp-secondary" onClick={() => void store.refresh()}>Réessayer</button>}{state.status === "forbidden" && <button className="cp-primary" onClick={props.onUpgrade}>Voir mon abonnement</button>}</div>}
    {state.status === "ready" && context && draft && preview && <>
      <p className="cp-scope">{context.portfolioName}<span>EUR · Simulation, aucun ordre passé</span></p>
      {context.notices.map(message => <p className="cp-notice" role="status" key={message}>{message}</p>)}
      {!context.positions.length ? <p className="cp-state">Ajoutez d’abord un placement à ce portefeuille pour préparer un versement.</p> : <div className="cp-layout">
        <div className="cp-settings">
          <section className="cp-panel"><h3>Votre budget</h3><label htmlFor="cp-budget">Montant à investir (€)</label><input className="cp-budget" id="cp-budget" inputMode="decimal" autoComplete="off" placeholder="300" value={draft.budget} onChange={event => store.budget(event.target.value)} />
            <label className="cp-checkbox"><input type="checkbox" checked={draft.fractionalShares} onChange={event => store.fractional(event.target.checked)} />Autoriser les fractions d’actions et d’ETF</label><p className="cp-help">Activez cette option si votre courtier le permet. Les cryptos utilisent toujours des fractions.</p></section>
          <section className="cp-panel"><h3>Votre répartition cible</h3><p className="cp-help">Conservez vos proportions ou définissez vos objectifs.</p>
            <div className="cp-choices"><button className="cp-link" disabled={!currentContributionTargets(context.positions)} onClick={() => { store.useCurrent(); setEditTargets(false); }}>Reprendre la répartition actuelle</button><button className="cp-link" aria-expanded={editTargets} onClick={() => setEditTargets(value => !value)}>{editTargets ? "Masquer les pourcentages" : "Définir mes pourcentages"}</button></div>
            {editTargets && <><p className="cp-help">Le total doit atteindre 100 %. Une cible à 0 % ne déclenche aucune vente.</p><div className="cp-targets">{context.positions.map(position => <div className="cp-target" key={position.key}><label htmlFor={`cp-target-${position.key}`}><strong>{position.name}</strong><small>{position.priceEur === null ? "Cours ou conversion indisponible" : `${formatEuro(position.shares * position.priceEur)} actuellement`}</small>{position.stale && <small>Dernier cours connu{position.quoteDate ? ` · ${position.quoteDate}` : ""}</small>}</label>
              <div className="cp-percent-input"><input id={`cp-target-${position.key}`} aria-label={`Objectif de ${position.name} (%)`} inputMode="decimal" autoComplete="off" placeholder="0" value={draft.targets[position.key] ?? ""} onChange={event => store.target(position.key, event.target.value)} /><span>%</span></div></div>)}</div>
            <div className="cp-total"><span>Total des objectifs</span><strong>{Number.isFinite(preview.totalPercent) ? percent(preview.totalPercent) : "—"} / 100 %</strong></div></>}
          </section>
        </div>
        <section className="cp-results" aria-label="Aperçu du versement"><div className="cp-result-heading"><Target size={20} /><h3>Les achats à prévoir</h3></div>
          {preview.guidance && <p className="cp-notice" role="status">{preview.guidance}</p>}
          {result ? <>
            <div className="cp-hero"><span>À répartir entre vos placements</span><strong>{formatEuro(result.invested)}</strong><p>Sur {formatEuro(preview.settings.budget)} de versement · {formatEuro(result.remainingCash)} restent disponibles</p></div>
            <div className="cp-metrics"><div><span>Valeur après versement</span><strong>{formatEuro(result.afterValue)}</strong></div><div><span>Solde en liquidités</span><strong>{formatEuro(result.remainingCash)}</strong></div></div>
            <div className="cp-result-rows">{result.rows.map(row => <article className="cp-result-row" key={row.key} aria-label={`Résultat pour ${row.name}`}><div className="cp-row-heading"><strong>{row.name}</strong><span>Cible : {percent(row.targetPercent)}</span></div>
              <p className="cp-buy">{row.buyShares > 0 ? <><strong>+ {quantity(row.buyShares)} {row.assetType === "crypto" ? "unités" : "parts"}</strong><span>{formatEuro(row.buyValue)} estimés</span></> : <span>Aucun achat prévu avec ce budget.</span>}</p>
              <details className="cp-row-details"><summary>Voir l’effet sur ma répartition</summary>
              <div className="cp-before-after"><div><span>Avant</span><strong>{percent(row.beforePercent)}</strong><small>{formatEuro(row.beforeValue)}</small></div><ArrowRight size={18} aria-hidden="true" /><div><span>Après</span><strong>{percent(row.afterPercent)}</strong><small>{formatEuro(row.afterValue)}</small></div></div>
              <div className="cp-comparison" aria-hidden="true"><div style={{ width: `${row.beforePercent}%` }} /><div style={{ width: `${row.afterPercent}%` }} /><i style={{ left: `${row.targetPercent}%` }} /></div>
              </details>
              {row.quoteDate && <small className="cp-help">{row.stale ? "Dernier cours connu" : "Cours utilisé"} : {row.quoteDate}</small>}
            </article>)}</div>
            <p className="cp-cash">Liquidités après versement : <strong>{formatEuro(result.remainingCash)} ({percent(result.cashPercent)})</strong>. Ce solde est inclus dans les pourcentages ci-dessus.</p>
          </> : <div className="cp-placeholder"><Target size={36} /><p>Votre liste d’achats apparaîtra ici dès que le montant et la répartition sont renseignés.</p></div>}
          <details className="cp-method"><summary>Comprendre le calcul</summary><p>{CONTRIBUTION_METHOD}</p><p>La répartition cible peut rester hors d’atteinte avec ce seul versement. Les objectifs sont ceux que vous avez choisis.</p></details>
          <p className="cp-help">Simulation uniquement : aucun achat ni versement n’est exécuté. Les quantités et montants seront à vérifier auprès de votre courtier.</p>
        </section>
      </div>}
      {props.premium && context.positions.length > 0 && <div className="cp-savebar"><button className="cp-primary cp-save" disabled={!preview.canSave || state.saving} onClick={() => void store.save()}>{state.saving ? "Enregistrement…" : "Enregistrer mon plan"}</button><p className="cp-help" role="status">{state.saved ? "Plan enregistré pour vos prochains versements." : state.dirty ? "Modifications non enregistrées." : context.settings ? "Paramètres enregistrés." : "Vos objectifs sont à définir."}</p></div>}
    </>}
  </section>;
}
