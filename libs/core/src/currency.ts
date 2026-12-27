// Legacy quote metadata fallback only. New quotes carry explicit price-header currency.

const EXCHANGE_TO_CURRENCY: Record<string, string> = {
  // US exchanges
  "NYSE":    "USD",
  "NASDAQ":  "USD",
  "AMEX":    "USD",
  "BATS":    "USD",
  // European
  "Euronext Paris":    "EUR",
  "Euronext Amsterdam": "EUR",
  "Euronext Brussels": "EUR",
  "Euronext Lisbon":   "EUR",
  "Xetra":             "EUR",
  "Frankfurt":         "EUR",
  "Milan":             "EUR",
  "Madrid":            "EUR",
  "Helsinki":          "EUR",
  "Vienna":            "EUR",
  "Oslo Bors":         "NOK",
  "Stockholm":         "SEK",
  "Copenhagen":        "DKK",
  "SIX Swiss Exchange": "CHF",
  // Asia-Pacific
  "Tokyo Stock Exchange":  "JPY",
  "Hong Kong Stock Exchange": "HKD",
  "Singapore Exchange":    "SGD",
  "Korea Exchange":        "KRW",
  "Shanghai Stock Exchange": "CNY",
  "Shenzhen Stock Exchange": "CNY",
  "Australian Securities Exchange": "AUD",
  "Toronto Stock Exchange": "CAD",
};

const ISIN_PREFIX_TO_CURRENCY: Record<string, string> = {
  US: "USD",
  CA: "CAD",
  GB: "GBP",
  CH: "CHF",
  JP: "JPY",
  AU: "AUD",
  DK: "DKK",
  SE: "SEK",
  NO: "NOK",
  HK: "HKD",
  SG: "SGD",
  KR: "KRW",
  CN: "CNY",
  NZ: "NZD",
  MX: "MXN",
  ZA: "ZAR",
  BR: "BRL",
  IN: "INR",
  TW: "TWD",
  // Eurozone countries → EUR
  FR: "EUR", DE: "EUR", NL: "EUR", IT: "EUR", ES: "EUR",
  AT: "EUR", FI: "EUR", PT: "EUR", BE: "EUR", IE: "EUR",
  LU: "EUR", GR: "EUR", SK: "EUR", SI: "EUR", CY: "EUR",
  MT: "EUR", EE: "EUR", LV: "EUR", LT: "EUR",
};

/**
 * Derive the native trading currency of a stock.
 * Uses exchange name first (most reliable), falls back to ISIN prefix.
 */
export function isinToCurrency(isin?: string, isCrypto = false, exchange?: string): string {
  if (isCrypto) return "EUR"; // Binance prices are converted to EUR by the crypto crawler

  // 1. Exchange name — exact match or partial match for known exchanges
  if (exchange) {
    const exact = EXCHANGE_TO_CURRENCY[exchange];
    if (exact) return exact;
    // partial match (e.g. "Euronext Paris - SRD" → "EUR")
    for (const [key, cur] of Object.entries(EXCHANGE_TO_CURRENCY)) {
      if (exchange.includes(key) || key.includes(exchange)) return cur;
    }
  }

  // 2. ISIN prefix fallback
  if (!isin) return "EUR";
  const prefix = isin.slice(0, 2).toUpperCase();
  return ISIN_PREFIX_TO_CURRENCY[prefix] ?? "EUR";
}

// ── Formatting ───────────────────────────────────────────────────────

const formatters = new Map<string, Intl.NumberFormat>();

/** Format a monetary value in the given ISO 4217 currency code. */
export function formatCurrency(value: number, currency: string): string {
  if (!Number.isFinite(value)) return "Indisponible";
  // GBX (pence) is not a valid ISO 4217 code — display as GBP
  const isoCurrency = currency === "GBX" ? "GBP" : currency;
  let fmt = formatters.get(isoCurrency);
  if (!fmt) {
    fmt = new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: isoCurrency,
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    formatters.set(isoCurrency, fmt);
  }
  return fmt.format(value);
}

/** Preserve the original PRU precision and make its purchase currency explicit. */
export function formatPurchasePrice(value: number, currency: string): string {
  if (!Number.isFinite(value)) return "Indisponible";
  return `${value.toLocaleString("fr-FR", { maximumFractionDigits: 20 })} ${currency}`;
}

/** Format a value change with sign, converted to the given currency. */
export function formatCurrencyChange(value: number, pct: number, currency: string): string {
  if (!Number.isFinite(value) || !Number.isFinite(pct)) return "Indisponible";
  const sign = value >= 0 ? "+" : "";
  return `${sign}${formatCurrency(value, currency)} (${sign}${pct.toFixed(2)}%)`;
}

// ── Conversion ───────────────────────────────────────────────────────

/**
 * Convert a monetary value between currencies using ECB-style rates.
 * @param rates  Base EUR object: rates["USD"] = 1.09 means 1 EUR = 1.09 USD
 */
export function convertCurrency(
  value: number,
  fromCurrency: string,
  toCurrency: string,
  rates: Record<string, number>,
): number {
  if (fromCurrency === toCurrency) return value;
  // GBX = pence sterling (GBP/100) — convert to GBP first, then continue
  if (fromCurrency === "GBX") return convertCurrency(value / 100, "GBP", toCurrency, rates);
  if (toCurrency === "GBX") return convertCurrency(value, fromCurrency, "GBP", rates) * 100;
  const fromRate = fromCurrency === "EUR" ? 1 : rates[fromCurrency];
  const toRate = toCurrency === "EUR" ? 1 : rates[toCurrency];
  if (!Number.isFinite(fromRate) || fromRate <= 0 || !Number.isFinite(toRate) || toRate <= 0) return NaN;
  // value (fromCurrency) → EUR → toCurrency
  return (value / fromRate) * toRate;
}

// ── Constants ────────────────────────────────────────────────────────

export const SUPPORTED_CURRENCIES = [
  "EUR", "USD", "GBP", "CHF", "JPY", "CAD", "AUD",
  "HKD", "SGD", "KRW", "CNY", "SEK", "NOK", "DKK",
  "NZD", "MXN", "BRL", "INR", "ZAR", "TWD",
] as const;
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

/** Fallback rates (approximate) used when the exchange-rate API is unreachable. */
export const FALLBACK_RATES: Record<string, number> = {
  EUR: 1,
  USD: 1.09,
  GBP: 0.85,
  GBX: 85, // pence sterling = GBP/100
  CHF: 0.94,
  JPY: 162,
  CAD: 1.47,
  AUD: 1.69,
  DKK: 7.46,
  SEK: 11.5,
  NOK: 11.8,
  HKD: 8.5,
  SGD: 1.47,
  KRW: 1470,
  CNY: 7.9,
  NZD: 1.82,
  MXN: 21.5,
  ZAR: 20.5,
  BRL: 5.4,
  INR: 91,
  TWD: 35,
};
