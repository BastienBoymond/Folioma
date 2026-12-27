import type {
  InvestmentGoal, ContributionRecord, UserStock, EnrichedStock, CurrencyState,
  SimulationDraft, SimulationErrors, SimulationCapital, CompoundInterestParams,
  CompoundInterestResult, YearlyProjection,
} from "@folioma/shared-types";
import { convertCurrency } from "./currency.js";
import { formatEuro } from "./format.js";
export type { CompoundInterestParams, CompoundInterestResult, YearlyProjection } from "@folioma/shared-types";

export const SIMULATION_DEFAULT_RATES = { stocks: 7, crypto: 12 } as const;
export const SIMULATION_MONTHS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];

export function simulationMonth(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function monthIndex(month: string): number {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return NaN;
  return Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
}

function monthAt(index: number): string {
  return `${Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, "0")}`;
}

export function simulationHorizon(years: number, now = new Date()): string {
  return monthAt(monthIndex(simulationMonth(now)) + years * 12);
}

export function simulationDateLabel(month: string): string {
  const index = monthIndex(month.slice(0, 7));
  return Number.isFinite(index) ? `${SIMULATION_MONTHS[index % 12]!.toLowerCase()} ${Math.floor(index / 12)}` : "Date à choisir";
}

export function createSimulationDraft(goal: InvestmentGoal | null, now = new Date()): SimulationDraft {
  return {
    monthlyContributionStocks: String(goal?.monthlyContributionStocks ?? 0),
    monthlyContributionCrypto: String(goal?.monthlyContributionCrypto ?? 0),
    targetAmountStocks: goal?.targetAmountStocks == null ? "" : String(goal.targetAmountStocks),
    targetAmountCrypto: goal?.targetAmountCrypto == null ? "" : String(goal.targetAmountCrypto),
    targetDate: goal?.targetDate?.slice(0, 7) ?? simulationHorizon(10, now),
    annualRateOverrideStocks: String(goal?.annualRateOverrideStocks ?? SIMULATION_DEFAULT_RATES.stocks),
    annualRateOverrideCrypto: String(goal?.annualRateOverrideCrypto ?? SIMULATION_DEFAULT_RATES.crypto),
  };
}

export function parseSimulationNumber(value: string): number {
  const normalized = value.trim().replace(",", ".");
  return /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized) ? Number(normalized) : NaN;
}

export function validateSimulationDraft(draft: SimulationDraft, now = new Date()): { goal: InvestmentGoal | null; errors: SimulationErrors } {
  const errors: SimulationErrors = {};
  const values: Partial<Record<keyof SimulationDraft, number>> = {};
  const fields = ["monthlyContributionStocks", "monthlyContributionCrypto", "targetAmountStocks", "targetAmountCrypto", "annualRateOverrideStocks", "annualRateOverrideCrypto"] as const;
  for (const field of fields) {
    const optional = field === "targetAmountStocks" || field === "targetAmountCrypto";
    if (optional && draft[field].trim() === "") continue;
    const number = parseSimulationNumber(draft[field]);
    const rate = field === "annualRateOverrideStocks" || field === "annualRateOverrideCrypto";
    if (!Number.isFinite(number)) errors[field] = "Saisissez un nombre valide.";
    else if (number < (rate ? -100 : 0)) errors[field] = rate ? "Le taux doit être au moins égal à −100 %." : "Le montant doit être positif ou nul.";
    else values[field] = number;
  }
  const months = monthIndex(draft.targetDate) - monthIndex(simulationMonth(now));
  if (!Number.isFinite(months) || months < 1) errors.targetDate = "Choisissez un mois futur.";
  else if (months > 360) errors.targetDate = "Choisissez un horizon de 30 ans maximum.";
  if (Object.keys(errors).length) return { goal: null, errors };
  return { errors, goal: {
    monthlyContributionStocks: values.monthlyContributionStocks!,
    monthlyContributionCrypto: values.monthlyContributionCrypto!,
    targetAmountStocks: values.targetAmountStocks,
    targetAmountCrypto: values.targetAmountCrypto,
    annualRateOverrideStocks: values.annualRateOverrideStocks!,
    annualRateOverrideCrypto: values.annualRateOverrideCrypto!,
    targetDate: `${draft.targetDate}-01`,
  } };
}

export function buildSimulationCapital(holdings: readonly UserStock[], enriched: readonly EnrichedStock[], currency: CurrencyState, loading = false): SimulationCapital {
  if (loading) return { stocks: 0, crypto: 0, available: false, notice: "Actualisation du capital actuel…" };
  const byId = new Map(enriched.map(stock => [stock.id, stock]));
  let stocks = 0, crypto = 0, missing = false, stale = false;
  for (const holding of holdings) {
    if (holding.shares === 0) continue;
    const stock = byId.get(holding.id);
    if (!stock || stock.shares !== holding.shares) { missing = true; continue; }
    const value = currency.rates
      ? convertCurrency(stock.totalValue, stock.currency, "EUR", currency.rates)
      : stock.totalValueEur;
    if (!Number.isFinite(value) || value < 0) { missing = true; continue; }
    if (holding.assetType === "crypto") crypto += value;
    else stocks += value;
    stale ||= stock.quoteStatus === "stale";
  }
  if (missing || !Number.isFinite(stocks + crypto)) return { stocks, crypto, available: false, notice: "Capital actuel indisponible : certains cours ou taux de change sont manquants. Actualisez le portefeuille pour afficher la projection." };
  return { stocks, crypto, available: true, notice: stale || (holdings.length > 0 && currency.status !== undefined && currency.status !== "fresh") ? "Estimation fondée sur les derniers cours et taux de change disponibles." : null };
}

