import type { ColorMode, TreemapLabel, TreemapRect } from "@folioma/shared-types";
import { dailyPercent, formatDailyPercent } from "./daily.js";
import { ASSET_CATEGORY_LABELS } from "./allocation.js";
import { treemapPalette } from "./colors.js";
import { truncate } from "./utils.js";

/** Shared label layout for SVG on web and mobile. */
export function treemapLabels(
  rect: TreemapRect,
  mode: ColorMode,
  format: (value: number, currency: string) => string,
  formatSecondary?: (value: number, currency: string) => string,
): TreemapLabel[] {
  const { stock, x, y, w, h } = rect;
  const pad = w >= 260 && h >= 220 ? 22 : w >= 150 && h >= 150 ? 16 : 10;
  const width = w - pad * 2;
  if (width < 20 || h < 20) return [];
  const percent = mode === "daily" ? dailyPercent(stock) : stock.gainLossPercent;
  const known = Number.isFinite(percent);
  const palette = treemapPalette(percent);
  const secondaryPrice = formatSecondary?.(stock.currentPrice, stock.currency);
  const secondaryValue = formatSecondary?.(stock.totalValue, stock.currency);
  const fitsSecondary = (text: string | undefined) => !!text && text.length * 6.2 <= width;
  const labels: TreemapLabel[] = [];
  const add = (text: string, baseline: number, size: number, color = palette.text, weight: TreemapLabel["fontWeight"] = "400", anchor: TreemapLabel["anchor"] = "start", letterSpacing = 0, availableWidth = width) => {
    labels.push({ text: truncate(text, Math.max(1, Math.floor(availableWidth / (size * 0.62 + letterSpacing)))), x: anchor === "end" ? x + w - pad : x + pad, y: baseline, fontSize: size, fontWeight: weight, opacity: 1, anchor, color, letterSpacing });
  };
  const nameLines = (size: number, maxLines: number): string[] => {
    const limit = Math.floor(width / (size * 0.62));
    const words = stock.name.split(/\s+/);
    const lines: string[] = [];
    let line = "";
    while (words.length) {
      const word = words.shift()!;
      if (line && `${line} ${word}`.length > limit) {
        lines.push(line);
        if (lines.length === maxLines - 1) { line = [word, ...words].join(" "); break; }
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    if (line) lines.push(line);
    return lines;
  };

  if (width >= 120 && h >= 175) {
    const nameSize = w >= 320 && h >= 260 ? 19 : 15;
    const category = ASSET_CATEGORY_LABELS[stock.assetCategory ?? (stock.assetType === "crypto" ? "crypto" : "stock")];
    add(category.toLocaleUpperCase("fr-FR"), y + pad + 10, 9, palette.muted, "600", "start", 1);
    let baseline = y + pad + 38;
    for (const line of nameLines(nameSize, h >= 320 ? 3 : 2)) {
      add(line, baseline, nameSize, palette.text, "600");
      baseline += nameSize * 1.3;
    }
    const changeBaseline = y + h - pad - 50;
    if (baseline + 16 < changeBaseline - 36) {
      add(`Cours · ${format(stock.currentPrice, stock.currency)}`, baseline + 10, 11, palette.muted);
      if (fitsSecondary(secondaryPrice) && baseline + 34 < changeBaseline - 36) add(secondaryPrice!, baseline + 27, 10, palette.muted);
    }
    if (baseline < changeBaseline - 28) add(mode === "daily" ? "JOUR" : "P&L", changeBaseline - 28, 9, palette.muted, "600", "start", 1);
    const changeSize = known ? w >= 220 ? 28 : 23 : 14;
    add(known ? formatDailyPercent(percent) : "Indisponible", changeBaseline, changeSize, palette.change, known ? "600" : "400");
    const secondarySpace = h >= 210 && fitsSecondary(secondaryValue) ? 17 : 0;
    const valueBaseline = y + h - pad - secondarySpace;
    if (width >= 200) {
      add("VALEUR", valueBaseline, 9, palette.muted, "600", "start", 1, 66);
      add(format(stock.totalValue, stock.currency), valueBaseline, 13, palette.text, "600", "end", 0, width - 72);
    } else add(format(stock.totalValue, stock.currency), valueBaseline, 12, palette.text, "600");
    if (secondarySpace) add(secondaryValue!, y + h - pad, 10, palette.muted, "400", width >= 200 ? "end" : "start");
  } else if (width >= 44 && h >= 54) {
    const nameSize = width >= 120 ? 13 : 11;
    const lines = h >= 120 ? nameLines(nameSize, 2) : [stock.name];
    for (let i = 0; i < lines.length; i++) add(lines[i], y + pad + nameSize + i * (nameSize + 3), nameSize, palette.text, "600");
    const showValue = h >= 130 && width >= 90;
    const secondarySpace = showValue && h >= 150 && fitsSecondary(secondaryValue) ? 17 : 0;
    const changeSize = width >= 120 ? 21 : width >= 70 ? 15 : 11;
    add(known ? formatDailyPercent(percent) : mode === "daily" ? "Jour —" : "P&L —", y + h - pad - (showValue ? 24 : 0) - secondarySpace, changeSize, palette.change, "600");
    if (showValue) add(format(stock.totalValue, stock.currency), y + h - pad - secondarySpace, 11, palette.muted);
    if (secondarySpace) add(secondaryValue!, y + h - pad, 10, palette.muted);
  } else if (known && width >= 140) {
    const change = formatDailyPercent(percent);
    const changeWidth = Math.ceil(change.length * 6.2);
    add(stock.name, y + h / 2 + 4, 10, palette.text, "600", "start", 0, width - changeWidth - 12);
    add(change, y + h / 2 + 4, 10, palette.change, "600", "end", 0, changeWidth);
  } else {
    add(stock.name, y + h / 2 + 4, 10, palette.text, "600");
  }
  return labels;
}
