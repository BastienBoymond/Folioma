"use client";

import { CompanyExposureView } from "./CompanyExposureView";
import { PremiumAnalysis } from "./PremiumAnalysis";
import { ContributionPlanner } from "./ContributionPlanner";
import { AnalysisHeader } from "./AnalysisHeader";
import { AllocationTab } from "./AllocationTab";
import { PremiumFeaturePaywall } from "./PremiumFeaturePaywall";

import { useEffect, useMemo, useRef, useState } from "react";
import type { AllocationDimension, AllocationGroup, CompanyAnalysisProps, ContributionPlannerProps, PremiumAnalysisProps } from "@folioma/shared-types";
type Props = CompanyAnalysisProps & { insights?: PremiumAnalysisProps; planner?: ContributionPlannerProps; initialPlanner?: boolean; initialInsights?: boolean };
import {
  ALLOCATION_DIMENSIONS, ASSET_CATEGORY_LABELS, allocationColor, buildAllocationSummary,
  formatAllocationPercent as pct, formatCurrency, selectAllocationDetails,
} from "@folioma/core";
import "./AllocationDashboard.css";

function CategoryDonut({ groups, selected, choose }: { groups: AllocationGroup[]; selected: string | null; choose: (id: string) => void }) {
  const circumference = 2 * Math.PI * 78;
  let offset = 0;
  return <svg className="allocation-donut" viewBox="0 0 200 200" role="img" aria-label="Répartition par catégorie ; sélection disponible dans la légende">
    <circle cx="100" cy="100" r="78" fill="none" stroke="#0f3460" strokeWidth="24" />
    {groups.map(group => {
      const start = offset;
      offset += group.weight;
      return <circle key={group.id} cx="100" cy="100" r="78" fill="none" stroke={group.color} strokeWidth={selected === group.id ? 30 : 24}
        strokeDasharray={`${group.weight * circumference} ${circumference}`} strokeDashoffset={-start * circumference}
        transform="rotate(-90 100 100)" className="allocation-donut-segment" onClick={() => choose(group.id)}
        style={{ opacity: selected?.startsWith("category:") && selected !== group.id ? 0.35 : 1 }}>
        <title>{group.label} : {pct(group.weight)}</title>
      </circle>;
    })}
    <text x="100" y="99" textAnchor="middle" fill="white" fontSize="32" fontWeight="700">{groups.length || "—"}</text>
    <text x="100" y="121" textAnchor="middle" fill="#8892b0" fontSize="11">{groups.length === 1 ? "catégorie" : "catégories"}</text>
  </svg>;
}

