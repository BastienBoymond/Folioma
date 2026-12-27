import type {
  Dividend, DividendDashboard, DividendDashboardEntry, DividendEventStatus,
  DividendHoldingHistory, DividendYearSummary, DividendCompanySummary, DistributionEntry,
} from "@folioma/shared-types";
import { convertCurrency } from "./currency.js";
import { distributionCoverage, distributionCoverageComplete, distributionDate } from "./share-distributions.js";

export const DIVIDEND_MONTHS = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];
export const DIVIDEND_STATUS_LABELS: Record<DividendEventStatus, string> = {
  historical: "Historique", announced: "Annoncé", forecast: "Prévision",
};
export const DIVIDEND_STATUSES: DividendEventStatus[] = ["historical", "announced", "forecast"];

/** ISO date-only strings keep year/month boundaries independent of the device timezone. */
export function dividendDateLabel(date: string): string {
  return `${Number(date.slice(8, 10))} ${DIVIDEND_MONTHS[Number(date.slice(5, 7)) - 1]?.toLowerCase()} ${date.slice(0, 4)}`;
}

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

/** Use the latest full calendar year, accepting regular annual/semiannual/quarterly/monthly patterns. */
export function dividendForecastPattern(history: Dividend[], asOf: string): Dividend[] {
  const year = Number(asOf.slice(0, 4));
  const past = history.filter(d => d.exDate <= asOf && d.amount > 0).sort((a, b) => a.exDate.localeCompare(b.exDate));
  const template = past.filter(d => Number(d.exDate.slice(0, 4)) === year - 1);
  if (![1, 2, 4, 12].includes(template.length)) return [];
  if (new Set(template.map(d => d.exDate.slice(5, 7))).size !== template.length) return [];
  if (new Set(template.map(d => d.currency)).size !== 1) return [];
  // Include the year boundary when checking regularity; reject irregular/special distributions.
  const cycle = [...template.map(d => dayNumber(d.exDate)), dayNumber(template[0].exDate) + 365];
  const spacing = 365 / template.length;
  if (cycle.slice(1).some((day, i) => Math.abs(day - cycle[i] - spacing) > Math.max(16, spacing * 0.25))) return [];
  if (template.length === 1 && !past.some(d => Number(d.exDate.slice(0, 4)) === year - 2
    && Math.abs(Number(d.exDate.slice(5, 7)) - Number(template[0].exDate.slice(5, 7))) <= 1)) return [];
  // Do not keep projecting a pattern whose expected current-year event has already gone missing.
  for (const slot of template) {
    const projected = projectDate(slot.exDate, year);
    if (dayNumber(asOf) - dayNumber(projected) > 30 && !past.some(d =>
      Math.abs(dayNumber(d.exDate) - dayNumber(projected)) <= 30)) return [];
  }
  return template.map(slot => {
    const latest = past.filter(d => d.currency === slot.currency
      && d.exDate.slice(5, 7) === slot.exDate.slice(5, 7)).at(-1);
    return latest ?? slot;
  });
}

