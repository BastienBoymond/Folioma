import { treemapPositionDescription, treemapTileLabels, treemapTilePercent, treemapGroupDescription, treemapPalette } from "@folioma/core";
import React from "react";
import { Rect, Text as SvgText, G } from "react-native-svg";
import type { TreemapTileRect, ColorMode } from "@folioma/shared-types";
import { useCurrency } from "../hooks/useCurrency";

interface Props {
  rect: TreemapTileRect;
  colorMode: ColorMode;
  onPress: () => void;
}

function TreemapCellInner({ rect, colorMode, onPress }: Props) {
  const currency = useCurrency();

  const percent = treemapTilePercent(rect.tile, colorMode);
  const palette = treemapPalette(percent);
  const inset = Math.min(3, rect.w / 4, rect.h / 4);

  return (
    <G>
      <Rect
        x={rect.x + inset}
        y={rect.y + inset}
        width={Math.max(0, rect.w - inset * 2)}
        height={Math.max(0, rect.h - inset * 2)}
        rx={12}
        stroke={palette.border}
        strokeWidth={1}
        strokeDasharray={Number.isFinite(percent) ? undefined : "3 5"}
        fill={palette.background}
      />
      {treemapTileLabels(rect, colorMode, currency.fmt, currency.fmtSecondary).map((label, index) => (
        <SvgText
          key={index}
          x={label.x}
          y={label.y}
          fill={label.color}
          letterSpacing={label.letterSpacing}
          fontSize={label.fontSize}
          fontWeight={label.fontWeight}
          opacity={label.opacity}
          textAnchor={label.anchor}
        >
          {label.text}
        </SvgText>
      ))}
      {/* Transparent overlay rect as reliable touch target */}
      <Rect
        x={rect.x + inset}
        y={rect.y + inset}
        width={Math.max(0, rect.w - inset * 2)}
        height={Math.max(0, rect.h - inset * 2)}
        fill="transparent"
        accessible
        accessibilityLabel={rect.tile.kind === "group" ? treemapGroupDescription(rect.tile.group, colorMode, currency.fmtSecondary) : treemapPositionDescription(rect.tile.stock, currency)}
        onPress={onPress}
      />
    </G>
  );
}

export const TreemapCell = React.memo(TreemapCellInner);
