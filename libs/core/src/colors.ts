import type { EnrichedStock, ColorMode, TreemapPalette } from "@folioma/shared-types";
import { dailyPercent } from "./daily.js";

function blend(from: readonly number[], to: readonly number[], amount: number): string {
  return `rgb(${from.map((channel, i) => Math.round(channel + (to[i] - channel) * amount)).join(",")})`;
}

export function treemapPalette(percent: number): TreemapPalette {
  const surface = [22, 33, 62];
  const white = [236, 240, 241];
  const neutral = !Number.isFinite(percent) || percent === 0;
  const accent = neutral ? white : percent > 0 ? [46, 204, 113] : [231, 76, 60];
  const strength = neutral ? 0 : Math.sqrt(Math.min(Math.abs(percent), 10) / 10);
  return {
    background: neutral ? "#4b4b4b" : blend(surface, accent, 0.08 + strength * 0.22),
    border: neutral ? "#6b6b6b" : blend(surface, accent, 0.2 + strength * 0.2),
    text: "#ecf0f1",
    muted: neutral ? "#d4d4d4" : blend(surface, white, 0.76),
    change: neutral ? "#d4d4d4" : blend(accent, white, 0.4),
  };
}

export function percentToColor(percent: number): string {
  return treemapPalette(percent).background;
}

export function getColor(stock: EnrichedStock, mode: ColorMode): string {
  return percentToColor(mode === "daily" ? dailyPercent(stock) : stock.gainLossPercent);
}

export function textColor(_bgPercent: number): string {
  return "#ecf0f1";
}
