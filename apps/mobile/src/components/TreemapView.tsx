import { TREEMAP_GROUPINGS, buildTreemapGroups, buildTreemapTiles, treemapGroupDescription } from "@folioma/core";
import React, { useState, useCallback, useMemo, useEffect } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import Svg from "react-native-svg";
import type { EnrichedStock, ColorMode, TreemapGrouping, UserStock } from "@folioma/shared-types";
import { useTreemapLayout } from "../hooks/useTreemapLayout";
import { TreemapCell } from "./TreemapCell";
import { EmptyState } from "./EmptyState";
import { useCurrency } from "../hooks/useCurrency";
import { colors } from "../theme";

interface Props {
  stocks: EnrichedStock[];
  holdings: readonly UserStock[];
  grouping: TreemapGrouping;
  onGroupingChange: (grouping: TreemapGrouping) => void;
  selectionKey: string;
  colorMode: ColorMode;
  onCellPress: (stock: EnrichedStock) => void;
}

export function TreemapView({ stocks, holdings, grouping, onGroupingChange, selectionKey, colorMode, onCellPress }: Props) {
  const currency = useCurrency();
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const groups = useMemo(() => buildTreemapGroups(holdings, stocks, grouping, colorMode, currency), [holdings, stocks, grouping, colorMode, currency]);
  const selectedGroup = groups.find(group => group.id === selectedGroupId);
  const tiles = useMemo(() => buildTreemapTiles(stocks, groups, grouping, selectedGroupId), [stocks, groups, grouping, selectedGroupId]);
  useEffect(() => { setSelectedGroupId(null); }, [selectionKey, grouping]);
  useEffect(() => { if (selectedGroupId && !selectedGroup) setSelectedGroupId(null); }, [selectedGroupId, selectedGroup]);
  const [size, setSize] = useState({ width: 0, height: 0 });

  const onLayout = useCallback(
    (e: { nativeEvent: { layout: { width: number; height: number } } }) => {
      const { width, height } = e.nativeEvent.layout;
      setSize({ width, height });
    },
    []
  );

  const rects = useTreemapLayout(tiles, size.width, size.height);

  if (holdings.length === 0) {
    return <EmptyState message="Ajoutez des actions pour afficher le treemap" />;
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{selectedGroup?.label ?? "Vos positions"}</Text>
        <Text style={styles.caption}>Surface = valeur détenue</Text>
      </View>
      <View style={styles.legend} accessibilityLabel="Légende des variations">
        <Text style={[styles.legendText, { color: colors.up }]}>● Hausse</Text>
        <Text style={[styles.legendText, { color: colors.down }]}>● Baisse</Text>
        <Text style={styles.legendText}><Text style={{ color: "#9b9b9b" }}>●</Text> Stable</Text>
        <Text style={styles.legendText}><Text style={{ color: "#9b9b9b" }}>◌</Text> Indisponible</Text>
      </View>
      <View style={styles.controls} accessibilityLabel="Regroupement des positions">
        {TREEMAP_GROUPINGS.map(option => <TouchableOpacity key={option.value} accessibilityRole="button"
          accessibilityState={{ selected: grouping === option.value }}
          style={[styles.control, grouping === option.value && styles.controlActive]}
          onPress={() => { setSelectedGroupId(null); onGroupingChange(option.value); }}>
          <Text style={[styles.controlText, grouping === option.value && styles.controlTextActive]}>{option.label}</Text>
        </TouchableOpacity>)}
      </View>
      {selectedGroup && <View style={styles.drilldown}>
        <TouchableOpacity accessibilityRole="button" style={styles.back} onPress={() => setSelectedGroupId(null)}>
          <Text style={styles.controlTextActive}>{grouping === "category" ? "Retour aux catégories" : "Retour aux secteurs"}</Text>
        </TouchableOpacity>
        <Text style={styles.caption}>{treemapGroupDescription(selectedGroup, colorMode)}</Text>
        {currency.fmtSecondary && <Text style={styles.secondary}>{currency.fmtSecondary(selectedGroup.valueEur, "EUR")}</Text>}
      </View>}
      <View style={styles.canvas} onLayout={onLayout}>
        {tiles.length === 0 && <Text style={styles.empty}>Aucune position valorisable pour cette vue.</Text>}
        {size.width > 0 && size.height > 0 && (
          <Svg
            width={size.width}
            height={size.height}
            viewBox={`0 0 ${size.width} ${size.height}`}
          >
            {rects.map((rect) => (
              <TreemapCell
                key={rect.tile.kind === "group" ? rect.tile.group.id : rect.tile.stock.id}
                rect={rect}
                colorMode={colorMode}
                onPress={() => rect.tile.kind === "group" ? setSelectedGroupId(rect.tile.group.id) : onCellPress(rect.tile.stock)}
              />
            ))}
          </Svg>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 8,
    gap: 8,
  },
  controls: { flexDirection: "row", flexWrap: "wrap", gap: 4, padding: 4, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 10 },
  control: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 6, borderRadius: 7 },
  controlActive: { backgroundColor: colors.border },
  controlText: { color: colors.textSecondary, fontSize: 12 },
  controlTextActive: { color: colors.text, fontSize: 12, fontWeight: "600" },
  drilldown: { gap: 6 },
  back: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start", paddingHorizontal: 10, borderRadius: 7, borderWidth: 1, borderColor: colors.border },
  empty: { color: colors.textSecondary, textAlign: "center", padding: 24, fontSize: 12 },
  canvas: { flex: 1, minHeight: 0 },
  header: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8, flexWrap: "wrap" },
  title: { color: colors.text, fontSize: 13, fontWeight: "600" },
  caption: { color: colors.textSecondary, fontSize: 10 },
  secondary: { color: colors.textSecondary, fontSize: 9 },
  legend: { flexDirection: "row", gap: 14, flexWrap: "wrap" },
  legendText: { color: colors.textSecondary, fontSize: 10 },
});
