import type { EnrichedStock, EtfFee, FundComposition, PremiumAnalysisContext, UserStock } from "@folioma/shared-types";
import { buildAllocationSummary } from "./allocation.js";
import { buildCompanyExposure } from "./exposure.js";
import { enrichStock } from "./enrich.js";
import { createCurrencyState } from "./currency-display.js";
import { holdingIsin } from "./company-identities.js";
import { ETF_CATALOG } from "./etf-fees.js";

export const ANALYSIS_TOOLS = [
  { id: "fees", title: "Frais des ETF", question: "Combien me coûtent mes ETF ?", text: "Ce que vos ETF vous coûtent par an, déjà inclus dans leur valeur." },
  { id: "simulation", title: "Tester un ETF", question: "Cet ETF apporte-t-il de nouvelles entreprises ?", text: "Ce qu’un nouvel ETF ajouterait aux entreprises déjà identifiées." },
  { id: "consolidation", title: "Vue consolidée", question: "Que contiennent mes portefeuilles réunis ?", text: "Vos comptes réunis, pour une lecture de l’ensemble de vos placements." },
] as const;

export function analysisSelection(context: PremiumAnalysisContext, selected: readonly string[]) {
  const ids = new Set(selected), holdings: UserStock[] = [], stocks: EnrichedStock[] = [];
  const portfolioNames = new Map<string, string>();
  const rates = ["fresh", "stale"].includes(context.rates.status) ? context.rates : { ...context.rates, rates: { EUR: 1 } };
  for (const portfolio of context.portfolios.filter(item => ids.has(item.id))) portfolio.holdings.forEach((holding, index) => {
    // Holdings imported into separate portfolios can share their original ID.
    const stock = { ...holding, id: JSON.stringify([portfolio.id, holding.id]) };
    holdings.push(stock); portfolioNames.set(stock.id, portfolio.name);
    const quote = portfolio.quotes[index];
    if (!quote?.currency || !Number.isFinite(quote.today.current) || quote.today.current <= 0) return;
    const enriched = enrichStock(stock, quote, quote.info?.sector, rates.rates);
    if (ETF_CATALOG.some(item => item.isin === holdingIsin(enriched))) enriched.assetCategory = "fund";
    stocks.push(enriched);
  });
  const currency = createCurrencyState(rates, "EUR");
  const allocation = buildAllocationSummary(holdings, stocks, currency);
  const byId = new Map(stocks.map(stock => [stock.id, stock]));
  const isins = [...new Set(allocation.positions.flatMap(position => {
    const isin = holdingIsin(byId.get(position.stock.id) ?? position.stock);
    return isin && (position.category === "fund" || ETF_CATALOG.some(item => item.isin === isin)) ? [isin] : [];
  }))].sort();
  return { holdings, stocks, currency, allocation, isins, portfolioNames };
}
export type AnalysisSelection = ReturnType<typeof analysisSelection>;

export function analyseFees(selection: AnalysisSelection, fees: readonly EtfFee[]) {
  const quotes = new Map(selection.stocks.map(stock => [stock.id, stock]));
  const rows = selection.allocation.positions.flatMap(position => {
    const isin = holdingIsin(quotes.get(position.stock.id) ?? position.stock);
    if (position.category !== "fund" && !ETF_CATALOG.some(item => item.isin === isin)) return [];
    const fee = fees.find(item => item.isin === isin);
    const usable = fee && ["available", "stale"].includes(fee.status) && fee.rate !== null;
    const annual = usable && position.value !== null ? position.value * fee.rate! : null;
    return [{ ...position, portfolioName: selection.portfolioNames.get(position.stock.id) ?? "", isin, fee, annual, benchmark: ETF_CATALOG.find(item => item.isin === isin)?.benchmark ?? null }];
  });
  const covered = rows.filter(row => row.annual !== null);
  const coveredValue = covered.reduce((sum, row) => sum + row.value!, 0);
  const knownValue = rows.reduce((sum, row) => sum + (row.value ?? 0), 0);
  const annual = covered.length ? covered.reduce((sum, row) => sum + row.annual!, 0) : null;
  return { rows, annual, coveredValue, knownValue, missing: rows.length - covered.length,
    coveredCount: covered.length, missingValue: knownValue - coveredValue,
    weightedRate: annual !== null && coveredValue > 0 ? annual / coveredValue : null,
    coverage: knownValue > 0 ? coveredValue / knownValue : null };
}

