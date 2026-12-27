import { useMemo, type KeyboardEvent, type PointerEvent } from "react";
import { m, useReducedMotion } from "motion/react";
import type { ColorMode, EnrichedStock, TreemapRect } from "@folioma/shared-types";
import { dailyPercent, squarify, treemapLabels, treemapPalette } from "@folioma/core";
import type { Locale } from "../../i18n/types";
import { formatCurrency } from "../../lib/format";
import "./TreemapSvg.css";

export function tilePercent(stock: EnrichedStock, mode: ColorMode): number {
  return mode === "daily" ? dailyPercent(stock) : stock.gainLossPercent;
}

export function layoutTreemap(stocks: EnrichedStock[], width: number, height: number): TreemapRect[] {
  if (width <= 0 || height <= 0) return [];
  const items = stocks.map((stock) => ({ value: stock.totalValueEur, stock })).sort((a, b) => b.value - a.value);
  return squarify(items, 0, 0, width, height);
}

interface Props {
  rects: TreemapRect[];
  width: number;
  height: number;
  mode: ColorMode;
  locale: Locale;
  activeId?: string | null;
  flashId?: string | null;
  animateIn?: boolean;
  delay?: number;
  interactive?: boolean;
  ariaLabel?: string;
  onHover?: (rect: TreemapRect | null, event: PointerEvent<SVGGElement> | null) => void;
  onSelect?: (rect: TreemapRect) => void;
}

const GAP = 3;

export function TreemapSvg({ rects, width, height, mode, locale, activeId, flashId, animateIn = true, delay = 0, interactive = false, ariaLabel, onHover, onSelect }: Props) {
  const reduced = useReducedMotion();
  const format = useMemo(() => (value: number, currency: string) => formatCurrency(locale, value, currency), [locale]);

  function onKeyDown(event: KeyboardEvent<SVGGElement>, rect: TreemapRect) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect?.(rect);
    }
  }

  return (
    <svg
      className="treemap"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role={interactive ? "group" : "img"}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
    >
      {rects.map((rect, index) => {
        const percent = tilePercent(rect.stock, mode);
        const palette = treemapPalette(percent);
        const inner = { x: rect.x + GAP, y: rect.y + GAP, w: Math.max(0, rect.w - GAP * 2), h: Math.max(0, rect.h - GAP * 2) };
        const labels = treemapLabels({ ...rect, ...inner }, mode, format);
        const active = activeId === rect.stock.id;
        const content = (
          <>
            <rect className="treemap__bg" x={inner.x} y={inner.y} width={inner.w} height={inner.h} rx={12} fill={palette.background} stroke={active ? "rgba(236,240,241,0.5)" : palette.border} strokeWidth={1} />
            {labels.map((label, i) => (
              <text
                key={i}
                x={label.x}
                y={label.y}
                fontSize={label.fontSize}
                fontWeight={label.fontWeight}
                textAnchor={label.anchor}
                fill={label.color}
                opacity={label.opacity}
                letterSpacing={label.letterSpacing}
                className="treemap__label"
              >
                {label.text}
              </text>
            ))}
            <rect className="treemap__hl" x={inner.x} y={inner.y} width={inner.w} height={inner.h} rx={12} fill="#fff" opacity={active ? 0.06 : 0} />
          </>
        );
        const shared = {
          className: `treemap-cell ${active ? "treemap-cell--active" : ""} ${flashId === rect.stock.id ? "treemap-cell--flash" : ""}`,
          "data-id": rect.stock.id,
          role: interactive ? "button" : undefined,
          tabIndex: interactive ? 0 : undefined,
          "aria-label": interactive ? `${rect.stock.name}, ${format(rect.stock.totalValue, rect.stock.currency)}` : undefined,
          onPointerMove: onHover ? (event: PointerEvent<SVGGElement>) => { if (event.pointerType === "mouse") onHover(rect, event); } : undefined,
          onPointerLeave: onHover ? (event: PointerEvent<SVGGElement>) => { if (event.pointerType === "mouse") onHover(null, event); } : undefined,
          onClick: onSelect ? () => onSelect(rect) : undefined,
          onKeyDown: interactive ? (event: KeyboardEvent<SVGGElement>) => onKeyDown(event, rect) : undefined,
        };
        if (!animateIn || reduced) {
          return (
            <g key={rect.stock.id} {...shared}>
              {content}
            </g>
          );
        }
        return (
          <m.g
            key={rect.stock.id}
            {...shared}
            initial={false}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 24, mass: 0.8, delay: delay + index * 0.04 }}
          >
            {content}
          </m.g>
        );
      })}
    </svg>
  );
}
