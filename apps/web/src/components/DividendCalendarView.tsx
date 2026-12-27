"use client";

import { useState, useEffect } from "react";
import type { CurrencyState, DividendDashboard } from "@folioma/shared-types";
import {
  summarizeDividendDashboard, DIVIDEND_MONTHS, DIVIDEND_STATUSES, DIVIDEND_STATUS_LABELS,
  dividendDateLabel, formatCurrency, dividendCompaniesForMonth,
  distributionEntryDetails, shareDistributionCoverageLabel, DISTRIBUTION_EXPLANATION,
  distributionDate, distributionCoverage, shareDistributionApplicabilityLabel,
} from "@folioma/core";
import { api } from "@/lib/api";
import "./DividendDashboard.css";

interface Props {
  portfolioId: string;
  currency: CurrencyState;
  compact?: boolean;
  refreshKey?: string;
  onClose?: () => void;
}

export function DividendCalendarView(props: Props) {
  return <DividendCalendarLoader key={`${props.portfolioId}:${props.refreshKey ?? ""}`} {...props} />;
}

function DividendCalendarLoader({ portfolioId, currency, compact, onClose }: Props) {
  const [data, setData] = useState<DividendDashboard | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(false);
    api.getDividendDashboard(portfolioId).then(result => {
      if (!cancelled) setData(result);
    }).catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [portfolioId, attempt]);
  if (error) return <div className="dd-state" role="alert"><p>Impossible de charger les distributions.</p>
    <button className="dd-button" onClick={() => setAttempt(value => value + 1)}>Réessayer</button></div>;
  if (!data) return <div className="dd-state" role="status"><span className="dd-spinner" />Chargement des distributions…</div>;
  return <DividendDashboardContent data={data} currency={currency} compact={compact} onClose={onClose} />;
}

