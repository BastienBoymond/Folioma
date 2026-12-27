import { useMemo } from "react";
import type { TreemapTile, TreemapTileRect } from "@folioma/shared-types";
import { layoutTreemapTiles } from "@folioma/core";

export function useTreemapLayout(tiles: TreemapTile[], width: number, height: number): TreemapTileRect[] {
  return useMemo(() => layoutTreemapTiles(tiles, width, height), [tiles, width, height]);
}