export function feeRowExplanation(row: ReturnType<typeof analyseFees>["rows"][number]): string | null {
  if (row.value === null) return "Cours ou conversion manquant : actualisez les données.";
  if (!row.isin) return "ISIN manquant : vérifiez l’identifiant du placement.";
  if (row.fee?.status === "unsupported") return "Les frais de cet ETF ne sont pas encore disponibles dans Folioma.";
  if (row.annual === null) return "Taux indisponible auprès de l’émetteur. Réessayez avec Actualiser.";
  return null;
}

const sectors: Record<string, string> = { "Technology": "Technologie", "Communication Services": "Communication", "Financial Services": "Finance", "Healthcare": "Santé", "Consumer Cyclical": "Consommation discrétionnaire", "Consumer Defensive": "Consommation de base", "Basic Materials": "Matériaux", "Information Technology": "Technologie", "Financials": "Finance", "Health Care": "Santé", "Consumer Discretionary": "Consommation discrétionnaire", "Industrials": "Industrie", "Communication": "Communication", "Consumer Staples": "Consommation de base", "Energy": "Énergie", "Materials": "Matériaux", "Utilities": "Services aux collectivités", "Real Estate": "Immobilier" };
const countries: Record<string, string> = { "United States": "États-Unis", Japan: "Japon", "United Kingdom": "Royaume-Uni", Canada: "Canada", France: "France", Switzerland: "Suisse", Germany: "Allemagne", Australia: "Australie", Netherlands: "Pays-Bas", Sweden: "Suède", Denmark: "Danemark", Spain: "Espagne", Italy: "Italie", "Hong Kong": "Hong Kong", Singapore: "Singapour", Finland: "Finlande", Belgium: "Belgique", Israel: "Israël", Norway: "Norvège", Ireland: "Irlande", "New Zealand": "Nouvelle-Zélande", Austria: "Autriche", Portugal: "Portugal", China: "Chine", Taiwan: "Taïwan", India: "Inde", Korea: "Corée du Sud", "Korea (South)": "Corée du Sud", Brazil: "Brésil", "Saudi Arabia": "Arabie saoudite", "South Africa": "Afrique du Sud", Mexico: "Mexique", Malaysia: "Malaisie", Indonesia: "Indonésie", Thailand: "Thaïlande", Poland: "Pologne", "United Arab Emirates": "Émirats arabes unis", Qatar: "Qatar", Kuwait: "Koweït", Turkey: "Turquie", Greece: "Grèce", Philippines: "Philippines", Chile: "Chili", Hungary: "Hongrie", "Czech Republic": "Tchéquie", Peru: "Pérou", Colombia: "Colombie", Egypt: "Égypte", Luxembourg: "Luxembourg", Russia: "Russie" };
export const DIVERSIFICATION_METHOD = "Les poids portent sur la valeur connue des portefeuilles cochés, en euros. Les ETF sont décomposés selon les publications disponibles ; les poids manquants ne sont pas redistribués. Pays : classification publiée par l’émetteur pour les ETF, pays déduit de l’ISIN pour les actions directes ; ce n’est pas la répartition du chiffre d’affaires. Les actifs manuels sont hors de cette analyse. Cochez uniquement des portefeuilles distincts pour éviter de compter deux fois un compte importé.";

export function analysisBreakdown(selection: AnalysisSelection, compositions: readonly FundComposition[], dimension: "country" | "sector") {
  const groups = new Map<string, number>(), quotes = new Map(selection.stocks.map(stock => [stock.id, stock]));
  const add = (label: string, value: number) => { if (value > 0) groups.set(label, (groups.get(label) ?? 0) + value); };
  for (const position of selection.allocation.positions) {
    if (position.value === null) continue;
    const stock = quotes.get(position.stock.id), isin = holdingIsin(stock ?? position.stock);
    const composition = compositions.find(item => item.isin === isin);
    if (position.category === "fund" || (position.category === "unknown" && composition)) {
      let weight = 0;
      if (composition && ["available", "stale"].includes(composition.status)) {
        for (const item of composition.holdings) {
          const raw = item[dimension];
          const label = raw ? (dimension === "country" ? countries : sectors)[raw] : undefined;
          add(label ?? "Non documenté", position.value * item.weight);
          weight += item.weight;
        }
        const other = Math.min(Math.max(0, 1 - weight), Math.max(0, composition.otherWeight));
        add("Autres actifs", position.value * other); weight += other;
      }
      add("Non documenté", position.value * Math.max(0, 1 - weight));
    } else if (position.category === "stock") { const raw = stock?.[dimension]; add(raw ? (dimension === "sector" ? sectors : countries)[raw] ?? raw : "Non documenté", position.value); }
    else add(position.category === "unknown" ? "Non documenté" : "Autres actifs", position.value);
  }
  return [...groups].map(([label, value]) => ({ label, value, weight: selection.allocation.totalValue ? value / selection.allocation.totalValue : 0 })).sort((a,b) => b.value - a.value || a.label.localeCompare(b.label, "fr"));
}

