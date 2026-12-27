"use client";

import { secondaryStockAmounts, treemapPositionDescription, formatDailyChange, dailyUnavailableReason, ASSET_CATEGORY_LABELS, TREEMAP_GROUPINGS, buildTreemapGroups, buildTreemapTiles, layoutTreemapTiles, treemapTileLabels, treemapTilePercent, treemapGroupDescription, DAILY_BASIS_LABEL, formatDailyPercent, dailyPercent, dailyValue, formatPurchasePrice, treemapPalette, holdingProfit, formatCurrency, formatPercent } from "@folioma/core";

import { useRef, useEffect, useCallback, useState, useMemo } from "react";
import type { EnrichedStock, ColorMode, TreemapRect, TreemapGrouping, TreemapTile, UserStock } from "@folioma/shared-types";
import type { CurrencyState } from "@/lib/use-currency";
import { Plus } from "lucide-react";

interface Props {
  title?: string;
  stocks: EnrichedStock[];
  holdings?: readonly UserStock[];
  grouping?: TreemapGrouping;
  onGroupingChange?: (grouping: TreemapGrouping) => void;
  selectionKey?: string;
  totalStockCount: number;
  colorMode: ColorMode;
  currency: CurrencyState;
  onStockClick?: (stock: EnrichedStock) => void;
  onAddStock?: () => void;
}

function showTooltip(
  tooltip: HTMLDivElement,
  rect: TreemapRect,
  currency: CurrencyState,
  e: MouseEvent
) {
  const s = rect.stock;
  const secondary = secondaryStockAmounts(s, currency);
  const safe = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
  const extra = (text: string | undefined) => text ? `<span class="tip-secondary">${safe(text)}</span>` : "";
  const qtyLabel = s.assetType === "crypto" ? "Quantité" : "Parts";
  const typeLabel = ASSET_CATEGORY_LABELS[s.assetCategory ?? (s.assetType === "crypto" ? "crypto" : "stock")];
  const percent = dailyPercent(s);
  const dayClass = !Number.isFinite(percent) || percent === 0 ? "" : percent > 0 ? "tip-up" : "tip-down";
  const plClass = Number.isFinite(s.gainLossPercent) ? s.gainLossPercent >= 0 ? "tip-up" : "tip-down" : "";
  const fmt = (value: number) => currency.fmt(value, s.currency);
  const plValue = holdingProfit(s, currency.convert);
  const dayAmount = currency.convert(dailyValue(s) * s.shares, s.currency);
  const unavailable = dailyUnavailableReason(s) ?? (!Number.isFinite(dayAmount) ? "Conversion de devise indisponible." : null);
  const session = s.assetType !== "crypto" ? s.lastSession : undefined;

  tooltip.innerHTML = `
    <div class="tip-header">
      <span class="tip-name">${safe(s.name)}</span>
      <span class="tip-type">${typeLabel}</span>
    </div>
    <div class="tip-price">${safe(fmt(s.currentPrice))}</div>
    ${extra(secondary?.price)}
    <div class="tip-daily">
      <div class="tip-row"><span>Jour</span><span><strong class="${dayClass}">${safe(formatDailyChange(dayAmount, percent, currency.displayCurrency))}</strong>${extra(secondary?.daily)}</span></div>
      <div class="tip-caption">${DAILY_BASIS_LABEL}</div>
      ${unavailable ? `<div class="tip-unavailable">${unavailable}</div>` : ""}
    </div>
    <div class="tip-row"><span>${qtyLabel}</span><span>${s.shares.toLocaleString("fr-FR", { maximumFractionDigits: 8 })}</span></div>
    <div class="tip-row"><span>PRU</span><span>${safe(formatPurchasePrice(s.costBasis, s.costBasisCurrency ?? "EUR"))}</span></div>
    <div class="tip-row"><span>Valeur totale</span><span>${safe(fmt(s.totalValue))}${extra(secondary?.total)}</span></div>
    <div class="tip-row"><span>P&L</span><span class="${plClass}">${plValue > 0 ? "+" : ""}${safe(formatCurrency(plValue, currency.displayCurrency))} (${formatPercent(s.gainLossPercent)})${extra(secondary?.profit)}</span></div>
    ${session ? `<div class="tip-session"><div class="tip-row"><span>Dernière séance</span><span>${formatDailyPercent(session.percent)}</span></div><div class="tip-caption">${session.date.split("-").reverse().join("/")}</div></div>` : ""}
  `;
  tooltip.classList.add("visible");
  positionTooltip(tooltip, e);
}