function AllocationOverview({ holdings, stocks, currency, assetFilter = "all", loading = false }: Props) {
  const [dimension, setDimension] = useState<AllocationDimension>("category");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const summary = useMemo(() => buildAllocationSummary(holdings, stocks, currency, assetFilter), [holdings, stocks, currency, assetFilter]);
  const details = selectAllocationDetails(summary, selectedId);
  const fmt = (value: number | null) => value === null ? "—" : formatCurrency(value, currency.displayCurrency);
  const choose = (id: string) => setSelectedId(current => current === id ? null : id);
  useEffect(() => { if (selectedId && !details.group) setSelectedId(null); }, [selectedId, details.group]);
  const first = summary.topPositions[0];
  const scope = assetFilter === "all" ? "Tous les actifs" : assetFilter === "crypto" ? "Crypto" : "Titres boursiers";

  if (loading && holdings.length === 0) return <div className="allocation-state" role="status">Chargement de la répartition…</div>;
  if (summary.positions.length === 0) return <div className="allocation-state"><strong>Aucun actif à analyser</strong>
    <span>{holdings.length ? "Aucune position ne correspond au filtre sélectionné." : "Ajoutez des positions pour découvrir la répartition de votre portefeuille."}</span></div>;

  return <div className="allocation-dashboard">
    <div className="allocation-content">
      <div className="allocation-header"><AnalysisHeader title="Répartition du portefeuille" description="La composition de vos placements, en un coup d’œil. Chaque ETF compte comme une position." />
        <span className="allocation-scope">{scope}<span>·</span>{currency.displayCurrency}</span>
      </div>

      {summary.notices.length > 0 && <div className="allocation-notice" role="status">{summary.notices.map(message => <p key={message}>{message}</p>)}</div>}
      {loading && <p className="allocation-muted" role="status">Actualisation des positions…</p>}

      <section className="allocation-stats" aria-label="Vue d’ensemble de la répartition">
        <div className="allocation-stat allocation-stat-primary"><span>Valeur analysée</span><strong>{fmt(summary.totalValue)}</strong><small>{summary.partial ? "Valeur connue · données partielles" : "Valeur des positions sélectionnées"}</small></div>
        <div className="allocation-stat"><span>Nombre de positions</span><strong>{summary.positions.length}</strong><small>{summary.valuedCount} valorisée{summary.valuedCount > 1 ? "s" : ""}</small></div>
        <div className="allocation-stat"><span>Première position</span><strong>{pct(first?.weight ?? null)}</strong><small title={first?.name}>{first?.name ?? "Aucune valeur disponible"}</small></div>
        <div className="allocation-stat"><span>Poids des 5 premières positions</span><strong>{pct(summary.topFiveWeight)}</strong><small>{summary.topPositions.length} position{summary.topPositions.length > 1 ? "s" : ""} · part de la valeur analysée</small></div>
      </section>

      <section className="allocation-visuals"><div className="allocation-chart">
      <nav className="allocation-dimensions" aria-label="Répartir mes placements par">{ALLOCATION_DIMENSIONS.map(item => <button key={item.key} aria-pressed={dimension === item.key} onClick={() => { setDimension(item.key); setSelectedId(null); }}>{item.title}</button>)}</nav>
      <section className="allocation-grid" aria-label="Répartition par catégorie, secteur, pays et devise">
        {ALLOCATION_DIMENSIONS.filter(item => item.key === dimension).map(({ key, title, description }) => {
          const groups = summary.groups[key];
          return <section className={`allocation-panel allocation-breakdown allocation-${key}`} key={key} aria-label={title}>
            <div className="allocation-panel-heading"><div><h3>{title}</h3></div><span className="allocation-count">{groups.length}</span></div>
            <p className="allocation-description">{description}</p>
            {groups.length === 0 ? <div className="allocation-chart-empty">{summary.totalValue === null ? "Valorisation indisponible" : "Aucune valeur positive à répartir"}</div> :
              <div className={key === "category" ? "allocation-category-content" : "allocation-bars"}>
                {key === "category" && <CategoryDonut groups={groups} selected={details.group?.id ?? null} choose={choose} />}
                <div className="allocation-group-list">{groups.map(group => <button type="button" key={group.id}
                  className={`allocation-group ${details.group?.id === group.id ? "allocation-selected" : ""}`} aria-pressed={details.group?.id === group.id}
                  aria-controls="allocation-holdings" onClick={() => choose(group.id)}>
                  <span className="allocation-group-line"><span className="allocation-group-name"><i style={{ background: group.color }} />{group.label}</span>
                    <span className="allocation-group-figures"><b>{fmt(group.value)}</b><span>{pct(group.weight)}</span></span></span>
                  {key !== "category" && <span className="allocation-track"><span style={{ width: `${group.weight * 100}%`, background: group.color }} /></span>}
                  {key === "category" && <span className="allocation-group-caption">{group.positionIds.length} position{group.positionIds.length > 1 ? "s" : ""}</span>}
                </button>)}</div>
              </div>}
          </section>;
        })}
      </section>

      </div>
        <section className="allocation-panel allocation-top" aria-label="Les cinq principales positions">
          <div className="allocation-panel-heading"><h3>5 principales positions</h3><span className="allocation-count">{summary.topPositions.length}</span></div>
          <p className="allocation-description">Leur poids dans la valeur analysée, tous groupes confondus.</p>
          <div className="allocation-top-list">{summary.topPositions.map((position, index) => <div className="allocation-top-row" key={position.stock.id}>
            <span className="allocation-rank">{String(index + 1).padStart(2, "0")}</span><div className="allocation-top-info">
              <div className="allocation-top-name"><strong title={position.name}>{position.name}</strong><b>{pct(position.weight)}</b></div>
              <span className="allocation-track"><span style={{ width: `${(position.weight ?? 0) * 100}%`, background: allocationColor(ASSET_CATEGORY_LABELS[position.category]) }} /></span>
              <small>{fmt(position.value)}</small></div>
          </div>)}</div>
          {summary.topPositions.length === 0 && <div className="allocation-chart-empty">Aucune valeur positive disponible</div>}
          <div className="allocation-concentration"><span>Poids cumulé</span><strong>{pct(summary.topFiveWeight)}</strong></div>
        </section>
      </section>

      <section className="allocation-bottom">
        <section className="allocation-panel allocation-holdings" id="allocation-holdings" aria-label="Détail des positions">
          <div className="allocation-panel-heading"><div><h3>Détail des positions</h3><p className="allocation-muted" aria-live="polite">{details.group ? details.group.label : "Toutes les positions"} · {details.positions.length}</p></div>
            <button type="button" className="allocation-reset" onClick={() => setSelectedId(null)} disabled={!details.group}>Toutes les positions</button></div>
          <p className="allocation-table-hint">Sélectionnez un groupe dans les graphiques pour explorer ses positions.</p>
          <div className="allocation-table-scroll" tabIndex={0} role="region" aria-label="Tableau des positions"><table className="allocation-table">
            <thead><tr><th>Actif</th><th>Catégorie</th><th>Valeur</th><th>Poids du portefeuille</th><th>Poids du groupe</th></tr></thead>
            <tbody>{details.positions.map(position => <tr key={position.stock.id}>
              <td><strong>{position.name}</strong><small>{position.stock.code}{position.currency ? ` · ${position.currency}` : ""}</small>
                {position.value === null && <small>{position.currency ? "Conversion indisponible" : "Cours indisponible"}</small>}
                {position.quoteStatus === "stale" && <small>Dernier cours connu{position.quoteFetchedAt ? ` · ${new Date(position.quoteFetchedAt).toLocaleString("fr-FR")}` : ""}</small>}</td>
              <td><span className="allocation-category-label"><i style={{ background: allocationColor(ASSET_CATEGORY_LABELS[position.category]) }} />{ASSET_CATEGORY_LABELS[position.category]}</span></td>
              <td>{fmt(position.value)}</td><td>{pct(position.weight)}</td><td>{pct(position.groupWeight)}</td>
            </tr>)}</tbody>
          </table></div>
        </section>

      </section>
      <p className="allocation-footnote">Les poids sont calculés sur la valeur connue après conversion en {currency.displayCurrency}. {details.group ? "Le poids du groupe utilise uniquement la valeur du groupe sélectionné." : "Le poids du groupe apparaît après sélection d’un groupe."}</p>
    </div>
  </div>;
}

