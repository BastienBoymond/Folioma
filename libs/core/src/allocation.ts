import type {
  AllocationDetails, AllocationDimension, AllocationGroup, AllocationPosition, AllocationSummary,
  AssetCategory, AssetFilter, CurrencyState, EnrichedStock, UserStock,
} from "@folioma/shared-types";
import { commoditySector } from "./asset-category.js";
import { ETF_CATALOG } from "./etf-fees.js";
import { holdingIsin } from "./company-identities.js";

export const ASSET_CATEGORY_LABELS: Record<AssetCategory, string> = {
  stock: "Actions", fund: "Fonds / ETF", commodity: "Matières premières", crypto: "Crypto", unknown: "Non classé",
};
export const ALLOCATION_DIMENSIONS: { key: AllocationDimension; title: string; description: string }[] = [
  { key: "category", title: "Catégories d’actifs", description: "Les grandes composantes de votre portefeuille" },
  { key: "sector", title: "Secteurs", description: "Activités de vos actions. Les ETF restent regroupés." },
  { key: "country", title: "Pays", description: "Pays de vos actions, d’après leur ISIN. Pour les pays des entreprises dans vos ETF, ouvrez la Vue consolidée." },
  { key: "currency", title: "Devises de cotation", description: "Devises utilisées pour les cours, pas celles de toutes les entreprises dans vos ETF." },
];
const PALETTE = ["#e94560", "#4a9eff", "#50fa7b", "#ffb347", "#c084fc", "#fb7185", "#34d399", "#fbbf24", "#60a5fa", "#a78bfa", "#f472b6", "#2dd4bf"];
const CATEGORY_COLORS: Record<AssetCategory, string> = {
  stock: "#4a9eff", fund: "#c084fc", commodity: "#fbbf24", crypto: "#e94560", unknown: "#8892b0",
};

