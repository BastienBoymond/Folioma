import type { Locale } from "../i18n/types";

const tag = (locale: Locale) => (locale === "fr" ? "fr-FR" : "en-GB");

export function formatCurrency(locale: Locale, value: number, currency = "EUR", digits?: number): string {
  const maximumFractionDigits = digits ?? (Math.abs(value) >= 1000 ? 0 : 2);
  return new Intl.NumberFormat(tag(locale), { style: "currency", currency, minimumFractionDigits: maximumFractionDigits === 0 ? 0 : 2, maximumFractionDigits }).format(value);
}

export function formatPercent(locale: Locale, value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat(tag(locale), { style: "percent", signDisplay: "exceptZero", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value / 100);
}

export function formatSignedCurrency(locale: Locale, value: number, currency = "EUR"): string {
  return new Intl.NumberFormat(tag(locale), { style: "currency", currency, signDisplay: "exceptZero", maximumFractionDigits: 0 }).format(value);
}
