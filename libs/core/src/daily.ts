import type { EnrichedStock, PortfolioSummary } from "@folioma/shared-types";
import { formatCurrencyChange } from "./currency.js";

export const DAILY_BASIS_LABEL = "Depuis minuit, heure locale";
export const DAILY_PARTIAL_EXPLANATION = "Montant et pourcentage sur les positions disponibles uniquement.";

export function dailyCoverageLabel(summary: PortfolioSummary): string | null {
  const coverage = summary.dailyCoverage;
  if (!coverage || coverage.available === coverage.total) return null;
  if (coverage.available === 0) return "Jour indisponible";
  return `Partiel · ${coverage.available}/${coverage.total} positions`;
}

export function dailyUnavailableReason(stock: EnrichedStock): string | null {
  if (Number.isFinite(dailyValue(stock))) return null;
  if (stock.quoteStatus !== "fresh") return "Actualisation du cours indisponible.";
  if (stock.daily?.dayStartAt !== localDay().dayStartAt) return "Données du jour en attente d’actualisation.";
  return "Référence de minuit indisponible.";
}

/** Native Date handles the device timezone, including 23/25-hour days. */
export function localDay(now = Date.now()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { dayStartAt: start.toISOString(), dayEndAt: end.toISOString() };
}

export function dailyValue(stock: EnrichedStock, dayStartAt = localDay().dayStartAt): number {
  const daily = stock.daily;
  return stock.quoteStatus === "fresh" && daily?.dayStartAt === dayStartAt && daily.status === "available" &&
    typeof daily.value === "number" && Number.isFinite(daily.value) &&
    typeof daily.percent === "number" && Number.isFinite(daily.percent)
    ? daily.value : NaN;
}

export function dailyPercent(stock: EnrichedStock, dayStartAt = localDay().dayStartAt): number {
  return Number.isFinite(dailyValue(stock, dayStartAt)) ? stock.daily!.percent! : NaN;
}

export function formatDailyPercent(percent: number): string {
  return Number.isFinite(percent) ? `${percent > 0 ? "+" : ""}${percent.toFixed(2)}%` : "—";
}

export function formatDailyChange(value: number, percent: number, currency: string): string {
  if (!Number.isFinite(value) || !Number.isFinite(percent)) return "—";
  const text = formatCurrencyChange(value, percent, currency);
  return value === 0 ? text.replaceAll("+", "") : text;
}

export function lastSessionLabel(stock: EnrichedStock): string | null {
  const session = stock.lastSession;
  if (!session || stock.assetType === "crypto") return null;
  const [year, month, day] = session.date.split("-");
  return `Dernière séance · ${day}/${month}/${year} : ${formatDailyPercent(session.percent)}`;
}

/** Tick immediately at midnight; also detect timezone changes without a reload. */
export function watchLocalDay(onChange: () => void, now = Date.now) {
  let day = localDay(now());
  let zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  let timer: ReturnType<typeof setTimeout>;
  let stopped = false;
  const check = () => {
    const next = localDay(now());
    const nextZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (next.dayStartAt !== day.dayStartAt || nextZone !== zone) {
      day = next;
      zone = nextZone;
      onChange();
      return true;
    }
    return false;
  };
  const schedule = () => {
    timer = setTimeout(() => { check(); if (!stopped) schedule(); }, Math.max(1, Math.min(30_000, Date.parse(localDay(now()).dayEndAt) - now())));
  };
  schedule();
  return { check, stop: () => { stopped = true; clearTimeout(timer); } };
}