export function allocationColor(label: string): string {
  if (label === "Non renseigné") return "#8892b0";
  const category = (Object.keys(ASSET_CATEGORY_LABELS) as AssetCategory[]).find(key => ASSET_CATEGORY_LABELS[key] === label);
  if (category) return CATEGORY_COLORS[category];
  if (label === "Or") return CATEGORY_COLORS.commodity;
  if (label === "ETF") return CATEGORY_COLORS.fund;
  let hash = 0;
  for (const character of label) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

export function formatAllocationPercent(weight: number | null): string {
  if (weight === null || !Number.isFinite(weight)) return "—";
  if (weight > 0 && weight < 0.001) return "< 0,1 %";
  return `${(weight * 100).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
}

function categoryFor(stock: UserStock, enriched?: EnrichedStock): AssetCategory {
  if (stock.assetType === "crypto") return "crypto";
  if (ETF_CATALOG.some(entry => entry.isin === holdingIsin(enriched ?? stock))) return "fund";
  if (enriched?.assetCategory) return enriched.assetCategory;
  if (commoditySector(stock.code)) return "commodity";
  if (enriched?.sector === "ETF" || enriched?.country === "Fonds / ETF") return "fund";
  return enriched?.sector?.trim() ? "stock" : "unknown";
}

function buildGroups(positions: AllocationPosition[], dimension: AllocationDimension, total: number): AllocationGroup[] {
  const groups = new Map<string, AllocationGroup>();
  for (const position of positions) {
    const label = dimension === "category" ? ASSET_CATEGORY_LABELS[position.category] : position[dimension] ?? "Non renseigné";
    let group = groups.get(label);
    if (!group) {
      group = { id: `${dimension}:${label}`, dimension, label, value: 0, weight: 0, color: allocationColor(label), positionIds: [] };
      groups.set(label, group);
    }
    group.value += position.value ?? 0;
    group.positionIds.push(position.stock.id);
  }
  return Array.from(groups.values()).filter(group => group.value > 0).map(group => ({ ...group, weight: group.value / total }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "fr"));
}

export function buildAllocationSummary(
  holdings: readonly UserStock[], stocks: readonly EnrichedStock[], currency: CurrencyState, filter: AssetFilter = "all",
): AllocationSummary {
  const byId = new Map(stocks.map(stock => [stock.id, stock]));
  const positions: AllocationPosition[] = holdings.filter(stock => filter === "all" || (filter === "crypto" ? stock.assetType === "crypto" : stock.assetType !== "crypto"))
    .map(stock => {
      const enriched = byId.get(stock.id);
      const category = categoryFor(stock, enriched);
      const converted = enriched ? currency.convert(enriched.totalValue, enriched.currency) : NaN;
      return {
        stock, name: enriched?.name || stock.code, category,
        sector: category === "fund" ? "ETF" : (category === "commodity" ? enriched?.sector || commoditySector(stock.code) : enriched?.sector)?.trim() || "Non renseigné",
        country: category === "fund" || category === "commodity" || category === "crypto"
          ? ASSET_CATEGORY_LABELS[category] : enriched?.country?.trim() || "Non renseigné",
        currency: enriched?.currency || null,
        value: Number.isFinite(converted) && converted >= 0 ? converted : null,
        weight: null, quoteStatus: enriched?.quoteStatus, quoteFetchedAt: enriched?.quoteFetchedAt,
      };
    });
  positions.sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || a.name.localeCompare(b.name, "fr") || a.stock.id.localeCompare(b.stock.id));
  const valuedCount = positions.filter(position => position.value !== null).length;
  const knownTotal = positions.reduce((sum, position) => sum + (position.value ?? 0), 0);
  for (const position of positions) position.weight = knownTotal > 0 && position.value !== null ? position.value / knownTotal : null;
  const totalValue = valuedCount > 0 || positions.length === 0 ? knownTotal : null;
  const topPositions = positions.filter(position => position.value !== null && position.value > 0).slice(0, 5);
  const partial = valuedCount !== positions.length;
  const missing = positions.length - valuedCount;
  const notices: string[] = [];
  if (partial) notices.push(`Valorisation partielle : ${missing} position${missing > 1 ? "s" : ""} sans cours ou conversion disponible. Les poids portent sur la valeur connue.`);
  const staleCount = positions.filter(position => position.quoteStatus === "stale").length;
  if (staleCount) notices.push(`${staleCount} position${staleCount > 1 ? "s" : ""} valorisée${staleCount > 1 ? "s" : ""} au dernier cours connu. La date figure dans le détail.`);
  if (positions.some(position => position.currency && position.currency !== currency.displayCurrency)) {
    if (currency.status === "stale") notices.push(`Taux de change anciens${currency.updatedAt ? ` du ${new Date(currency.updatedAt).toLocaleString("fr-FR")}` : ""}.`);
    if (currency.status === "loading") notices.push("Actualisation des taux de change en cours.");
    if (currency.status === "unavailable") notices.push("Taux de change indisponibles.");
  }
  return {
    totalValue, positions, valuedCount, partial, topPositions, notices,
    topFiveWeight: knownTotal > 0 ? topPositions.reduce((sum, position) => sum + (position.weight ?? 0), 0) : null,
    groups: {
      category: buildGroups(positions, "category", knownTotal), sector: buildGroups(positions, "sector", knownTotal),
      country: buildGroups(positions, "country", knownTotal), currency: buildGroups(positions, "currency", knownTotal),
    },
  };
}

/** A selection only narrows the table; overview weights retain their original denominator. */
export function selectAllocationDetails(summary: AllocationSummary, selectedId: string | null): AllocationDetails {
  const group = Object.values(summary.groups).flat().find(item => item.id === selectedId) ?? null;
  const ids = group ? new Set(group.positionIds) : null;
  return {
    group,
    positions: summary.positions.filter(position => !ids || ids.has(position.stock.id))
      .map(position => ({ ...position, groupWeight: group && position.value !== null ? position.value / group.value : null })),
  };
}
