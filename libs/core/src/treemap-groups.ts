import type {
  AllocationPosition, ColorMode, CurrencyState, EnrichedStock, TreemapGroup,
  TreemapGrouping, TreemapLabel, TreemapTile, TreemapTileRect, UserStock,
} from "@folioma/shared-types";
import { ASSET_CATEGORY_LABELS, buildAllocationSummary, formatAllocationPercent } from "./allocation.js";
import { computePortfolioSummary } from "./portfolio.js";
import { dailyCoverageLabel, dailyPercent, formatDailyPercent } from "./daily.js";
import { formatCurrency } from "./currency.js";
import { squarifyValues } from "./squarify.js";
import { treemapLabels } from "./treemap-labels.js";
import { treemapPalette } from "./colors.js";
import { truncate } from "./utils.js";

export const TREEMAP_GROUPINGS: { value: TreemapGrouping; label: string }[] = [
  { value: "positions", label: "Par position" },
  { value: "category", label: "Par catégorie" },
  { value: "sector", label: "Par secteur" },
];

export function parseTreemapGrouping(value: unknown): TreemapGrouping {
  return value === "category" || value === "sector" ? value : "positions";
}

function groupLabel(position: AllocationPosition, grouping: TreemapGrouping): string {
  if (grouping === "sector") return position.sector;
  if (position.category !== "stock") return ASSET_CATEGORY_LABELS[position.category];
  if (position.country === "Non renseigné") return "Actions — pays non renseigné";
  return `Actions ${position.country === "États-Unis" ? "US" : position.country}`;
}

export function buildTreemapGroups(
  holdings: readonly UserStock[], stocks: readonly EnrichedStock[], grouping: TreemapGrouping,
  mode: ColorMode, currency: CurrencyState, dayStartAt?: string,
): TreemapGroup[] {
  if (grouping === "positions") return [];
  const allocation = buildAllocationSummary(holdings, stocks, currency);
  const byId = new Map(stocks.map(stock => [stock.id, stock]));
  const buckets = new Map<string, AllocationPosition[]>();
  for (const position of allocation.positions) {
    const label = groupLabel(position, grouping);
    const bucket = buckets.get(label) ?? [];
    bucket.push(position);
    buckets.set(label, bucket);
  }
  const groups: TreemapGroup[] = [];
  for (const [label, positions] of buckets) {
    const members = positions.flatMap(position => {
      const stock = byId.get(position.stock.id);
      return stock ? [stock] : [];
    });
    const visible = members.filter(stock => Number.isFinite(stock.totalValueEur) && stock.totalValueEur > 0);
    const valueEur = visible.reduce((sum, stock) => sum + stock.totalValueEur, 0);
    if (valueEur <= 0) continue;
    const values = visible.map(stock => currency.convert(stock.totalValue, stock.currency)).filter(Number.isFinite);
    groups.push({
      id: `${grouping}:${label}`, label, positionIds: positions.map(position => position.stock.id),
      valueEur, value: values.length ? values.reduce((sum, value) => sum + value, 0) : NaN,
      currency: currency.displayCurrency, weight: 0,
      partialValue: positions.some(position => position.value === null) || values.length !== visible.length,
      performance: computePortfolioSummary(members, mode, currency.convert, positions.map(position => position.stock), dayStartAt),
    });
  }
  const total = groups.reduce((sum, group) => sum + group.valueEur, 0);
  return groups.map(group => ({ ...group, weight: group.valueEur / total }))
    .sort((a, b) => b.valueEur - a.valueEur || a.label.localeCompare(b.label, "fr"));
}

export function buildTreemapTiles(
  stocks: readonly EnrichedStock[], groups: readonly TreemapGroup[], grouping: TreemapGrouping,
  selectedGroupId: string | null,
): TreemapTile[] {
  const selected = groups.find(group => group.id === selectedGroupId);
  if (grouping !== "positions" && !selected) return groups.map(group => ({ kind: "group", group }));
  const ids = selected ? new Set(selected.positionIds) : null;
  return stocks.filter(stock => (!ids || ids.has(stock.id)) && Number.isFinite(stock.totalValueEur) && stock.totalValueEur > 0)
    .sort((a, b) => b.totalValueEur - a.totalValueEur || a.id.localeCompare(b.id))
    .map(stock => ({ kind: "position", stock }));
}

export function layoutTreemapTiles(tiles: TreemapTile[], width: number, height: number): TreemapTileRect[] {
  return squarifyValues(tiles.map(tile => ({ data: tile, value: tile.kind === "group" ? tile.group.valueEur : tile.stock.totalValueEur })), 0, 0, width, height)
    .map(({ data, ...rect }) => ({ ...rect, tile: data }));
}