function projectDate(date: string, year: number): string {
  const month = Number(date.slice(5, 7));
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${date.slice(5, 7)}-${String(Math.min(Number(date.slice(8, 10)), lastDay)).padStart(2, "0")}`;
}

export function buildDividendDashboard(holdings: DividendHoldingHistory[], asOf: string): DividendDashboard {
  const currentYear = Number(asOf.slice(0, 4));
  const years = Array.from({ length: 6 }, (_, i) => currentYear - 4 + i);
  const from = `${years[0]}-01-01`, through = `${years.at(-1)}-12-31`;
  const grouped = new Map<string, DividendHoldingHistory>();
  for (const holding of holdings) {
    if (!Number.isFinite(holding.shares) || holding.shares <= 0) continue;
    const existing = grouped.get(holding.code);
    if (existing) existing.shares += holding.shares;
    else grouped.set(holding.code, { ...holding });
  }
  const entries: DividendDashboardEntry[] = [];
  const coverage: DividendDashboard["coverage"] = [];
  for (const holding of grouped.values()) {
    const unique = new Map(holding.history.filter(d => Number.isFinite(d.amount) && d.amount > 0)
      .map(d => [d.exDate, d]));
    const history = [...unique.values()].sort((a, b) => a.exDate.localeCompare(b.exDate));
    const pattern = holding.coverage.status === "complete" ? dividendForecastPattern(history, asOf) : [];
    coverage.push({ ...holding.coverage, code: holding.code, name: holding.name,
      forecastSupported: pattern.length > 0 || (history.length === 0 && holding.coverage.status === "complete") });
    const push = (div: Dividend, status: DividendEventStatus) => {
      if (div.exDate < from || div.exDate > through) return;
      entries.push({ code: holding.code, name: holding.name, shares: holding.shares,
        exDate: div.exDate, payDate: div.payDate, amountPerShare: div.amount,
        totalAmount: div.amount * holding.shares, currency: div.currency, status });
    };
    history.forEach(div => push(div, div.exDate <= asOf ? "historical" : "announced"));
    const candidates = [currentYear, currentYear + 1].flatMap(year => pattern.map(slot => ({
      ...slot, exDate: projectDate(slot.exDate, year), fiscalYear: year, payDate: null,
    })));
    // One published event replaces one nearest slot, including elapsed slots.
    // A late February announcement must not also suppress the March forecast.
    const matches = history.flatMap(div => candidates.map(candidate => ({
      actual: div.exDate, predicted: candidate.exDate,
      distance: Math.abs(dayNumber(div.exDate) - dayNumber(candidate.exDate)),
    })).filter(match => match.distance <= 15)).sort((a, b) => a.distance - b.distance);
    const matchedEvents = new Set<string>(), matchedPredictions = new Set<string>();
    for (const match of matches) {
      if (matchedEvents.has(match.actual) || matchedPredictions.has(match.predicted)) continue;
      matchedEvents.add(match.actual);
      matchedPredictions.add(match.predicted);
    }
    candidates.filter(div => div.exDate > asOf && !matchedPredictions.has(div.exDate)).forEach(div => push(div, "forecast"));
  }
  entries.sort((a, b) => a.exDate.localeCompare(b.exDate) || a.name.localeCompare(b.name));
  return { asOf, currentYear, years, entries, coverage };
}

/** Unknown exchange rates must not silently become a 1:1 conversion. */
export function convertDividendAmount(value: number, from: string, to: string, rates: Record<string, number>): number | null {
  const validRate = (code: string) => code === "EUR" || (Number.isFinite(rates[code]) && rates[code] > 0);
  if (from === to) return value;
  if (!validRate(from === "GBX" ? "GBP" : from) || !validRate(to)) return null;
  return convertCurrency(value, from, to, { ...rates, EUR: 1 });
}

export function summarizeDividendDashboard(data: DividendDashboard, currency: string, rates: Record<string, number>, reliableRates = true): DividendYearSummary[] {
  const summaries = data.years.map((year): DividendYearSummary => {
    const entries: DistributionEntry[] = data.entries.filter(e => Number(e.exDate.slice(0, 4)) === year).map(e => {
      const converted = convertDividendAmount(e.totalAmount, e.currency, currency, rates);
      return { ...e, id: `cash:${e.code}:${e.exDate}`, kind: "cash", displayAmount: converted === null ? null : Math.round((converted + Number.EPSILON) * 100) / 100,
        displayAmountPerShare: convertDividendAmount(e.amountPerShare, e.currency, currency, rates) };
    });
    for (const entry of data.securityDistributions ?? data.shareDistributions ?? []) {
      const date = "date" in entry ? entry.date : entry.exDate;
      if (Number(date.slice(0, 4)) !== year) continue;
      const converted = entry.totalAmount !== null && entry.currency ? convertDividendAmount(entry.totalAmount, entry.currency, currency, rates) : null;
      const amounts = { id: `shares:${entry.code}:${entry.id}`, payDate: entry.allocationDate,
        amountPerShare: null, displayAmountPerShare: null,
        displayAmount: converted === null ? null : Math.round((converted + Number.EPSILON) * 100) / 100 };
      entries.push("date" in entry ? { ...entry, ...amounts, kind: "security" } : { ...entry, ...amounts, kind: "shares" });
    }
    entries.sort((a, b) => distributionDate(a).localeCompare(distributionDate(b)) || a.name.localeCompare(b.name) || a.kind.localeCompare(b.kind));
    const months = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, total: 0, cashTotal: 0, shareTotal: 0,
      amounts: { historical: 0, announced: 0, forecast: 0 } }));
    const byCompany = new Map<string, DividendCompanySummary>();
    for (const entry of entries) {
      if (entry.displayAmount === null) continue;
      const month = months[Number(distributionDate(entry).slice(5, 7)) - 1];
      month.total += entry.displayAmount;
      if (entry.kind === "cash") month.cashTotal += entry.displayAmount;
      else month.shareTotal += entry.displayAmount;
      month.amounts[entry.status] += entry.displayAmount;
      const company = byCompany.get(entry.code) ?? { code: entry.code, name: entry.name, total: 0, contribution: 0, monthlyAmounts: Array.from({ length: 12 }, () => 0) };
      company.total += entry.displayAmount;
      company.monthlyAmounts[month.month - 1] += entry.displayAmount;
      byCompany.set(entry.code, company);
    }
    const total = months.reduce((sum, month) => sum + month.total, 0);
    const companies = [...byCompany.values()].sort((a, b) => b.total - a.total);
    companies.forEach(company => { company.contribution = total > 0 ? company.total / total * 100 : 0; });
    const end = year < data.currentYear ? `${year}-12-31` : new Date((dayNumber(data.asOf) - 1) * 86_400_000).toISOString().slice(0, 10);
    const complete = entries.every(e => e.displayAmount !== null && (e.currency === currency || reliableRates)
      && (e.kind === "cash" || e.quote?.status === "fresh")) && data.coverage.every(c =>
      c.status === "complete" && c.fromDate !== null && c.fromDate <= `${Math.min(year, data.currentYear)}-01-01`
      && c.throughDate !== null && c.throughDate >= end
      && (year < data.currentYear || c.announcementsAvailable !== false)
      && (year < data.currentYear || c.forecastSupported || (year === data.currentYear && data.asOf.endsWith("12-31"))))
      && (distributionCoverage(data) ?? []).every(c => distributionCoverageComplete(c, data, year))
      && data.coverage.every(c => distributionCoverage(data)?.some(shares => shares.code === c.code));
    const cashEntries = entries.filter(entry => entry.kind === "cash"), shareEntries = entries.filter(entry => entry.kind !== "cash");
    return { year, total, cashTotal: months.reduce((sum, month) => sum + month.cashTotal, 0),
      shareTotal: months.reduce((sum, month) => sum + month.shareTotal, 0), monthlyAverage: total / 12, changePercent: null,
      cashAvailable: cashEntries.length ? cashEntries.some(entry => entry.displayAmount !== null) : data.coverage.length === 0 || data.coverage.some(c => c.status !== "unavailable"),
      shareAvailable: shareEntries.length ? shareEntries.some(entry => entry.displayAmount !== null)
        : data.coverage.length === 0 || (distributionCoverage(data) ?? []).some(c => c.applicability === "not_applicable" || (c.status === "complete" && (year < data.currentYear || c.forecastSupported))),
      payerCount: new Set(entries.map(e => e.code)).size,
      complete, available: entries.length > 0 ? entries.some(e => e.displayAmount !== null)
        : data.coverage.length === 0 || data.coverage.some(c => c.status !== "unavailable"), months, companies, entries };
  });
  for (let i = 1; i < summaries.length; i++) {
    const current = summaries[i], previous = summaries[i - 1];
    if (current.complete && previous.complete && previous.total > 0) {
      current.changePercent = (current.total - previous.total) / previous.total * 100;
    }
  }
  return summaries;
}

export function dividendCompaniesForMonth(summary: DividendYearSummary, month: number | null): DividendCompanySummary[] {
  if (month === null) return summary.companies;
  const total = summary.months[month - 1].total;
  return summary.companies.map(company => ({ ...company, total: company.monthlyAmounts[month - 1],
    contribution: total > 0 ? company.monthlyAmounts[month - 1] / total * 100 : 0,
  })).filter(company => company.total > 0).sort((a, b) => b.total - a.total);
}
