import type { CurrencyState, EnrichedStock, ManualAssetInput, ManualAssetKind, WealthCategory, WealthData, WealthPosition, WealthSummary } from "@folioma/shared-types";
import { ASSET_CATEGORY_LABELS, allocationColor } from "./allocation.js";
import { SUPPORTED_CURRENCIES } from "./currency.js";

export const MANUAL_ASSET_KINDS: Record<ManualAssetKind, string> = {
  livret_a: "Livret A", ldds: "LDDS", lep: "LEP", pel: "PEL", savings: "Autre épargne",
  cash: "Compte courant / liquidités", life_insurance: "Assurance-vie", retirement: "Épargne retraite",
  property: "Immobilier", other: "Autre actif",
};
export const WEALTH_CATEGORY_LABELS: Record<WealthCategory, string> = {
  ...ASSET_CATEGORY_LABELS, savings: "Épargne", cash: "Liquidités", life_insurance: "Assurance-vie",
  retirement: "Retraite", property: "Immobilier", other: "Autres actifs",
};
export const WEALTH_EXPLANATION = "Valeur de vos actifs avant déduction des dettes. Les montants saisis sont à actualiser manuellement. Ajoutez uniquement les actifs qui ne sont pas déjà comptabilisés dans vos portefeuilles.";

export function wealthScopeLabel(data: WealthData | null): string {
  if (!data) return "Portefeuille sélectionné et actifs manuels";
  const portfolio = data.portfolios[0];
  return portfolio ? `Portefeuille « ${portfolio.name} » et actifs manuels` : "Actifs manuels uniquement";
}

export function parseWealthAmount(text: string): number {
  const normalized = text.trim().replace(/[\s\u00a0\u202f]/g, "").replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return NaN;
  return Number(normalized);
}

export function validateManualAsset(input: ManualAssetInput): string | null {
  if (!input.name.trim() || input.name.trim().length > 100) return "Indiquez un nom de 1 à 100 caractères.";
  if (!Object.hasOwn(MANUAL_ASSET_KINDS, input.kind)) return "Choisissez un type d’actif.";
  if (!Number.isFinite(input.value) || input.value < 0 || input.value > Number.MAX_SAFE_INTEGER) return "Indiquez un montant positif ou nul valide.";
  if (!SUPPORTED_CURRENCIES.some(currency => currency === input.currency)) return "Choisissez une devise prise en charge.";
  return null;
}

function manualCategory(kind: ManualAssetKind): WealthCategory {
  switch (kind) {
    case "livret_a": case "ldds": case "lep": case "pel": return "savings";
    default: return kind;
  }
}

export function buildWealthSummary(data: WealthData, enriched: readonly EnrichedStock[], currency: CurrencyState): WealthSummary {
  const byId = new Map(enriched.map(stock => [stock.id, stock]));
  const converted = (value: number, from: string): number | null => {
    const amount = currency.convert(value, from);
    return Number.isFinite(amount) && amount >= 0 ? amount : null;
  };
  const positions: WealthPosition[] = data.portfolios.flatMap(portfolio => portfolio.stocks.map(stock => {
    const quote = byId.get(stock.id);
    return {
      id: `holding:${portfolio.id}:${stock.id}`, name: quote?.name ?? stock.code,
      category: quote?.assetCategory ?? (stock.assetType === "crypto" ? "crypto" : "unknown"),
      value: quote ? converted(quote.totalValue, quote.currency) : null, weight: null,
      currency: quote?.currency ?? null, updatedAt: quote?.quoteFetchedAt, quoteStatus: quote?.quoteStatus,
      source: { type: "holding" as const, portfolio: { id: portfolio.id, name: portfolio.name }, stock },
    };
  }));
  for (const asset of data.manualAssets) positions.push({
    id: `manual:${asset.id}`, name: asset.name, category: manualCategory(asset.kind),
    value: converted(asset.value, asset.currency), weight: null, currency: asset.currency,
    updatedAt: asset.updatedAt, source: { type: "manual", asset },
  });
  positions.sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || a.name.localeCompare(b.name, "fr") || a.id.localeCompare(b.id));
  const known = positions.filter(position => position.value !== null);
  const total = known.reduce((sum, position) => sum + position.value!, 0);
  for (const position of positions) position.weight = total > 0 && position.value !== null ? position.value / total : null;
  const groups = new Map<WealthCategory, WealthSummary["groups"][number]>();
  for (const position of known) {
    if (!position.value) continue;
    const label = WEALTH_CATEGORY_LABELS[position.category];
    const group = groups.get(position.category) ?? { category: position.category, label, color: allocationColor(label), value: 0, weight: 0 };
    group.value += position.value;
    groups.set(position.category, group);
  }
  const partial = known.length !== positions.length;
  const notices: string[] = [];
  if (partial) notices.push("Valorisation partielle : certains actifs n’ont pas de cours ou de conversion disponible. Le total et les proportions portent sur la valeur connue.");
  if (positions.some(position => position.quoteStatus === "stale")) notices.push("Certains placements utilisent leur dernier cours connu. Consultez la date dans le détail.");
  if (positions.some(position => position.currency && position.currency !== currency.displayCurrency)) {
    if (currency.status === "stale") notices.push("Taux de change anciens : les montants convertis sont indicatifs.");
    if (currency.status === "unavailable") notices.push("Taux de change indisponibles.");
    if (currency.status === "loading") notices.push("Actualisation des taux de change en cours.");
  }
  return { totalValue: known.length || positions.length === 0 ? total : null, partial, positions,
    groups: [...groups.values()].map(group => ({ ...group, weight: group.value / total })).sort((a, b) => b.value - a.value), notices };
}