function positionTooltip(
  tip: HTMLDivElement,
  e: MouseEvent
) {
  const bounds = { left: 0, top: 0, width: Math.min(window.innerWidth, document.body.clientWidth), height: Math.min(window.innerHeight, document.body.clientHeight) };
  const tipW = tip.offsetWidth;
  const tipH = tip.offsetHeight;
  let x = e.clientX - bounds.left + 14;
  let y = e.clientY - bounds.top + 14;
  if (x + tipW > bounds.width - 8) x = e.clientX - bounds.left - tipW - 14;
  if (y + tipH > bounds.height - 8) y = e.clientY - bounds.top - tipH - 14;
  x = Math.max(8, Math.min(x, bounds.width - tipW - 8));
  y = Math.max(8, Math.min(y, bounds.height - tipH - 8));

  tip.style.left = `${x}px`;
  tip.style.top = `${y}px`;
}

export function TreemapView({
  title = "Vos positions",
  stocks,
  holdings = stocks,
  grouping: controlledGrouping,
  onGroupingChange,
  selectionKey,
  totalStockCount,
  colorMode,
  currency,
  onStockClick,
  onAddStock,
}: Props) {
  const [localGrouping, setLocalGrouping] = useState<TreemapGrouping>("positions");
  const grouping = controlledGrouping ?? localGrouping;
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const groups = useMemo(() => buildTreemapGroups(holdings, stocks, grouping, colorMode, currency), [holdings, stocks, grouping, colorMode, currency]);
  const selectedGroup = groups.find(group => group.id === selectedGroupId);
  const tiles = useMemo(() => buildTreemapTiles(stocks, groups, grouping, selectedGroupId), [stocks, groups, grouping, selectedGroupId]);
  useEffect(() => { setSelectedGroupId(null); }, [selectionKey, grouping]);
  useEffect(() => { if (selectedGroupId && !selectedGroup) setSelectedGroupId(null); }, [selectedGroupId, selectedGroup]);
  const changeGrouping = (next: TreemapGrouping) => {
    setSelectedGroupId(null);
    setLocalGrouping(next);
    onGroupingChange?.(next);
  };
  const containerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const onClickRef = useRef(onStockClick);
  onClickRef.current = onStockClick;

  const stableClick = useCallback(
    (tile: TreemapTile) => tile.kind === "group" ? setSelectedGroupId(tile.group.id) : onClickRef.current?.(tile.stock),
    []
  );

  const hasVisible = tiles.length > 0;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (!hasVisible) {
      container.innerHTML = "";
      return;
    }

    const render = () => {
      if (containerRef.current) {
        renderSvg(containerRef.current, tiles, colorMode, currency, stableClick, tooltipRef.current);
      }
    };

    const frameId = requestAnimationFrame(render);

    const observer = new ResizeObserver(render);
    observer.observe(container);

    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
    };
  }, [tiles, colorMode, currency, hasVisible, stableClick]);

  if (totalStockCount === 0) {
    return (
      <div className="treemap-empty">
        <div className="text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-border/30 flex items-center justify-center">
            <Plus size={26} className="text-text-muted" />
          </div>
          <p className="text-text-muted text-sm">Aucun actif dans le portefeuille</p>
          {onAddStock && <button
            onClick={onAddStock}
            className="bg-accent hover:bg-accent/90 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors shadow-sm"
          >
            Ajouter un actif
          </button>}
        </div>
      </div>
    );
  }

  return (
    <div className="treemap-panel">
      <div className="treemap-heading">
        <div><h2>{selectedGroup?.label ?? title}</h2><p>Surface = valeur détenue</p></div>
        <div className="treemap-legend" aria-label="Légende des variations">
          <span><i data-tone="up" />Hausse</span>
          <span><i data-tone="down" />Baisse</span>
          <span><i data-tone="neutral" />Stable</span>
          <span><i data-tone="unavailable" />Indisponible</span>
        </div>
      </div>
      <div className="treemap-controls" role="group" aria-label="Regroupement des positions">
        {TREEMAP_GROUPINGS.map(option => <button key={option.value} type="button" aria-pressed={grouping === option.value} onClick={() => changeGrouping(option.value)}>{option.label}</button>)}
      </div>
      {selectedGroup && <div className="treemap-drilldown">
        <button type="button" onClick={() => setSelectedGroupId(null)}>{grouping === "category" ? "Retour aux catégories" : "Retour aux secteurs"}</button>
        <p>{treemapGroupDescription(selectedGroup, colorMode)}{currency.fmtSecondary && <small className="secondary-amount">{currency.fmtSecondary(selectedGroup.valueEur, "EUR")}</small>}</p>
      </div>}
      <div className="treemap-canvas">
        <div ref={containerRef} className="absolute inset-0" />
        {!hasVisible && <p className="treemap-no-values" role="status">Aucune position valorisable pour cette vue.</p>}
      </div>
      <div ref={tooltipRef} className="treemap-tooltip" />
    </div>
  );
}

