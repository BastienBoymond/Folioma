import type { EnrichedStock, TreemapRect } from "@folioma/shared-types";

export interface SquarifyItem {
  value: number;
  stock: EnrichedStock;
}

interface WeightedItem<T> { value: number; data: T }
interface ValueRect<T> { x: number; y: number; w: number; h: number; data: T }

export function squarify(items: SquarifyItem[], x: number, y: number, w: number, h: number): TreemapRect[] {
  return squarifyValues(items.map(item => ({ value: item.value, data: item.stock })), x, y, w, h)
    .map(({ data, ...rect }) => ({ ...rect, stock: data }));
}

function worst<T>(row: WeightedItem<T>[], w: number, totalArea: number): number {
  const s = row.reduce((a, b) => a + b.value, 0);
  const scaledS = (s / totalArea) * (w * w);
  let worstRatio = 0;
  for (const item of row) {
    const scaledVal = (item.value / totalArea) * (w * w);
    const ratio = Math.max(
      (scaledS * scaledS) / (w * w * scaledVal),
      (w * w * scaledVal) / (scaledS * scaledS)
    );
    worstRatio = Math.max(worstRatio, ratio);
  }
  return worstRatio;
}

export function squarifyValues<T>(
  items: WeightedItem<T>[],
  x: number,
  y: number,
  w: number,
  h: number
): ValueRect<T>[] {
  if (w <= 0 || h <= 0) return [];
  items = items.filter(item => Number.isFinite(item.value) && item.value > 0);
  const totalValue = items.reduce((a, b) => a + b.value, 0);
  if (totalValue <= 0 || items.length === 0) return [];

  const rects: ValueRect<T>[] = [];
  layoutRecursive(
    items.map((i) => ({ ...i })),
    x,
    y,
    w,
    h,
    totalValue,
    rects
  );
  return rects;
}

function layoutRecursive<T>(
  items: WeightedItem<T>[],
  x: number,
  y: number,
  w: number,
  h: number,
  totalArea: number,
  rects: ValueRect<T>[]
): void {
  if (items.length === 0) return;
  if (items.length === 1) {
    rects.push({ x, y, w, h, data: items[0].data });
    return;
  }

  const horizontal = w >= h;
  const side = horizontal ? h : w;

  let row: WeightedItem<T>[] = [items[0]];
  let remaining = items.slice(1);
  let currentWorst = worst(row, side, totalArea);

  while (remaining.length > 0) {
    const candidate = [...row, remaining[0]];
    const candidateWorst = worst(candidate, side, totalArea);
    if (candidateWorst <= currentWorst) {
      row = candidate;
      remaining = remaining.slice(1);
      currentWorst = candidateWorst;
    } else {
      break;
    }
  }

  // Lay out the row
  const rowSum = row.reduce((a, b) => a + b.value, 0);
  const rowFraction = rowSum / totalArea;
  const rowThickness = horizontal
    ? w * rowFraction
    : h * rowFraction;

  let offset = 0;
  for (const item of row) {
    const itemFraction = item.value / rowSum;
    if (horizontal) {
      const itemH = h * itemFraction;
      rects.push({
        x,
        y: y + offset,
        w: rowThickness,
        h: itemH,
        data: item.data,
      });
      offset += itemH;
    } else {
      const itemW = w * itemFraction;
      rects.push({
        x: x + offset,
        y,
        w: itemW,
        h: rowThickness,
        data: item.data,
      });
      offset += itemW;
    }
  }

  // Recurse on remaining area
  if (remaining.length > 0) {
    const remainingTotal = remaining.reduce((a, b) => a + b.value, 0);
    if (horizontal) {
      layoutRecursive(
        remaining,
        x + rowThickness,
        y,
        w - rowThickness,
        h,
        remainingTotal,
        rects
      );
    } else {
      layoutRecursive(
        remaining,
        x,
        y + rowThickness,
        w,
        h - rowThickness,
        remainingTotal,
        rects
      );
    }
  }
}