export function simulateNewEtf(selection: AnalysisSelection, compositions: readonly FundComposition[], isin: string, amountText: string) {
  const amount = /^\d+(?:[.,]\d{1,2})?$/.test(amountText.trim()) ? Number(amountText.trim().replace(",", ".")) : NaN;
  const entry = ETF_CATALOG.find(item => item.isin === isin);
  const composition = compositions.find(item => item.isin === isin);
  if (entry?.compositionLimitation === "leveraged") return { error: "Cet ETF à levier ×2 ne peut pas être simulé comme un ETF classique. Ses frais restent consultables dans Frais des ETF.", result: null };
  if (!entry || !Number.isFinite(amount) || amount <= 0 || amount > 1e9) return { error: "Saisissez un montant positif en euros, avec deux décimales au maximum (plafond : 1 milliard).", result: null };
  if (!composition || !["available", "stale"].includes(composition.status)) return { error: "La composition de cet ETF est indisponible. Essayez un autre ETF ou actualisez.", result: null };
  const before = buildCompanyExposure(selection.holdings, selection.stocks, selection.currency, compositions);
  // A hypothetical exposure of 'amount' euros, not a market quote or an executable order.
  const holding: UserStock = { id: "hypothetical-etf", code: isin, shares: 1, costBasis: 0, assetType: "stock" };
  const stock: EnrichedStock = { ...holding, isin, name: entry.name, currency: "EUR", currentPrice: amount, totalValue: amount, totalValueEur: amount, totalCost: 0, totalCostEur: 0, gainLossPercent: 0, dailyChangePercent: 0, dailyChangeValue: 0, assetCategory: "fund" };
  const after = buildCompanyExposure([...selection.holdings, holding], [...selection.stocks, stock], selection.currency, compositions);
  const existing = new Set(before.companies.filter(company => company.identity === "verified").map(company => company.id));
  const added = new Set(composition.holdings.filter(company => company.identity === "verified" && company.weight > 0).map(company => company.companyId));
  const newCompanies = [...added].filter(id => !existing.has(id)).length;
  const overlapping = [...added].filter(id => existing.has(id)).length;
  const overlapAmount = composition.holdings.filter(company => company.identity === "verified" && existing.has(company.companyId)).reduce((sum, company) => sum + amount * company.weight, 0);
  const topFive = (summary: typeof before) => summary.totalValue ? summary.companies.slice(0,5).reduce((sum, company) => sum + company.value, 0) / summary.totalValue : null;
  const comparisonPartial = before.coverage.missingValue > .005 || before.unvaluedCount > 0 || before.companies.some(company => company.identity === "unresolved")
    || composition.holdings.some(company => company.identity === "unresolved") || composition.holdings.reduce((sum, company) => sum + company.weight, 0) + Math.max(0, composition.otherWeight) < .9999;
  return { error: null, result: { before, after, newCompanies, overlapping, overlapAmount, amount, beforeTopFive: topFive(before), afterTopFive: topFive(after), composition,
    comparisonPartial,
    changes: after.companies.map(company => ({ ...company, beforeWeight: before.companies.find(previous => previous.id === company.id)?.weight ?? 0, isNew: company.identity === "verified" && added.has(company.id) && !existing.has(company.id) })) } };
}

export function portfolioFeeSummaries(context: PremiumAnalysisContext, selected: readonly string[], fees: readonly EtfFee[]) {
  return context.portfolios.filter(portfolio => selected.includes(portfolio.id)).map(portfolio => ({ id: portfolio.id, name: portfolio.name, ...analyseFees(analysisSelection(context, [portfolio.id]), fees) }));
}