function renderSvg(
  container: HTMLElement,
  tiles: TreemapTile[],
  mode: ColorMode,
  currency: CurrencyState,
  onClick: (tile: TreemapTile) => void,
  tooltipEl: HTMLDivElement | null
) {
  const width = container.clientWidth;
  const height = container.clientHeight;
  if (width === 0 || height === 0) return;
  const rects = layoutTreemapTiles(tiles, width, height);

  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.style.display = "block";

  for (const rect of rects) {
    const g = document.createElementNS(ns, "g");
    g.classList.add("treemap-cell");
    g.style.cursor = "pointer";
    g.setAttribute("role", "button");
    g.setAttribute("tabindex", "0");
    const description = rect.tile.kind === "group" ? treemapGroupDescription(rect.tile.group, mode, currency.fmtSecondary) : treemapPositionDescription(rect.tile.stock, currency);
    g.setAttribute("aria-label", description);
    g.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onClick(rect.tile); }
    });

    g.addEventListener("click", (e) => {
      e.preventDefault();
      onClick(rect.tile);
    });

    const percent = treemapTilePercent(rect.tile, mode);
    const palette = treemapPalette(percent);
    const inset = Math.min(3, rect.w / 4, rect.h / 4);

    const rx = 12;
    const bx = rect.x + inset;
    const by = rect.y + inset;
    const bw = Math.max(0, rect.w - inset * 2);
    const bh = Math.max(0, rect.h - inset * 2);

    // Background rect
    const r = document.createElementNS(ns, "rect");
    r.setAttribute("x", String(bx));
    r.setAttribute("y", String(by));
    r.setAttribute("width", String(bw));
    r.setAttribute("height", String(bh));
    r.setAttribute("rx", String(rx));
    r.setAttribute("fill", palette.background);
    r.setAttribute("stroke", palette.border);
    r.setAttribute("stroke-width", "1");
    if (!Number.isFinite(percent)) r.setAttribute("stroke-dasharray", "3 5");
    g.appendChild(r);

    for (const label of treemapTileLabels(rect, mode, currency.fmt, currency.fmtSecondary)) {
      const text = document.createElementNS(ns, "text");
      text.setAttribute("x", String(label.x));
      text.setAttribute("y", String(label.y));
      text.setAttribute("fill", label.color);
      text.setAttribute("letter-spacing", String(label.letterSpacing ?? 0));
      text.setAttribute("font-variant-numeric", "tabular-nums");
      text.setAttribute("font-size", String(label.fontSize));
      text.setAttribute("font-weight", label.fontWeight);
      text.setAttribute("opacity", String(label.opacity));
      text.setAttribute("text-anchor", label.anchor);
      text.setAttribute("font-family", "system-ui, -apple-system, sans-serif");
      text.textContent = label.text;
      g.appendChild(text);
    }

    if (tooltipEl) {
      g.addEventListener("mouseenter", (e) => {
        if (rect.tile.kind === "position") showTooltip(tooltipEl, { ...rect, stock: rect.tile.stock }, currency, e as MouseEvent);
        else {
          tooltipEl.textContent = treemapGroupDescription(rect.tile.group, mode);
          if (currency.fmtSecondary) {
            const secondary = document.createElement("span");
            secondary.className = "tip-secondary";
            secondary.textContent = currency.fmtSecondary(rect.tile.group.valueEur, "EUR");
            tooltipEl.appendChild(secondary);
          }
          tooltipEl.classList.add("visible");
          positionTooltip(tooltipEl, e as MouseEvent);
        }
      });
      g.addEventListener("mousemove", (e) => {
        positionTooltip(tooltipEl, e as MouseEvent);
      });
      g.addEventListener("mouseleave", () => {
        tooltipEl.classList.remove("visible");
      });
    }

    svg.appendChild(g);
  }

  tooltipEl?.classList.remove("visible");
  container.querySelectorAll("svg").forEach((s) => s.remove());
  container.appendChild(svg);
}