interface ContentProps { data: DividendDashboard; currency: CurrencyState; compact?: boolean; onClose?: () => void }
export function DividendDashboardContent({ data, currency, compact = false, onClose }: ContentProps) {
  const [selectedYear, setYear] = useState(data.currentYear);
  const [month, setMonth] = useState<number | null>(null);
  const [showMonthly, setShowMonthly] = useState(false);
  const year = data.years.includes(selectedYear) ? selectedYear : data.currentYear;
  const summaries = summarizeDividendDashboard(data, currency.displayCurrency, currency.rates ?? {}, currency.status === "fresh");
  const summary = summaries.find(item => item.year === year)!;
  const fmt = (amount: number) => formatCurrency(amount, currency.displayCurrency);
  const chooseYear = (value: number) => { setYear(value); setMonth(null); };
  const shareNotice = shareDistributionCoverageLabel(data, year);
  const applicabilityNote = shareDistributionApplicabilityLabel(data);
  const latest = [...data.coverage, ...(distributionCoverage(data) ?? [])].map(item => item.updatedAt).filter((date): date is string => date !== null).sort()[0];
  const converted = summaries.flatMap(item => item.entries);
  const upcoming = converted.filter(entry => distributionDate(entry) > data.asOf).slice(0, 3);
  const needsFx = converted.some(entry => entry.currency !== null && entry.currency !== currency.displayCurrency);
  const missingFx = converted.some(entry => entry.displayAmount === null);
  const visibleEntries = summary.entries.filter(entry => month === null || Number(distributionDate(entry).slice(5, 7)) === month);
  const companies = dividendCompaniesForMonth(summary, month);
  const maxMonth = Math.max(1, ...summary.months.map(item => item.total));
  const maxYear = Math.max(1, ...summaries.map(item => item.total));
  const change = summary.changePercent;
  const countLabel = `${summary.payerCount} entreprise${summary.payerCount > 1 ? "s" : ""}`;
  const amount = summary.available ? fmt(summary.total) : "—";

  if (compact) {
    const current = summaries.find(item => item.year === data.currentYear)!;
    return <div className="dd-widget">
      <div className="dd-widget-total"><span>Distributions estimées · {data.currentYear}</span>
        <strong>{current.available ? fmt(current.total) : "—"}</strong></div>
      <p className="dd-muted">Espèces : {current.cashAvailable ? fmt(current.cashTotal) : "—"} · Actions et rompus : {current.shareAvailable ? fmt(current.shareTotal) : "—"}</p>
      <p className="dd-muted">Actions valorisées au cours actuel, sans encaissement. Cet indicateur ne mesure pas la performance. {shareDistributionCoverageLabel(data, data.currentYear)}</p>
      {applicabilityNote && <p className="dd-muted">{applicabilityNote}</p>}
      <p className="dd-muted">Positions actuelles{!current.complete ? " · données partielles" : ""}{needsFx && currency.status !== "fresh" ? " · taux indicatifs" : ""}</p>
      {upcoming.length === 0 && <p className="dd-muted">Aucune distribution à venir connue.</p>}
      {upcoming.map(entry => {
        const details = distributionEntryDetails(entry, currency.displayCurrency);
        return <div className="dd-widget-entry" key={entry.id}>
          <div><strong>{entry.name}</strong><span>{details.type}</span>{details.recipient && <span>{details.recipient}</span>}<span>{details.dateLabel} : {entry.status === "forecast" ? "≈ " : ""}{dividendDateLabel(distributionDate(entry))} · {DIVIDEND_STATUS_LABELS[entry.status]}</span></div>
          <b>{entry.displayAmount !== null ? fmt(entry.displayAmount) : "—"}</b>
        </div>;
      })}
    </div>;
  }

  return <div className="dd-dashboard">
    <div className="dd-container">
      <header className="dd-header">
        <div><div className="dd-eyebrow">DISTRIBUTIONS DU PORTEFEUILLE</div><h2>Dividendes et actions gratuites</h2>
          <p className="dd-muted">Estimation brute basée sur vos positions actuelles.</p></div>
        <div className="dd-year-control">
          <button className="dd-button dd-arrow" aria-label="Année précédente" disabled={year === data.years[0]} onClick={() => chooseYear(year - 1)}>‹</button>
          <label className="dd-sr-only" htmlFor="dividend-year">Année des dividendes</label>
          <select id="dividend-year" value={year} onChange={event => chooseYear(Number(event.currentTarget.value))}>
            {data.years.map(value => <option key={value} value={value}>{value}{value > data.currentYear ? " · prévision" : ""}</option>)}
          </select>
          <button className="dd-button dd-arrow" aria-label="Année suivante" disabled={year === data.years.at(-1)} onClick={() => chooseYear(year + 1)}>›</button>
          {onClose && <button className="dd-button dd-arrow" aria-label="Fermer les dividendes" onClick={onClose}>×</button>}
        </div>
      </header>

      {data.coverage.length === 0 && <p className="dd-fx-note">Aucune position en actions dans ce portefeuille.</p>}
      {!summary.complete && <div className="dd-notice" role="status"><strong>{summary.available ? "Estimation partielle" : "Données indisponibles"}</strong>
        <span>{summary.available ? "Certaines données ou prévisions manquent. Les totaux incluent uniquement les montants connus." : "Les sources ne permettent pas encore de calculer les distributions de ce portefeuille."}</span>
        {data.coverage.filter(item => item.status !== "complete" || (year >= data.currentYear && (!item.forecastSupported || item.announcementsAvailable === false))).map(item => item.name).join(", ") &&
          <span>{data.coverage.filter(item => item.status !== "complete" || (year >= data.currentYear && (!item.forecastSupported || item.announcementsAvailable === false))).map(item => item.name).join(", ")}</span>}
      </div>}
      {shareNotice && <p className="dd-fx-note" role="status">{shareNotice}</p>}
      {applicabilityNote && <p className="dd-fx-note">{applicabilityNote}</p>}
      {needsFx && currency.status !== "fresh" && <p className="dd-fx-note">Conversion indicative : taux de change {currency.status === "loading" ? "en cours de chargement" : currency.status === "stale" ? "anciens" : "indisponibles"}.</p>}
      {missingFx && <p className="dd-fx-note">Certaines valorisations ou conversions sont indisponibles. Les événements restent visibles et leurs montants sont exclus des totaux.</p>}

      <section className="dd-stats" aria-label="Statistiques annuelles">
        <div className="dd-stat dd-stat-primary"><span>Distributions annuelles estimées</span><strong>{amount}</strong><small>Espèces : {summary.cashAvailable ? fmt(summary.cashTotal) : "—"}<br />Actions et rompus : {summary.shareAvailable ? fmt(summary.shareTotal) : "—"}</small><small>{year} · brut{!summary.complete ? " · partiel" : ""}</small></div>
        <div className="dd-stat"><span>Équivalent mensuel</span><strong>{summary.available ? fmt(summary.monthlyAverage) : "—"}</strong><small>Distributions annuelles ÷ 12 mois</small></div>
        <div className="dd-stat"><span>Évolution annuelle</span><strong className={change === null ? "" : change >= 0 ? "dd-positive" : "dd-negative"}>{change === null ? "—" : `${change >= 0 ? "+" : ""}${change.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`}</strong>
          <small>{change === null ? "Comparaison indisponible" : `Par rapport à ${year - 1} · à positions constantes`}</small></div>
        <div className="dd-stat"><span>Positions distributrices</span><strong>{summary.available || summary.payerCount > 0 ? summary.payerCount : "—"}</strong><small>{countLabel} avec distributions connues</small></div>
      </section>

      <section className="dd-panel dd-month-panel" aria-label={`Dividendes mensuels ${year}`}>
        <div className="dd-panel-heading"><div><h3>Votre année en un regard <span>{year}</span></h3><p>Par mois de détachement ou d’attribution</p></div>
          <div className="dd-legend">{DIVIDEND_STATUSES.map(status => <span key={status}><i className={`dd-swatch dd-${status}`} />{DIVIDEND_STATUS_LABELS[status]}</span>)}</div>
        </div>
        <div className="dd-month-chart" tabIndex={0} role="region" aria-label="Calendrier mensuel des distributions">{summary.months.map(item => <button type="button" key={item.month}
          className={`dd-month ${month === item.month ? "dd-selected" : ""}`} aria-pressed={month === item.month}
          aria-label={`${DIVIDEND_MONTHS[item.month - 1]} ${year} : ${summary.available ? fmt(item.total) : "données indisponibles"}${!summary.complete ? ", données partielles" : ""}`}
          title={`${DIVIDEND_MONTHS[item.month - 1]} : ${fmt(item.total)}\nEspèces : ${fmt(item.cashTotal)}\nActions et rompus : ${fmt(item.shareTotal)}\n${DIVIDEND_STATUSES.map(status => `${DIVIDEND_STATUS_LABELS[status]} : ${fmt(item.amounts[status])}`).join("\n")}`}
          onClick={() => setMonth(month === item.month ? null : item.month)}>
          <span className="dd-month-amount">{summary.available ? fmt(item.total) : "—"}</span>
          <span className="dd-bar-area"><span className="dd-bar-stack" style={{ height: `${item.total / maxMonth * 100}%` }}>
            {DIVIDEND_STATUSES.map(status => item.amounts[status] > 0 && <span key={status} className={`dd-segment dd-${status}`} style={{ height: `${item.amounts[status] / item.total * 100}%` }} />)}
          </span></span>
          <span className="dd-month-name">{DIVIDEND_MONTHS[item.month - 1].slice(0, item.month === 6 || item.month === 7 ? 4 : 3)}</span>
        </button>)}</div>
        <p className="dd-chart-hint">Sélectionnez un mois pour voir le détail.{summary.entries.length === 0 ? " Aucune distribution connue pour cette année." : ""}</p>
      </section>

      <div className="dd-breakdowns">
        <section className="dd-panel"><div className="dd-panel-heading"><div><h3>D’une année à l’autre</h3><p>Mêmes positions, distributions comparées</p></div></div>
          <div className="dd-year-bars">{summaries.map(item => <button key={item.year} className={`dd-year-row ${item.year === year ? "dd-active-year" : ""}`} onClick={() => chooseYear(item.year)} aria-pressed={item.year === year}>
            <span className="dd-year-label">{item.year}<small>{item.year > data.currentYear ? "Prévision" : item.year === data.currentYear ? "En cours" : "Historique"}</small></span>
            <span className="dd-year-track"><span style={{ width: `${item.total / maxYear * 100}%` }} className={item.year >= data.currentYear ? "dd-forecast" : "dd-historical"} /></span>
            <span className="dd-year-amount">{item.available ? fmt(item.total) : "—"}{!item.complete && <small>Partiel</small>}</span>
          </button>)}</div>
        </section>
        <section className="dd-panel"><div className="dd-panel-heading"><div><h3>Vos distributions par entreprise</h3><p>Contribution par entreprise · {month === null ? year : `${DIVIDEND_MONTHS[month - 1]} ${year}`}</p></div><div className="dd-company-tools"><span className="dd-count">{companies.length}</span><button className="dd-button" aria-expanded={showMonthly} aria-controls="dividend-company-months" onClick={() => setShowMonthly(!showMonthly)}>Par mois</button></div></div>
          {companies.length === 0 && <p className="dd-empty">Aucune distribution connue pour {month === null ? "cette année" : "ce mois"}.</p>}
          <div className="dd-companies">{companies.map(company => <div className="dd-company" key={company.code}>
            <div className="dd-company-line"><strong title={company.name}>{company.name}</strong><b>{fmt(company.total)}</b><span>{company.contribution.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %</span></div>
            <div className="dd-company-track"><span style={{ width: `${company.contribution}%` }} /></div>
          </div>)}</div>
        </section>
      </div>

      {showMonthly && <section className="dd-panel dd-matrix-panel" id="dividend-company-months" aria-label="Distributions par entreprise et par mois">
        <div className="dd-panel-heading"><div><h3>Distributions par entreprise et par mois</h3><p>{year} · montants bruts estimés{!summary.complete ? " · données partielles" : ""}</p></div></div>
        <div className="dd-table-scroll" tabIndex={0} role="region" aria-label="Tableau des distributions"><table className="dd-table dd-matrix"><thead><tr><th>Entreprise</th>{DIVIDEND_MONTHS.map(label => <th key={label}>{label.slice(0, 4)}</th>)}<th>Total annuel</th></tr></thead>
          <tbody>{summary.companies.map(company => <tr key={company.code}><td><strong>{company.name}</strong></td>{company.monthlyAmounts.map((value, index) => <td key={index}>{fmt(value)}</td>)}<td className="dd-positive"><strong>{fmt(company.total)}</strong></td></tr>)}</tbody>
          <tfoot><tr><th>Total</th>{summary.months.map(item => <td key={item.month}>{summary.available ? fmt(item.total) : "—"}</td>)}<td className="dd-positive"><strong>{amount}</strong></td></tr></tfoot>
        </table></div>
        {summary.companies.length === 0 && <p className="dd-empty">Aucune distribution connue pour cette année.</p>}
      </section>}

      <section className="dd-panel dd-detail-panel" aria-label="Détail des distributions">
        <div className="dd-panel-heading"><div><h3>Détail des distributions</h3><p>{month === null ? year : `${DIVIDEND_MONTHS[month - 1]} ${year}`} · {visibleEntries.length} événement{visibleEntries.length > 1 ? "s" : ""}</p></div>
          <button className={`dd-button ${month === null ? "dd-button-active" : ""}`} onClick={() => setMonth(null)} aria-pressed={month === null}>Toute l’année</button></div>
        <div className="dd-table-scroll" tabIndex={0} role="region" aria-label="Tableau des distributions"><table className="dd-table"><thead><tr><th>Entreprise</th><th>Date</th><th>Par action / ratio</th><th>Quantité estimée</th><th>Distribution estimée</th><th>Statut</th></tr></thead>
          <tbody>{visibleEntries.map(entry => {
            const details = distributionEntryDetails(entry, currency.displayCurrency);
            return <tr key={entry.id}>
              <td><strong>{entry.name}</strong><small>{details.type}</small>{details.recipient && <small>{details.recipient}</small>}{entry.payDate && details.dateLabel !== "Attribution" && <small>{details.payment} : {dividendDateLabel(entry.payDate)}</small>}
                {entry.kind !== "cash" && entry.sources[0] && <small><a href={entry.sources[0]} target="_blank" rel="noopener noreferrer">{entry.status === "forecast" ? "Historique utilisé" : "Source de l’attribution"}</a></small>}</td>
              <td>{details.dateLabel} : {entry.status === "forecast" ? "≈ " : ""}{dividendDateLabel(distributionDate(entry))}</td>
              <td>{details.basis}<small>{details.note}</small></td>
              <td>{details.quantity}{entry.kind !== "cash" && <small>Sur {entry.shares.toLocaleString("fr-FR", { maximumFractionDigits: 6 })} titres actuels</small>}</td>
              <td className="dd-positive"><strong>{entry.displayAmount === null ? "—" : fmt(entry.displayAmount)}</strong></td>
              <td><span className={`dd-badge dd-badge-${entry.status}`} title={entry.status === "forecast" ? "Date et montant estimés : aucune annonce confirmée récupérée." : undefined}>{DIVIDEND_STATUS_LABELS[entry.status]}</span></td>
            </tr>;
          })}</tbody></table></div>
        {visibleEntries.length === 0 && <p className="dd-empty">Aucune distribution connue pour {month === null ? "cette année" : "ce mois"}.</p>}
      </section>
      <footer className="dd-footnote">{DISTRIBUTION_EXPLANATION}
        {needsFx && " Conversion aux taux de change actuels, sans reconstitution des taux historiques."}
        {latest && <span>Données au {dividendDateLabel(latest.slice(0, 10))}.</span>}</footer>
    </div>
  </div>;
}