function computeFV(pv: number, pmt: number, monthlyRate: number, n: number): number {
  if (monthlyRate === 0) return pv + pmt * n;
  const growth = Math.expm1(n * Math.log1p(monthlyRate));
  return pv * (1 + growth) + pmt * growth / monthlyRate;
}

export function computeCompoundInterest(params: CompoundInterestParams, now = new Date()): CompoundInterestResult {
  const start = monthIndex(simulationMonth(now));
  const months = monthIndex(params.targetDate.slice(0, 7)) - start;
  const capital = [params.currentCapitalStocks, params.currentCapitalCrypto, params.monthlyContributionStocks, params.monthlyContributionCrypto];
  if (!capital.every(value => Number.isFinite(value) && value >= 0) ||
      ![params.annualRateStocks, params.annualRateCrypto].every(value => Number.isFinite(value) && value >= -100) ||
      !Number.isInteger(months) || months < 1 || months > 360) {
    throw new RangeError("Paramètres de simulation invalides.");
  }
  const initialCapital = params.currentCapitalStocks + params.currentCapitalCrypto;
  const monthly = params.monthlyContributionStocks + params.monthlyContributionCrypto;
  const monthlyProjections: YearlyProjection[] = [];
  for (let n = 0; n <= months; n++) {
    const stocksValue = computeFV(params.currentCapitalStocks, params.monthlyContributionStocks, params.annualRateStocks / 1200, n);
    const cryptoValue = computeFV(params.currentCapitalCrypto, params.monthlyContributionCrypto, params.annualRateCrypto / 1200, n);
    const totalValue = stocksValue + cryptoValue;
    const totalContributed = initialCapital + monthly * n;
    if (!Number.isFinite(totalValue) || !Number.isFinite(totalContributed)) throw new RangeError("Ces hypothèses produisent un montant trop élevé. Réduisez les taux ou les montants.");
    monthlyProjections.push({ year: Math.ceil(n / 12), elapsedMonths: n, date: monthAt(start + n), totalValue, stocksValue, cryptoValue, totalContributed, totalGains: totalValue - totalContributed });
  }
  const last = monthlyProjections[monthlyProjections.length - 1]!;
  return {
    monthlyProjections,
    yearlyProjections: monthlyProjections.filter(point => point.elapsedMonths % 12 === 0 || point.elapsedMonths === months),
    finalAmount: last.totalValue, finalStocks: last.stocksValue, finalCrypto: last.cryptoValue,
    initialCapital, futureContributions: monthly * months,
    totalContributed: last.totalContributed, totalGains: last.totalGains, months,
  };
}

export function simulationTargetLabel(projected: number, target?: number): string | null {
  if (target === undefined) return null;
  const difference = projected - target;
  return Math.abs(difference) < 0.005 ? "Objectif atteint dans cette simulation" : difference >= 0
    ? `${formatEuro(difference)} au-dessus de l’objectif`
    : `${formatEuro(-difference)} sous l’objectif`;
}

export function simulationContributionMonths(records: readonly ContributionRecord[], now = new Date()): string[] {
  const current = monthIndex(simulationMonth(now));
  const active = records.filter(record => !record.dismissed).map(record => monthIndex(record.yearMonth)).filter(Number.isFinite);
  const start = Math.min(current - 11, ...active);
  const dismissed = new Set(records.filter(record => record.dismissed).map(record => record.yearMonth));
  const months: string[] = [];
  for (let index = current; index >= start; index--) {
    const month = monthAt(index);
    if (!dismissed.has(month)) months.push(month);
  }
  return months;
}

/**
 * Calcule le taux de rendement annualisé (CAGR) depuis une série de valeurs.
 * Prend les données sous forme brute pour éviter de dépendre de history-manager.
 */
export function computeHistoricalRate(
  dates: string[],
  totalValues: number[]
): number | null {
  if (dates.length < 2 || totalValues.length < 2) return null;

  const startDate = new Date(dates[0]);
  const endDate = new Date(dates[dates.length - 1]);
  const startValue = totalValues[0];
  const endValue = totalValues[totalValues.length - 1];

  const days = (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
  if (days < 30 || startValue <= 0 || endValue <= 0) return null;

  const cagr = Math.pow(endValue / startValue, 365 / days) - 1;
  return Math.round(cagr * 10000) / 100; // retourne en %, arrondi à 2 décimales
}

export function evaluateContribution(
  record: Omit<ContributionRecord, "met">,
  goal: InvestmentGoal
): boolean {
  const total = record.amountStocks + record.amountCrypto;
  const target = goal.monthlyContributionStocks + goal.monthlyContributionCrypto;
  return total >= target;
}
