"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, SlidersHorizontal, TrendingUp, CalendarDays, Check, X, Pencil, Trash2 } from "lucide-react";
import { formatEuro, SIMULATION_MONTHS, simulationDateLabel, simulationHorizon, simulationMonth, simulationTargetLabel } from "@folioma/core";
import type { UserStock, EnrichedStock, CurrencyState, SimulationDraft } from "@folioma/shared-types";
import { useSimulation } from "@/lib/use-simulation";
import { SimulationChart } from "./SimulationChart";
import "./SimulationDashboard.css";

type Simulation = ReturnType<typeof useSimulation>;
interface Props {
  portfolioId: string;
  holdings: UserStock[];
  enrichedStocks: EnrichedStock[];
  currency: CurrencyState;
  loading: boolean;
  onClose?: () => void;
}

function NumberField({ field, label, suffix, sim }: { field: keyof SimulationDraft; label: string; suffix: string; sim: Simulation }) {
  const error = sim.errors[field];
  return <div className="sim-field">
    <label htmlFor={`sim-${field}`}>{label}</label>
    <div className={`sim-input-wrap ${error ? "sim-input-invalid" : ""}`}>
      <input id={`sim-${field}`} name={field} type="text" inputMode="decimal" value={sim.draft[field]}
        onChange={event => sim.change(field, event.currentTarget.value)} aria-invalid={!!error}
        aria-describedby={error ? `sim-${field}-error` : undefined} autoComplete="off" placeholder={field.startsWith("targetAmount") ? "Facultatif" : undefined} />
      <span>{suffix}</span>
    </div>
    {error && <small id={`sim-${field}-error`} className="sim-error">{error}</small>}
  </div>;
}

function ContributionEditor({ sim }: { sim: Simulation }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const element = dialog.current;
    element?.showModal();
    return () => { element?.close(); opener?.focus(); };
  }, []);
  return <dialog className="sim-dialog" aria-labelledby="sim-contribution-title" ref={dialog} onCancel={event => { event.preventDefault(); sim.closeEditor(); }}>
    <form onSubmit={event => { event.preventDefault(); void sim.saveContribution(); }}>
      <div className="sim-panel-heading"><h3 id="sim-contribution-title">Versement de {simulationDateLabel(sim.editingMonth!)}</h3>
        <button type="button" className="sim-icon-button" aria-label="Fermer" onClick={sim.closeEditor} disabled={sim.contributionBusy}><X size={18} /></button></div>
      <p className="sim-muted">Renseignez les montants réellement investis, en euros.</p>
      <label className="sim-field">Bourse (€)<input autoFocus inputMode="decimal" value={sim.editStocks} onChange={event => sim.setEditStocks(event.currentTarget.value)} /></label>
      <label className="sim-field">Crypto (€)<input inputMode="decimal" value={sim.editCrypto} onChange={event => sim.setEditCrypto(event.currentTarget.value)} /></label>
      {sim.editError && <p className="sim-error" role="alert">{sim.editError}</p>}
      <div className="sim-dialog-actions"><button type="button" className="sim-secondary" onClick={sim.closeEditor} disabled={sim.contributionBusy}>Annuler</button>
        <button className="sim-primary" disabled={sim.contributionBusy}>{sim.contributionBusy ? "Enregistrement…" : "Enregistrer"}</button></div>
    </form>
  </dialog>;
}