export function treemapTilePercent(tile: TreemapTile, mode: ColorMode): number {
  return tile.kind === "group" ? tile.group.performance.changePct : mode === "daily" ? dailyPercent(tile.stock) : tile.stock.gainLossPercent;
}

export function treemapGroupNotice(group: TreemapGroup, mode: ColorMode): string | null {
  const notices: string[] = [];
  if (group.partialValue) notices.push("Valorisation partielle");
  if (mode === "daily") {
    const coverage = dailyCoverageLabel(group.performance);
    if (coverage) notices.push(coverage);
  } else if (group.performance.partial) notices.push("P&L partiel");
  return notices.length ? notices.join(" · ") : null;
}

export function treemapGroupDescription(group: TreemapGroup, mode: ColorMode, formatSecondary?: (value: number, currency: string) => string): string {
  return [group.label, `${group.positionIds.length} position${group.positionIds.length > 1 ? "s" : ""}`,
    formatCurrency(group.value, group.currency), formatSecondary?.(group.valueEur, "EUR"), `${formatAllocationPercent(group.weight)} du portefeuille`,
    `${mode === "daily" ? "Jour" : "P&L"} ${formatDailyPercent(group.performance.changePct)}`,
    treemapGroupNotice(group, mode)].filter(Boolean).join(" · ");
}

export function treemapTileLabels(
  rect: TreemapTileRect, mode: ColorMode, format: (value: number, currency: string) => string,
  formatSecondary?: (value: number, currency: string) => string,
): TreemapLabel[] {
  if (rect.tile.kind === "position") return treemapLabels({ ...rect, stock: rect.tile.stock }, mode, format, formatSecondary);
  const { group } = rect.tile;
  const { x, y, w, h } = rect;
  const pad = w >= 260 && h >= 220 ? 22 : w >= 150 && h >= 150 ? 16 : 10;
  const width = w - pad * 2;
  if (width < 20 || h < 20) return [];
  const palette = treemapPalette(group.performance.changePct);
  const labels: TreemapLabel[] = [];
  const add = (text: string, baseline: number, size: number, color = palette.text, weight: TreemapLabel["fontWeight"] = "400") => {
    labels.push({ text: truncate(text, Math.max(1, Math.floor(width / (size * 0.62)))), x: x + pad, y: baseline,
      fontSize: size, fontWeight: weight, color, opacity: 1, anchor: "start" });
  };
  const count = `${group.positionIds.length} position${group.positionIds.length > 1 ? "s" : ""}`;
  const share = `${formatAllocationPercent(group.weight)} du portefeuille`;
  const notice = treemapGroupNotice(group, mode);
  const change = Number.isFinite(group.performance.changePct) ? formatDailyPercent(group.performance.changePct) : "Indisponible";
  const secondary = formatSecondary?.(group.valueEur, "EUR");
  const secondarySpace = secondary && h >= 150 && secondary.length * 6.2 <= width ? 17 : 0;
  if (width >= 120 && h >= 220) {
    const nameSize = width >= 260 ? 19 : 15;
    add(group.label, y + pad + nameSize, nameSize, palette.text, "600");
    add(count, y + pad + nameSize + 24, 11, palette.muted);
    add(share, y + pad + nameSize + 44, 11, palette.muted);
    add(mode === "daily" ? "JOUR" : "P&L", y + h - pad - 76 - secondarySpace, 9, palette.muted, "600");
    add(change, y + h - pad - 45 - secondarySpace, Number.isFinite(group.performance.changePct) ? 26 : 14, palette.change, "600");
    if (notice) add(notice, y + h - pad - 24 - secondarySpace, 10, palette.muted);
    add(formatCurrency(group.value, group.currency), y + h - pad - secondarySpace, 13, palette.text, "600");
    if (secondarySpace) add(secondary!, y + h - pad, 10, palette.muted);
  } else if (width >= 44 && h >= 75) {
    add(group.label, y + pad + 12, 12, palette.text, "600");
    if (h >= 98) add(`${count} · ${formatAllocationPercent(group.weight)}`, y + pad + 33, 10, palette.muted);
    add(`${mode === "daily" ? "Jour" : "P&L"} ${change}${notice ? " *" : ""}`, y + h - pad - 24 - secondarySpace, 13, palette.change, "600");
    add(formatCurrency(group.value, group.currency), y + h - pad - secondarySpace, 11, palette.text, "600");
    if (secondarySpace) add(secondary!, y + h - pad, 10, palette.muted);
  } else add(group.label, y + h / 2 + 4, 10, palette.text, "600");
  return labels;
}
