import type { CurrencyState, EnrichedStock, HoldingInput, HoldingSort, UserStock } from "@folioma/shared-types";
import { SUPPORTED_CURRENCIES } from "./currency.js";

export function parseHoldingAmount(text: string): number {
  const value = text.trim().replace(/[\s\u00a0\u202f]/g, "").replace(",", ".");
  // String(number) uses exponents for very small existing crypto quantities.
  return /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value) ? Number(value) : NaN;
}

export function validateHoldingInput(input: HoldingInput): Partial<Record<keyof HoldingInput, string>> {
  const errors: Partial<Record<keyof HoldingInput, string>> = {};
  if (!input.code.trim()) errors.code = "Sélectionnez un actif ou saisissez son code.";
  if (!Number.isFinite(input.shares) || input.shares <= 0) errors.shares = "Indiquez une quantité supérieure à zéro.";
  if (!Number.isFinite(input.costBasis) || input.costBasis < 0) errors.costBasis = "Indiquez un prix positif ou nul.";
  if (![...SUPPORTED_CURRENCIES, "GBX"].some(code => code === input.costBasisCurrency)) errors.costBasisCurrency = "Choisissez une devise prise en charge.";
  return errors;
}

export type HoldingFilter = "all" | "stock" | "fund" | "crypto";

export function holdingCategory(stock: UserStock, quote?: EnrichedStock): Exclude<HoldingFilter, "all"> {
  if (stock.assetType === "crypto") return "crypto";
  if (quote?.assetCategory === "fund" || quote?.assetCategory === "commodity" || quote?.sector === "ETF") return "fund";
  return "stock";
}

export function filterHoldings(stocks: UserStock[], quotes: EnrichedStock[], query: string, filter: HoldingFilter): UserStock[] {
  const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr");
  const needle = normalize(query.trim());
  const byId = new Map(quotes.map(quote => [quote.id, quote]));
  return stocks.filter(stock => {
    const quote = byId.get(stock.id);
    return (filter === "all" || holdingCategory(stock, quote) === filter) && normalize(`${stock.code} ${quote?.name ?? ""}`).includes(needle);
  });
}

const holdingNameCollator = new Intl.Collator("fr", { sensitivity: "base" });

export function sortHoldings(
  stocks: readonly UserStock[],
  quotes: readonly EnrichedStock[],
  sort: HoldingSort | null,
  convert: CurrencyState["convert"],
): UserStock[] {
  if (!sort) return [...stocks];
  const byId = new Map(quotes.map(quote => [quote.id, quote]));
  const direction = sort.direction === "asc" ? 1 : -1;
  if (sort.key === "name") {
    return [...stocks].sort((a, b) => direction * holdingNameCollator.compare(byId.get(a.id)?.name ?? a.code, byId.get(b.id)?.name ?? b.code));
  }

  return stocks.map(stock => {
    const quote = byId.get(stock.id);
    const value = sort.key === "shares" ? stock.shares
      : sort.key === "costBasis" ? convert(stock.costBasis, stock.costBasisCurrency ?? "EUR")
      : quote ? convert(quote.totalValue, quote.currency) : NaN;
    return { stock, value };
  }).sort((a, b) => {
    const aAvailable = Number.isFinite(a.value), bAvailable = Number.isFinite(b.value);
    if (!aAvailable || !bAvailable) return aAvailable ? -1 : bAvailable ? 1 : 0;
    return direction * (a.value - b.value);
  }).map(({ stock }) => stock);
}
