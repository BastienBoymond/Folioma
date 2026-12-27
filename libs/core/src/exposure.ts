import type { AssetFilter, CompanyExposure, CompanyExposureSummary, CurrencyState, EnrichedStock, ExposureFund, FundComposition, UserStock } from "@folioma/shared-types";
import { buildAllocationSummary } from "./allocation.js";
import { companyByIsin, holdingIsin, validSecurityIsin } from "./company-identities.js";
import { ETF_CATALOG } from "./etf-fees.js";

export const EXPOSURE_PREMIUM_DESCRIPTION = "Découvrez les entreprises présentes dans vos ETF et vos actions. Des estimations clairement indiquées complètent les compositions partielles des ETF pris en charge.";
export const EXPOSURE_EXPLANATION = "Vos actions et vos ETF, réunis entreprise par entreprise.";
export const EXPOSURE_METHOD = "Chaque montant correspond à la valeur actuelle de votre investissement multipliée par le poids de l’entreprise. Les pourcentages portent sur la valeur connue du portefeuille sélectionné, dans la devise affichée. Les estimations utilisent la composition d’un ETF suivant le même indice ; elles ne décrivent pas la composition exacte de votre ETF. Les recoupements utilisent les ISIN publiés ; les classes d’actions différentes ne sont regroupées que lorsqu’une correspondance est vérifiée. Les poids manquants ne sont jamais redistribués. Les autres actifs regroupent les liquidités, crypto, matières premières et composants hors entreprises.";

export function exposureCoverageItems(summary: CompanyExposureSummary) {
  let remaining = 1;
  const categories = [
    ["publishedValue", "Actions et données publiées"], ["estimatedValue", "Estimations"],
    ["missingValue", "Données manquantes"], ["otherValue", "Autres actifs"],
  ] as const;
  return categories.map(([id, label]) => {
    const value = summary.coverage[id];
    const weight = summary.totalValue && summary.totalValue > 0 ? value / summary.totalValue : null;
    const barWeight = Math.min(remaining, Math.max(0, weight ?? 0));
    remaining -= barWeight;
    return { id, label, value, weight, barWeight };
  });
}

export function exposureFundExplanation(fund: ExposureFund): string {
  if (fund.limitation === "leveraged") return "ETF à levier ×2 quotidien : sa valeur et ses frais sont pris en compte, mais son exposition amplifiée n’est pas répartie entre les entreprises. Elle reste dans le montant à détailler.";
  if (!fund.isin) return "ISIN manquant : impossible de rechercher la composition.";
  if (fund.status === "unsupported") return "Cet ETF ne fait pas encore partie du catalogue pris en charge.";
  if (fund.status === "unavailable") return "La composition est indisponible pour le moment.";
  if (fund.estimateUnavailable) return "Estimation indisponible : seules les entreprises publiées dans la composition partielle sont affichées.";
  if (fund.estimate) return `Estimation à partir de ${fund.estimate.referenceName}, qui suit l’indice ${fund.estimate.benchmark}.${fund.estimate.note ? ` ${fund.estimate.note}` : ""}`;
  if ((fund.missingDataValue ?? 0) > .000001) return "Les poids publiés ne détaillent pas toute la valeur de cet ETF.";
  if ((fund.otherValue ?? 0) > 0) return "Le solde correspond à des liquidités ou à d’autres actifs hors entreprises.";
  return "La composition publiée détaille les entreprises de cet ETF.";
}

export function formatExposurePercent(weight: number | null): string {
  if (weight === null || !Number.isFinite(weight)) return "—";
  if (weight > 0 && weight < .0001) return "< 0,01 %";
  return `${(weight * 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`;
}

export function compositionIsins(stocks: readonly EnrichedStock[], filter: AssetFilter = "all"): string[] {
  if (filter === "crypto") return [];
  return [...new Set(stocks.filter(stock => stock.assetCategory === "fund" || ETF_CATALOG.some(entry => entry.isin === holdingIsin(stock))).flatMap(stock => holdingIsin(stock) ?? []))].sort();
}