export function SimulationView({ portfolioId, holdings, enrichedStocks, currency, loading, onClose }: Props) {
  const sim = useSimulation(portfolioId, holdings, enrichedStocks, currency, loading);
  const [tab, setTab] = useState<"projection" | "versements">("projection");
  const [details, setDetails] = useState(false);
  const result = sim.result;
  const selectedYear = Number(sim.draft.targetDate.slice(0, 4));
  const years = [...new Set([...Array.from({ length: 31 }, (_, index) => new Date().getFullYear() + index), selectedYear].filter(Number.isFinite))].sort((a, b) => a - b);
  const monthly = sim.goal ? sim.goal.monthlyContributionStocks + sim.goal.monthlyContributionCrypto : null;
  const saveStatus = sim.saving ? "Enregistrement en cours…" : sim.dirty ? "Modifications non enregistrées" : sim.saved ? "Simulation enregistrée" : "Paramètres enregistrés";
  const unavailable = sim.projectionError || sim.capital.notice || "Corrigez les champs indiqués pour afficher la projection.";

  return <div className="sim-dashboard"><div className="sim-content">
    <header className="sim-header">
      <div><span className="sim-eyebrow">VOTRE AVENIR FINANCIER</span><h2>Simulation de capital</h2><p>Explorez l’évolution de votre portefeuille selon vos hypothèses.</p></div>
      <div className="sim-header-actions"><span className="sim-currency">Simulation en EUR</span>{onClose && <button className="sim-icon-button" onClick={onClose} aria-label="Fermer la simulation"><X size={20} /></button>}</div>
    </header>
    <div className="sim-tabs" role="tablist" aria-label="Simulation">
      {(["projection", "versements"] as const).map(value => <button key={value} type="button" role="tab" id={`sim-tab-${value}`} aria-selected={tab === value} aria-controls={`sim-panel-${value}`} tabIndex={tab === value ? 0 : -1}
        onKeyDown={event => { if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) { event.preventDefault(); const next = event.key === "Home" ? "projection" : event.key === "End" ? "versements" : value === "projection" ? "versements" : "projection"; setTab(next); document.getElementById(`sim-tab-${next}`)?.focus(); } }}
        onClick={() => setTab(value)}>{value === "projection" ? <TrendingUp size={16} /> : <CalendarDays size={16} />}{value === "projection" ? "Projection" : "Versements"}</button>)}
    </div>

    {sim.loading ? <div className="sim-state" role="status">Chargement de votre simulation…</div> : sim.loadError ?
      <div className="sim-state" role="alert"><strong>{sim.loadError}</strong><button className="sim-secondary" onClick={sim.retry}>Réessayer</button></div> :
      tab === "projection" ? <div className="sim-layout" role="tabpanel" id="sim-panel-projection" aria-labelledby="sim-tab-projection">
        <div className="sim-results">
          <section className="sim-hero">
            <div className="sim-hero-top"><span>Capital estimé en {simulationDateLabel(sim.draft.targetDate)}</span><span className="sim-hero-icon"><ArrowUpRight size={22} /></span></div>
            <div className="sim-amount">{result ? formatEuro(result.finalAmount) : "—"}</div>
            <p>{result && monthly !== null ? <>Avec <strong>{formatEuro(monthly)} par mois</strong> pendant <strong>{result.months} mois</strong>.</> : unavailable}</p>
            {result && <div className="sim-equation">
              <div><span>Capital actuel</span><strong>{formatEuro(result.initialCapital)}</strong></div><span className="sim-plus">+</span>
              <div><span>Versements à venir</span><strong>{formatEuro(result.futureContributions)}</strong></div><span className="sim-plus">+</span>
              <div><span>Gains estimés</span><strong className={result.totalGains < 0 ? "sim-negative" : "sim-positive"}>{formatEuro(result.totalGains)}</strong></div>
            </div>}
          </section>
          <section className="sim-panel sim-chart-panel">
            <div className="sim-panel-heading"><div><h3>Évolution du capital</h3><p>Le temps et vos versements, mois après mois.</p></div>
              <label className="sim-toggle"><input type="checkbox" checked={details} onChange={event => setDetails(event.currentTarget.checked)} />Détail Bourse / Crypto</label></div>
            <div className="sim-legend"><span><i className="sim-line sim-line-total" />Capital estimé</span><span><i className="sim-line sim-line-invested" />Capital actuel + versements</span>
              {details && <><span><i className="sim-line sim-line-stocks" />Bourse</span><span><i className="sim-line sim-line-crypto" />Crypto</span></>}</div>
            {result ? <SimulationChart result={result} details={details} /> : <div className="sim-chart-empty" role="status">{unavailable}</div>}
            <p className="sim-chart-caption">L’écart entre les deux courbes correspond aux gains ou pertes estimés.</p>
          </section>
          {result && <div className="sim-breakdown">
            {([{ name: "Bourse", color: "sim-stocks", value: result.finalStocks, current: sim.capital.stocks, target: sim.goal?.targetAmountStocks }, { name: "Crypto", color: "sim-crypto", value: result.finalCrypto, current: sim.capital.crypto, target: sim.goal?.targetAmountCrypto }]).map(item =>
              <section className={`sim-panel ${item.color}`} key={item.name}><div className="sim-category"><i />{item.name}<span>à l’horizon choisi</span></div>
                <strong className="sim-category-amount">{formatEuro(item.value)}</strong><p className="sim-muted">Aujourd’hui : {formatEuro(item.current)}</p>
                {item.target !== undefined && <p className="sim-target">Objectif : {formatEuro(item.target)}<span>{simulationTargetLabel(item.value, item.target)}</span></p>}</section>)}
          </div>}
          {result && sim.capital.notice && <p className="sim-notice" role="status">{sim.capital.notice}</p>}
          <p className="sim-footnote">Estimation fondée sur vos hypothèses, hors frais, fiscalité et inflation. Les taux annuels sont divisés par 12 ; les versements sont ajoutés en fin de mois. Les rendements futurs ne sont pas garantis.</p>
        </div>
        <aside className="sim-panel sim-assumptions" aria-label="Hypothèses de simulation">
          <div className="sim-panel-heading"><h3><SlidersHorizontal size={17} />Vos hypothèses</h3></div>
          <p className="sim-muted">La projection s’actualise à chaque modification.</p>
          <form onSubmit={event => { event.preventDefault(); void sim.save(); }} noValidate>
            <fieldset><legend><span>01</span>Horizon</legend>
              <div className="sim-presets">{[5, 10, 20].map(year => <button key={year} type="button" aria-pressed={sim.draft.targetDate === simulationHorizon(year)} onClick={() => sim.change("targetDate", simulationHorizon(year))}>{year} ans</button>)}</div>
              <div className="sim-date-fields"><label><span>Mois</span><select aria-invalid={!!sim.errors.targetDate} value={Number(sim.draft.targetDate.slice(5, 7))} onChange={event => sim.change("targetDate", `${sim.draft.targetDate.slice(0, 4)}-${event.currentTarget.value.padStart(2, "0")}`)}>{SIMULATION_MONTHS.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}</select></label>
                <label><span>Année</span><select aria-invalid={!!sim.errors.targetDate} value={selectedYear} onChange={event => sim.change("targetDate", `${event.currentTarget.value}-${sim.draft.targetDate.slice(5, 7)}`)}>{years.map(year => <option key={year} value={year}>{year}</option>)}</select></label></div>
              {sim.errors.targetDate && <p className="sim-error">{sim.errors.targetDate}</p>}
            </fieldset>
            <fieldset><legend><span>02</span>Versements mensuels</legend><div className="sim-fields-row"><NumberField field="monthlyContributionStocks" label="Bourse" suffix="€" sim={sim} /><NumberField field="monthlyContributionCrypto" label="Crypto" suffix="€" sim={sim} /></div><p className="sim-field-note">Montants ajoutés chaque mois au capital actuel.</p></fieldset>
            <fieldset><legend><span>03</span>Rendements annuels supposés</legend><div className="sim-fields-row"><NumberField field="annualRateOverrideStocks" label="Bourse" suffix="%" sim={sim} /><NumberField field="annualRateOverrideCrypto" label="Crypto" suffix="%" sim={sim} /></div><p className="sim-field-note">Hypothèses modifiables, indépendantes de votre performance passée.</p></fieldset>
            <details className="sim-optional"><summary>Objectifs facultatifs</summary><p className="sim-field-note">Comparez le capital estimé à vos objectifs.</p><NumberField field="targetAmountStocks" label="Objectif Bourse" suffix="€" sim={sim} /><NumberField field="targetAmountCrypto" label="Objectif Crypto" suffix="€" sim={sim} /></details>
            <div className="sim-save"><button className="sim-primary" disabled={!sim.canSave}>{sim.saving ? "Enregistrement…" : "Enregistrer la simulation"}</button>
              <p className="sim-save-status" role="status">{!sim.dirty && <Check size={13} />}{saveStatus}</p>{sim.saveError && <p className="sim-error" role="alert">{sim.saveError}</p>}</div>
          </form>
        </aside>
      </div> : <section className="sim-panel sim-contributions" role="tabpanel" id="sim-panel-versements" aria-labelledby="sim-tab-versements">
        <div className="sim-panel-heading"><div><h3>Suivi des versements</h3><p>Vos montants réellement investis, mois par mois.</p></div><span className="sim-currency">{sim.monthlyTarget > 0 ? `Objectif enregistré : ${formatEuro(sim.monthlyTarget)} / mois` : "Aucun objectif mensuel enregistré"}</span></div>
        {sim.contributionError && <div className="sim-notice" role="alert">{sim.contributionError} <button className="sim-secondary" onClick={sim.retryContributions}>Réessayer</button></div>}
        {sim.contributionsLoading ? <p className="sim-state" role="status">Chargement des versements…</p> : sim.months.map((month, index) => {
          const record = sim.byMonth.get(month);
          const total = (record?.amountStocks ?? 0) + (record?.amountCrypto ?? 0);
          const status = !record ? "Non saisi" : sim.monthlyTarget === 0 ? "Enregistré" : total >= sim.monthlyTarget ? "Objectif atteint" : "Objectif non atteint";
          return <div key={month}>{(index === 0 || month.slice(0, 4) !== sim.months[index - 1]!.slice(0, 4)) && <h4 className="sim-year">{month.slice(0, 4)}</h4>}
            <div className="sim-contribution-row"><div className="sim-month"><strong>{simulationDateLabel(month)}</strong>{month === simulationMonth() && <small>Ce mois</small>}</div>
              <div className="sim-contribution-values">{record ? <><span>Bourse <b>{formatEuro(record.amountStocks)}</b></span><span>Crypto <b>{formatEuro(record.amountCrypto)}</b></span></> : <span>Aucun montant renseigné</span>}</div>
              <span className={`sim-status ${record && sim.monthlyTarget > 0 && total >= sim.monthlyTarget ? "sim-positive" : ""}`}>{status}</span>
              <div className="sim-row-actions"><button className="sim-icon-button" onClick={() => sim.editContribution(month)} disabled={sim.contributionBusy} aria-label={`Modifier le versement de ${simulationDateLabel(month)}`} title="Modifier"><Pencil size={16} /></button>
                <button className="sim-icon-button" onClick={() => void sim.deleteContribution(month)} disabled={sim.contributionBusy} aria-label={`${record ? "Supprimer le versement de" : "Ignorer"} ${simulationDateLabel(month)}`} title={record ? "Supprimer le versement" : "Ignorer ce mois"}><Trash2 size={16} /></button></div>
            </div></div>;
        })}
      </section>}
    {sim.editingMonth && <ContributionEditor key={sim.editingMonth} sim={sim} />}
  </div></div>;
}
