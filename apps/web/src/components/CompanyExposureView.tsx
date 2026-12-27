"use client";

import { useEffect, useMemo, useState } from "react";
import type { CompanyAnalysisProps } from "@folioma/shared-types";
import { exposureReading, buildCompanyExposure, compositionIsins, createCompositionStore, exposureCoverageItems, exposureFundExplanation, EXPOSURE_METHOD, EXPOSURE_PREMIUM_DESCRIPTION, filterCompanyExposures, formatExposurePercent as pct, formatCurrency } from "@folioma/core";
import { AnalysisHeader } from "./AnalysisHeader";
import "./CompanyExposure.css";

export function CompanyExposureView({ holdings, stocks, currency, assetFilter = "all", premium, loadCompositions, onUpgrade, loading }: CompanyAnalysisProps) {
  const store = useMemo(() => createCompositionStore(loadCompositions, { includeEstimates: true }), [loadCompositions]);
  const [state, setState] = useState(store.getSnapshot);
  const [query, setQuery] = useState("");
  const [overlaps, setOverlaps] = useState(false);
  const [limit, setLimit] = useState(20);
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
  const fmt = (value: number | null) => value === null ? "Indisponible" : formatCurrency(value, currency.displayCurrency);
  const retry = () => void store.refresh(isinKey ? isinKey.split(",") : []);

  if (!premium) return <section className="ce-view ce-paywall"><span className="ce-eyebrow">FOLIOMA PREMIUM</span><h2>Vos entreprises, au-delà des ETF</h2>
    <p>{EXPOSURE_PREMIUM_DESCRIPTION}</p><button type="button" className="ce-primary" onClick={onUpgrade}>Découvrir Premium</button></section>;

  return <section className="ce-view" aria-label="Exposition aux entreprises">
    <AnalysisHeader title="Entreprises" description="Vos actions et les entreprises détenues à travers vos ETF, réunies au même endroit." refresh={retry} loading={state.status === "loading"} />
    {(loading || state.status === "loading") && <p role="status">Chargement de l’analyse…</p>}
    {state.error && <div role="alert" className="ce-notice"><p>{state.error}</p><button type="button" onClick={retry}>Réessayer</button></div>}
    {state.status === "ready" && !loading && <>
      <section className="ce-coverage" aria-label="Couverture de l’analyse">
        <div className="ce-coverage-heading"><div><span className="ce-eyebrow">{reading.label}</span><h3><strong>{summary.companies.length}</strong><span>entreprises identifiées</span></h3><p>Sur {fmt(summary.totalValue)} de valeur connue.</p></div>
          {summary.funds.length > 0 && <a href="#ce-fund-coverage">{reading.missingFunds ? `${reading.missingFunds} ETF à détailler ↓` : "Voir les ETF et leurs sources ↓"}</a>}</div>
        <div className="ce-reading"><div><span>Reliés aux entreprises</span><strong>{fmt(summary.analysedValue)}</strong><small>dont {fmt(summary.coverage.estimatedValue)} estimés</small></div><div><span>Reste à détailler</span><strong>{fmt(summary.coverage.missingValue)}</strong><small>{summary.unvaluedCount ? `+ ${summary.unvaluedCount} ligne(s) sans valeur connue` : reading.incomplete ? "Données encore manquantes" : "Aucun montant connu à compléter"}</small></div><div><span>Hors analyse des entreprises</span><strong>{fmt(summary.coverage.otherValue)}</strong><small>Crypto, liquidités et autres actifs</small></div></div>
        <div className="ce-coverage-track" aria-hidden="true">{coverage.map(item => <span key={item.id} className={`ce-segment-${item.id}`} style={{ width: `${item.barWeight * 100}%` }} />)}</div>
        <details className="ce-coverage-details"><summary>Voir les pourcentages et la méthode</summary>

        <div className="ce-coverage-legend">{coverage.map(item => <div key={item.id} className={`ce-coverage-item ce-legend-${item.id}`}>
          <span>{item.label}</span><strong>{pct(item.weight)}</strong><small>{fmt(summary.totalValue === null ? null : item.value)}</small>
        </div>)}</div>
        {summary.coverage.estimatedValue > 0 && <p className="ce-caption">Estimations : calculées avec un ETF suivant le même indice.</p>}
        {summary.coverage.missingValue > 0 && <p className="ce-caption">Données manquantes : compositions incomplètes ou indisponibles, ou positions non classées.</p>}
        </details>
      </section>
      {summary.notices.length > 0 && <div className="ce-notice">{summary.notices.map(notice => <p key={notice}>{notice}</p>)}</div>}
      {summary.companies.length > 0 ? <section className="ce-companies" aria-label="Entreprises du portefeuille">
        <div className="ce-list-heading"><h3>Vos entreprises</h3><span>{companies.length} résultat{companies.length > 1 ? "s" : ""}</span></div>
        <div className="ce-controls"><label className="ce-search"><span>Rechercher une entreprise</span><input type="search" value={query} onChange={event => { setQuery(event.currentTarget.value); setLimit(20); }} placeholder="Rechercher une entreprise…" /></label>
          <label className="ce-check"><input type="checkbox" checked={overlaps} onChange={event => { setOverlaps(event.currentTarget.checked); setLimit(20); }} />Présentes dans plusieurs investissements</label></div>
        <p className="ce-caption" aria-live="polite">Classées par montant · Les pourcentages portent sur le portefeuille, même après filtrage.</p>
        <div className="ce-columns" aria-hidden="true"><span>Entreprise</span><span>Part du portefeuille</span><span>Montant</span><span>Détenue via</span></div>
        <ul className="ce-list">{companies.slice(0, limit).map(company => <li key={company.id}><details className="ce-company">
          <summary>
            <span className="ce-name"><strong>{company.name}</strong>{company.estimatedValue > 0 && <small className="ce-badge">Inclut une estimation</small>}</span>
            <span className="ce-weight"><b>{pct(company.weight)}</b><small className="ce-mobile-label">du portefeuille</small><span className="ce-track" aria-hidden="true"><span style={{ width: `${Math.min(100, (company.weight ?? 0) * 100)}%` }} /></span></span>
            <span className="ce-total"><strong>{fmt(company.value)}</strong></span>
            <span className="ce-origins">{company.contributions.length === 1 ? company.contributions[0].name : `${company.contributions.length} investissements`}<span aria-hidden="true" className="ce-chevron">⌄</span></span>
          </summary>
          <div className="ce-detail"><p>En direct : <strong>{fmt(company.directValue)}</strong> · Via les ETF : <strong>{fmt(company.fundValue)}</strong>{company.estimatedValue > 0 ? `, dont ${fmt(company.estimatedValue)} estimés` : ""}</p>
            {company.overlap && <p>Cette entreprise est présente dans plusieurs de vos investissements.</p>}
            {company.identity === "unresolved" && <p>Rapprochement non vérifié : ce titre peut aussi être présent sous une autre classe d’action ou dans vos détentions directes.</p>}
            <ul className="ce-contributions">{company.contributions.map(item => <li key={`${item.kind}:${item.investmentId}`}>
              <div className="ce-contribution-heading"><strong>{item.name}</strong>{item.estimate && <span className="ce-badge">Estimation</span>}</div>
              <span>{item.kind === "fund" ? `${fmt(item.investmentValue)} × ${pct(item.fundWeight ?? null)} = ${fmt(item.value)}` : `${fmt(item.value)} · Détention directe`}</span>
              {item.kind === "fund" && <small>{pct(item.fundWeight ?? null)} de cet ETF{item.estimate ? " (poids estimé)" : " (poids publié)"}</small>}
              {item.estimate && <small>Référence : {item.estimate.referenceName} · {item.estimate.referenceIsin} · Indice {item.estimate.benchmark}</small>}
              {item.source && <a href={item.source.url} target="_blank" rel="noopener noreferrer">{item.source.name}</a>}
              {item.source?.detailsUrl && <a href={item.source.detailsUrl} target="_blank" rel="noopener noreferrer">ISIN et pondérations détaillées</a>}
              {item.asOf && <small>Composition au {item.asOf}{item.stale ? " · Données anciennes ou actualisation indisponible" : ""}</small>}
            </li>)}</ul>
          </div></details></li>)}</ul>
        {!companies.length && <p>Aucune entreprise ne correspond à ces critères.</p>}
        {companies.length > limit && <button className="ce-more" type="button" onClick={() => setLimit(current => current + 20)}>Afficher plus</button>}
      </section> : <p>Aucune exposition à une entreprise ne peut être calculée pour les positions sélectionnées.</p>}
      {summary.funds.length > 0 && <section id="ce-fund-coverage" className="ce-sources" aria-label="Couverture des ETF"><h3>Couverture des ETF</h3><p>Les montants manquants les plus importants apparaissent en premier.</p><ul>{summary.funds.map(fund => <li key={fund.investmentId}>
        <div className="ce-fund-heading"><strong>{fund.name}</strong>{fund.estimate && <span className="ce-badge">Estimation</span>}{fund.status === "stale" && <span className="ce-badge">Données anciennes</span>}</div>
        <div className="ce-fund-metrics"><span>Valeur connue <b>{fmt(fund.totalValue)}</b></span><span>Part reliée aux entreprises <b>{pct(["unsupported", "unavailable"].includes(fund.status) ? 0 : fund.publishedWeight)}</b></span><span>Données manquantes <b>{fmt(fund.missingDataValue)}</b></span></div>
        <p>{exposureFundExplanation(fund)}</p>
        {(fund.otherValue ?? 0) > 0 && <p>Autres actifs : {fmt(fund.otherValue)}</p>}
        {fund.unvaluedCount > 0 && <p>{fund.unvaluedCount} position(s) sans cours ou conversion, exclue(s) des montants ci-dessus.</p>}
        <details className="ce-source-detail"><summary>Source et date</summary><div><span>{fund.isin ?? "ISIN indisponible"}</span>
          {fund.estimate && <span>Référence : {fund.estimate.referenceName} · {fund.estimate.referenceIsin} · Indice {fund.estimate.benchmark}</span>}
          {fund.asOf && <span>Composition au {fund.asOf}{fund.status === "stale" ? " · Données anciennes ou actualisation indisponible" : ""}</span>}
          {fund.source && <a href={fund.source.url} target="_blank" rel="noopener noreferrer">{fund.source.name}</a>}
          {fund.source?.detailsUrl && <a href={fund.source.detailsUrl} target="_blank" rel="noopener noreferrer">ISIN et pondérations détaillées</a>}
        </div></details>
      </li>)}</ul></section>}
      <details className="ce-method"><summary>Comprendre le calcul</summary><p>{EXPOSURE_METHOD}</p><p>Les entreprises sont rapprochées à partir d’identifiants et de correspondances vérifiées. Certains titres restent séparés : tous les recoupements ne sont pas nécessairement détectés.</p></details>
    </>}
  </section>;
}