export function exposureReading(summary: CompanyExposureSummary) {
  const incomplete = summary.coverage.missingValue > .005 || summary.unvaluedCount > 0;
  return {
    incomplete,
    label: summary.totalValue === null ? "Valorisation indisponible" : !summary.companies.length ? "Aucune entreprise identifiée" : incomplete ? "Analyse partielle" : "Valeur connue détaillée",
    missingFunds: summary.funds.filter(fund => (fund.missingDataValue ?? 0) > .005 || fund.unvaluedCount > 0).length,
  };
}

export function buildCompanyExposure(
  holdings: readonly UserStock[], stocks: readonly EnrichedStock[], currency: CurrencyState,
  compositions: readonly FundComposition[], filter: AssetFilter = "all",
): CompanyExposureSummary {
  const allocation = buildAllocationSummary(holdings, stocks, currency, filter);
  const byId = new Map(stocks.map(stock => [stock.id, stock]));
  const byIsin = new Map(compositions.map(item => [item.isin, item]));
  const companies = new Map<string, CompanyExposure>();
  const funds = new Map<string, ExposureFund>();
  const coverage = { publishedValue: 0, estimatedValue: 0, missingValue: 0, otherValue: 0 };
  let roundedWeights = false;

  function add(id: string, name: string, identity: CompanyExposure["identity"], contribution: CompanyExposure["contributions"][number]) {
    if (!(contribution.value > 0)) return;
    let company = companies.get(id);
    if (!company) {
      company = { id, name, identity, value: 0, directValue: 0, fundValue: 0, estimatedValue: 0, weight: null, overlap: false, contributions: [] };
      companies.set(id, company);
    }
    const previous = company.contributions.find(item => item.investmentId === contribution.investmentId && item.kind === contribution.kind);
    if (previous) { previous.value += contribution.value; previous.investmentValue += contribution.investmentValue; }
    else company.contributions.push({ ...contribution });
    company.value += contribution.value;
    if (contribution.kind === "direct") company.directValue += contribution.value;
    else company.fundValue += contribution.value;
    if (contribution.estimate) company.estimatedValue += contribution.value;
  }

  for (const position of allocation.positions) {
    const stock = byId.get(position.stock.id);
    const isin = holdingIsin(stock ?? position.stock);
    const investmentId = isin ?? position.stock.code;
    if (position.category === "fund" || (position.category === "unknown" && isin !== null && byIsin.has(isin))) {
      const composition = isin ? byIsin.get(isin) : undefined;
      const usable = composition && ["available", "stale"].includes(composition.status);
      const grouped = new Map<string, { id: string; name: string; identity: CompanyExposure["identity"]; weight: number }>();
      if (usable) for (const item of composition.holdings) {
        const previous = grouped.get(item.companyId);
        if (previous) previous.weight += item.weight;
        else grouped.set(item.companyId, { id: item.companyId, name: item.name, identity: item.identity, weight: item.weight });
      }
      const weight = [...grouped.values()].reduce((sum, item) => sum + item.weight, 0);
      const residualWeight = Math.max(0, 1 - weight);
      const otherWeight = usable ? Math.min(residualWeight, Math.max(0, composition.otherWeight)) : 0;
      // Decimal source weights can leave a floating-point residue after subtraction.
      const missingWeight = residualWeight - otherWeight > 1e-12 ? residualWeight - otherWeight : 0;
      const estimate = usable ? composition.estimate : undefined;
      const analysed = position.value === null ? null : position.value * weight;
      const other = position.value === null ? null : position.value * otherWeight;
      const missing = position.value === null ? null : position.value * missingWeight;
      roundedWeights ||= weight > 1.000001;
      const previous = funds.get(investmentId);
      if (previous) {
        previous.unvaluedCount += position.value === null ? 1 : 0;
        if (position.value !== null) {
          previous.totalValue = (previous.totalValue ?? 0) + position.value;
          previous.analysedValue = (previous.analysedValue ?? 0) + (analysed ?? 0);
          previous.estimatedValue = (previous.estimatedValue ?? 0) + (estimate ? analysed ?? 0 : 0);
          previous.missingDataValue = (previous.missingDataValue ?? 0) + (missing ?? 0);
          previous.otherValue = (previous.otherValue ?? 0) + (other ?? 0);
          previous.unanalysedValue = (previous.unanalysedValue ?? 0) + (missing ?? 0) + (other ?? 0);
        }
      }
      else funds.set(investmentId, {
        investmentId, isin, name: position.name, status: composition?.status ?? "unavailable", asOf: composition?.asOf ?? null,
        source: composition?.source ?? null, publishedWeight: weight, totalValue: position.value,
        analysedValue: analysed, estimatedValue: analysed === null ? null : estimate ? analysed : 0,
        missingDataValue: missing, otherValue: other, unanalysedValue: missing === null ? null : missing + (other ?? 0),
        unvaluedCount: position.value === null ? 1 : 0, estimate, estimateUnavailable: composition?.estimateUnavailable, limitation: composition?.limitation,
      });
      if (position.value === null) continue;
      coverage[estimate ? "estimatedValue" : "publishedValue"] += analysed ?? 0;
      coverage.missingValue += missing ?? 0;
      coverage.otherValue += other ?? 0;
      for (const item of grouped.values()) add(item.id, item.name, item.identity, {
        investmentId, name: position.name, kind: "fund", value: position.value * item.weight, investmentValue: position.value, fundWeight: item.weight, estimate,
        source: composition?.source ?? undefined, asOf: composition?.asOf ?? undefined, stale: composition?.status === "stale",
      });
    } else if (position.value !== null) {
      if (position.category === "stock") {
        const company = companyByIsin(isin ?? undefined);
        add(company ? `issuer:${company.id}` : isin ? `isin:${isin}` : `position:${position.stock.id}`, company?.name ?? position.name,
          company || (isin && validSecurityIsin(isin)) ? "verified" : "unresolved", { investmentId, name: position.name, kind: "direct", value: position.value, investmentValue: position.value });
        coverage.publishedValue += position.value;
      } else if (position.category === "unknown") coverage.missingValue += position.value;
      else coverage.otherValue += position.value;
    }
  }
  const results = [...companies.values()].sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "fr") || a.id.localeCompare(b.id));
  for (const company of results) {
    company.weight = allocation.totalValue && allocation.totalValue > 0 ? company.value / allocation.totalValue : null;
    const indirect = company.contributions.filter(item => item.kind === "fund");
    company.overlap = indirect.length > 1 || (indirect.length > 0 && company.directValue > 0);
  }
  const notices = [...allocation.notices];
  if (roundedWeights) notices.push("Les pondérations arrondies publiées peuvent porter le total légèrement au-delà de 100 %. Seule la barre de couverture est limitée à 100 %.");
  if ([...funds.values()].some(fund => fund.status === "stale")) notices.push("Certaines compositions sont anciennes ou leur actualisation a échoué. Consultez leurs dates et sources.");
  const analysedValue = results.reduce((sum, item) => sum + item.value, 0);
  return {
    totalValue: allocation.totalValue, analysedValue, unanalysedValue: coverage.missingValue + coverage.otherValue,
    coverage, coverageWeight: allocation.totalValue && allocation.totalValue > 0 ? Math.min(1, analysedValue / allocation.totalValue) : null,
    unvaluedCount: allocation.positions.length - allocation.valuedCount, companies: results,
    funds: [...funds.values()].sort((a, b) => (b.missingDataValue ?? -1) - (a.missingDataValue ?? -1) || a.name.localeCompare(b.name, "fr")), notices,
  };
}

export function filterCompanyExposures(companies: readonly CompanyExposure[], query: string, overlapsOnly: boolean): CompanyExposure[] {
  const needle = query.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr");
  return companies.filter(company => (!overlapsOnly || company.overlap) && company.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr").includes(needle));
}
