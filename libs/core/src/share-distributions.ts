import type {
  DividendDashboard, DistributionEntry, ShareDistributionEvent, ShareDistributionHolding,
  ShareDistributionRatio, ShareDistributionEntry, ShareDistributionCoverage,
  SecurityDistributionEntry, SecurityDistributionEvent, SecurityDistributionCoverage,
} from "@folioma/shared-types";
import { formatCurrency } from "./currency.js";

const day = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;
const shiftYear = (date: string, years: number) => {
  const year = Number(date.slice(0, 4)) + years, month = Number(date.slice(5, 7));
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${date.slice(5, 7)}-${String(Math.min(Number(date.slice(8, 10)), lastDay)).padStart(2, "0")}`;
};
export function validShareRatio(ratio: ShareDistributionRatio | null): ratio is ShareDistributionRatio {
  return ratio !== null && Number.isFinite(ratio.newShares) && ratio.newShares > 0
    && Number.isFinite(ratio.existingShares) && ratio.existingShares > 0;
}

/** Three completed, consistent operations; announcements never train the pattern. */
export function shareDistributionPattern(events: ShareDistributionEvent[], asOf: string): { last: ShareDistributionEvent; years: number } | null {
  const past = [...new Map(events.filter(event => event.exDate <= asOf).map(event => [event.exDate, event])).values()]
    .sort((a, b) => a.exDate.localeCompare(b.exDate)).slice(-3);
  if (past.length !== 3 || past.some(event => !validShareRatio(event.ratio))) return null;
  const ratio = past[2].ratio!;
  if (past.some(event => event.ratio!.newShares * ratio.existingShares !== ratio.newShares * event.ratio!.existingShares)) return null;
  const years = [1, 2].find(interval => past.slice(1).every((event, index) =>
    Math.abs(day(event.exDate) - day(shiftYear(past[index].exDate, interval))) <= 30));
  if (!years || day(asOf) - day(shiftYear(past[2].exDate, years)) > 30) return null;
  return { last: past[2], years };
}

export function buildShareDistributions(holdings: ShareDistributionHolding[], asOf: string): Required<Pick<DividendDashboard, "shareDistributions" | "shareDistributionCoverage">> {
  const year = Number(asOf.slice(0, 4)), from = `${year - 4}-01-01`, through = `${year + 1}-12-31`;
  const grouped = new Map<string, ShareDistributionHolding>();
  for (const holding of holdings) {
    if (!Number.isFinite(holding.shares) || holding.shares <= 0) continue;
    const existing = grouped.get(holding.code);
    if (existing) existing.shares += holding.shares;
    else grouped.set(holding.code, { ...holding });
  }
  const shareDistributions: ShareDistributionEntry[] = [], shareDistributionCoverage: ShareDistributionCoverage[] = [];
  for (const holding of grouped.values()) {
    const events = [...new Map(holding.events.map(event => [event.id, event])).values()].sort((a, b) => a.exDate.localeCompare(b.exDate));
    const pattern = holding.coverage.status === "complete" && holding.coverage.announcementsAvailable !== false
      ? shareDistributionPattern(events, asOf) : null;
    shareDistributionCoverage.push({ ...holding.coverage, code: holding.code, name: holding.name,
      forecastSupported: pattern !== null || (events.length === 0 && holding.coverage.status === "complete") });
    const append = (event: ShareDistributionEvent, status: ShareDistributionEntry["status"]) => {
      if (event.exDate < from || event.exDate > through) return;
      const raw = validShareRatio(event.ratio) ? holding.shares * event.ratio.newShares / event.ratio.existingShares : null;
      const quantity = raw !== null && Number.isFinite(raw) ? Math.round(raw * 1e12) / 1e12 : null;
      const wholeShares = quantity === null ? null : Math.floor(quantity);
      const fractionalShares = quantity === null ? null : Math.round((quantity - wholeShares!) * 1e12) / 1e12;
      const quote = holding.quote && Number.isFinite(holding.quote.price) && holding.quote.price > 0 ? holding.quote : null;
      const value = quantity !== null && quote ? quantity * quote.price : null;
      shareDistributions.push({ ...event, code: holding.code, name: holding.name, shares: holding.shares,
        quantity, wholeShares, fractionalShares, quote, currency: quote?.currency ?? null,
        totalAmount: value !== null && Number.isFinite(value) ? value : null, status });
    };
    events.forEach(event => append(event, event.exDate <= asOf ? "historical" : "announced"));
    if (pattern) {
      for (let date = shiftYear(pattern.last.exDate, pattern.years); date <= through; date = shiftYear(date, pattern.years)) {
        if (date <= asOf || events.some(event => Math.abs(day(event.exDate) - day(date)) <= 30)) continue;
        append({ ...pattern.last, id: `${pattern.last.isin}:${pattern.last.market}:${date}:forecast`, exDate: date, allocationDate: null }, "forecast");
      }
    }
  }
  shareDistributions.sort((a, b) => a.exDate.localeCompare(b.exDate) || a.name.localeCompare(b.name));
  return { shareDistributions, shareDistributionCoverage };
}

export function distributionDate(entry: DistributionEntry): string {
  return entry.kind === "security" ? entry.date : entry.exDate;
}

export function buildSecurityDistributions(holdings: ShareDistributionHolding[], asOf: string): Required<Pick<DividendDashboard, "securityDistributions" | "securityDistributionCoverage">> {
  const grouped = new Map<string, ShareDistributionHolding>();
  for (const holding of holdings) {
    if (!Number.isFinite(holding.shares) || holding.shares <= 0) continue;
    const previous = grouped.get(holding.code);
    if (previous) previous.shares += holding.shares;
    else grouped.set(holding.code, { ...holding });
  }
  const securityDistributions: SecurityDistributionEntry[] = [], securityDistributionCoverage: SecurityDistributionCoverage[] = [];
  const year = Number(asOf.slice(0, 4));
  for (const holding of grouped.values()) {
    const coverage = holding.securityCoverage ?? { ...holding.coverage, applicability: "applicable" as const };
    const events = holding.securityEvents ?? holding.events.map((event): SecurityDistributionEvent => {
      const security = { isin: event.isin, market: event.market, symbol: holding.code, name: holding.name };
      return { ...event, type: "bonus", heldSecurity: security, receivedSecurity: security };
    });
    const bonuses = events.filter(event => event.type === "bonus" && event.exDate !== null).map(event => ({
      ...event, isin: event.heldSecurity.isin ?? "", market: event.heldSecurity.market, exDate: event.exDate!,
    }));
    const legacy = buildShareDistributions([{ ...holding, events: bonuses,
      coverage: { ...coverage, reason: coverage.reason === "unclassified_event" ? undefined : coverage.reason } }], asOf);
    securityDistributionCoverage.push({ ...coverage, code: holding.code, name: holding.name,
      forecastSupported: coverage.applicability === "not_applicable" || legacy.shareDistributionCoverage[0].forecastSupported });
    if (coverage.applicability === "not_applicable") continue;
    const forecasts: SecurityDistributionEvent[] = legacy.shareDistributions.filter(event => event.status === "forecast").map(event => {
      const security = { isin: event.isin, market: event.market, symbol: holding.code, name: holding.name };
      return { ...event, type: "bonus", heldSecurity: security, receivedSecurity: security };
    });
    for (const event of [...new Map([...events, ...forecasts].map(event => [event.id, event])).values()]) {
      const date = event.exDate ?? event.allocationDate;
      if (!date || date < `${year - 4}-01-01` || date > `${year + 1}-12-31`) continue;
      const raw = validShareRatio(event.ratio) ? holding.shares * event.ratio.newShares / event.ratio.existingShares : null;
      const quantity = raw !== null && Number.isFinite(raw) ? Math.round(raw * 1e12) / 1e12 : null;
      const wholeShares = quantity === null ? null : Math.floor(quantity);
      const candidate = event.type === "bonus" ? holding.quote : holding.recipientQuotes?.[event.receivedSecurity.symbol];
      const quote = candidate && Number.isFinite(candidate.price) && candidate.price > 0 ? candidate : null;
      const value = quantity !== null && quote ? quantity * quote.price : null;
      securityDistributions.push({ ...event, date, dateBasis: event.exDate ? "ex_date" : "allocation_date",
        code: holding.code, name: holding.name, shares: holding.shares, quantity, wholeShares,
        fractionalShares: quantity === null ? null : Math.round((quantity - wholeShares!) * 1e12) / 1e12,
        quote, currency: quote?.currency ?? null, totalAmount: value !== null && Number.isFinite(value) ? value : null,
        status: forecasts.includes(event) ? "forecast" : date <= asOf ? "historical" : "announced" });
    }
  }
  securityDistributions.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  return { securityDistributions, securityDistributionCoverage };
}

export function distributionCoverage(data: DividendDashboard): SecurityDistributionCoverage[] | undefined {
  return data.securityDistributionCoverage ?? data.shareDistributionCoverage?.map(item => ({ ...item, applicability: "applicable" }));
}

function distributionHistoryComplete(item: SecurityDistributionCoverage, data: DividendDashboard, year: number): boolean {
  const end = year < data.currentYear ? `${year}-12-31` : new Date((day(data.asOf) - 1) * 86_400_000).toISOString().slice(0, 10);
  return item.status === "complete" && item.fromDate !== null && item.fromDate <= `${Math.min(year, data.currentYear)}-01-01`
    && item.throughDate !== null && item.throughDate >= end;
}

export function distributionCoverageComplete(item: SecurityDistributionCoverage, data: DividendDashboard, year: number): boolean {
  if (item.applicability === "not_applicable") return true;
  return distributionHistoryComplete(item, data, year)
    && (year < data.currentYear || (item.announcementsAvailable !== false
      && (item.forecastSupported || (year === data.currentYear && data.asOf.endsWith("12-31")))));
}

export function shareDistributionApplicabilityLabel(data: DividendDashboard): string | null {
  const names = distributionCoverage(data)?.filter(item => item.applicability === "not_applicable").map(item => item.name) ?? [];
  return names.length ? `Distributions en titres — Non applicable : ${names.join(", ")}.` : null;
}

const quantityLabel = (value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 6 });
export function distributionEntryDetails(entry: DistributionEntry, displayCurrency: string) {
  if (entry.kind === "cash") return {
    type: "Dividende en espèces",
    basis: entry.displayAmountPerShare === null ? "—" : formatCurrency(entry.displayAmountPerShare, displayCurrency),
    quantity: quantityLabel(entry.shares),
    note: entry.currency !== displayCurrency ? `${formatCurrency(entry.amountPerShare, entry.currency)} ${entry.currency} par action` : "",
    payment: "Paiement prévu",
    dateLabel: "Détachement",
    recipient: "",
  };
  const date = entry.quote?.asOf.slice(0, 10).split("-").reverse().join("/");
  return {
    type: entry.kind === "security" && entry.type === "spin_off" ? "Distribution de titres — scission" : "Actions gratuites",
    basis: entry.ratio ? `${quantityLabel(entry.ratio.newShares)} pour ${quantityLabel(entry.ratio.existingShares)}` : "Ratio indisponible",
    quantity: entry.wholeShares === null ? "Quantité indisponible" : `${quantityLabel(entry.wholeShares)} action${entry.wholeShares > 1 ? "s" : ""}${entry.fractionalShares ? ` + ${quantityLabel(entry.fractionalShares)} rompu` : ""}`,
    note: entry.quote ? `Cours : ${formatCurrency(entry.quote.price, entry.quote.currency)} ${entry.quote.currency} au ${date}${entry.quote.status === "stale" ? " · cours ancien" : ""}` : "Cours indisponible",
    payment: "Attribution",
    dateLabel: entry.kind === "security" && entry.dateBasis === "allocation_date" ? "Attribution" : "Détachement",
    recipient: entry.kind === "security" && entry.type === "spin_off"
      ? `Titres reçus : ${entry.receivedSecurity.name} (${entry.receivedSecurity.symbol})` : "",
  };
}

export const DISTRIBUTION_EXPLANATION = "Estimations aux quantités actuelles, hors fiscalité et réinvestissement. Les titres reçus et rompus sont valorisés à leur cours actuel, y compris pour les années passées ; les montants varient avec ce cours. Cette valeur n’est pas un encaissement et le total ne mesure pas la performance du portefeuille. Les rompus sont indicatifs et peuvent différer du règlement du courtier. Les historiques ne représentent pas les paiements reçus. En l’absence de date de détachement vérifiée, la date d’attribution est utilisée et signalée. Prévisions indicatives, sans garantie d’attribution ; les scissions ne sont pas extrapolées. Primes de fidélité au nominatif et choix de paiement en actions non inclus.";

export function shareDistributionCoverageLabel(data: DividendDashboard, year: number): string | null {
  const all = distributionCoverage(data);
  if (!all) return data.coverage.length ? "Distributions en titres : données indisponibles." : null;
  const applicable = all.filter(item => item.applicability !== "not_applicable");
  const unsupported = applicable.filter(item => item.reason === "unsupported_market");
  const unavailable = applicable.filter(item => item.reason !== "unsupported_market"
    && (item.status === "unavailable" || item.reason === "source_unavailable"));
  const available = applicable.filter(item => !unsupported.includes(item) && !unavailable.includes(item));
  const history = available.filter(item => !distributionHistoryComplete(item, data, year));
  const forecasts = available.filter(item => year >= data.currentYear && !item.forecastSupported && !(year === data.currentYear && data.asOf.endsWith("12-31")));
  const announcements = available.filter(item => year >= data.currentYear && item.announcementsAvailable === false);
  const unclassified = available.filter(item => item.reason === "unclassified_event");
  const absent = data.coverage.filter(item => !all.some(shares => shares.code === item.code));
  const interval = (item: SecurityDistributionCoverage) => item.fromDate && item.throughDate
    ? `${item.name} (du ${item.fromDate.split("-").reverse().join("/")} au ${item.throughDate.split("-").reverse().join("/")})` : item.name;
  const notes = [
    unsupported.length ? `Marchés non couverts : ${unsupported.map(item => item.name).join(", ")}.` : "",
    unavailable.length ? `Sources indisponibles : ${unavailable.map(item => item.name).join(", ")}.` : "",
    history.length ? `Historique partiel : ${history.map(interval).join(", ")}.` : "",
    unclassified.length ? `Opérations non classées : ${unclassified.map(item => item.name).join(", ")}.` : "",
    announcements.length ? `Annonces indisponibles : ${announcements.map(item => item.name).join(", ")}.` : "",
    forecasts.length ? `Prévisions non disponibles : ${forecasts.map(item => item.name).join(", ")}.` : "",
    absent.length ? `Données indisponibles : ${absent.map(item => item.name).join(", ")}.` : "",
  ].filter(Boolean);
  return notes.length ? `Distributions en titres — ${notes.join(" ")} Ces données manquantes ne signifient pas une absence d’attribution.` : null;
}