export function AllocationView(props: Props) {
  const navigation = useRef<HTMLElement>(null);
  const backToOverview = () => { setView("overview"); navigation.current?.querySelector("button")?.focus(); };
  const [view, setView] = useState<"overview" | "companies" | "contribution" | "insights">(props.initialInsights ? "insights" : props.initialPlanner ? "contribution" : "overview");
  return <div className="allocation-container"><nav ref={navigation} className="allocation-navigation" aria-label="Affichage de la répartition">
    <AllocationTab label="Vue d’ensemble" active={view === "overview"} onSelect={() => setView("overview")} />
    <AllocationTab label="Entreprises" active={view === "companies"} onSelect={() => setView("companies")} />
    {props.planner && <AllocationTab label="Prochain versement" active={view === "contribution"} onSelect={() => setView("contribution")} />}
    {props.insights && <AllocationTab label="Outils ETF" active={view === "insights"} onSelect={() => setView("insights")} />}
  </nav>
  {!props.premium && view !== "overview" ? <PremiumFeaturePaywall key={view} feature={view} onBack={backToOverview} onUpgrade={props.onUpgrade} /> : view === "insights" && props.insights ? <PremiumAnalysis key={props.insights.scopeKey} {...props.insights} /> : view === "contribution" && props.planner ? <ContributionPlanner key={props.planner.scopeKey} {...props.planner} /> : view === "companies" ? <CompanyExposureView key={props.scopeKey} {...props} /> : <AllocationOverview key={props.scopeKey} {...props} />}</div>;
}
