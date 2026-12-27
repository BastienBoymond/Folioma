import { quoteWarnings } from "@folioma/core";
import { useCurrency } from "../../hooks/useCurrency";
import React, { useCallback } from "react";
import { View, Text, StyleSheet, ScrollView } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { EnrichedStock } from "@folioma/shared-types";
import { useAppStore } from "../../store/useAppStore";
import { useUiStore } from "../../store/useUiStore";
import { useFilteredStocks } from "../../hooks/useFilteredStocks";
import { TreemapView } from "../../components/TreemapView";
import { HeaderBar } from "../../components/HeaderBar";
import { WealthCard } from "../../components/WealthCard";
import { FilterBar } from "../../components/FilterBar";
import { colors } from "../../theme";
import type { TreemapStackParams } from "../../navigation/types";

type Props = NativeStackScreenProps<TreemapStackParams, "Treemap">;

export function TreemapScreen({ navigation }: Props) {
  const { portfolio, enrichedStocks, portfolioMeta, isLoading, refreshAccount, refreshError } =
    useAppStore();
  const { colorMode, assetFilter, cycleAssetFilter, toggleColorMode, treemapGrouping, setTreemapGrouping } =
    useUiStore();

  const currency = useCurrency();
  const warnings = quoteWarnings(portfolio, enrichedStocks, currency);
  const filtered = useFilteredStocks(enrichedStocks, assetFilter);

  const activeName =
    portfolioMeta?.portfolios.find((p) => p.id === portfolioMeta.activeId)
      ?.name ?? "Portefeuille";

  const handleCellPress = useCallback(
    (stock: EnrichedStock) => {
      navigation.navigate("StockDetail", { stock });
    },
    [navigation]
  );

  const handlePortfolioPress = useCallback(() => {
    navigation.getParent()?.navigate("PortfolioSelector");
  }, [navigation]);

  const handleRefresh = useCallback(() => {
    void refreshAccount();
  }, [refreshAccount]);

  return (
    <View style={styles.container}>
      <HeaderBar
        stocks={filtered}
        colorMode={colorMode}
        portfolioName={activeName}
        onPortfolioPress={handlePortfolioPress}
        onRefresh={handleRefresh}
        isLoading={isLoading}
      />
      <WealthCard onPress={() => navigation.navigate("Wealth")} />
      {!!refreshError && <Text accessibilityRole="alert" style={{ color: colors.textSecondary, padding: 12 }}>{refreshError}</Text>}
      <FilterBar
        assetFilter={assetFilter}
        colorMode={colorMode}
        onFilterPress={cycleAssetFilter}
        onColorModePress={toggleColorMode}
      />
      {!isLoading && warnings.length > 0 && <ScrollView style={{ maxHeight: 100, flexGrow: 0 }}>
        {warnings.map((message) => <Text key={message} style={{ color: colors.textMuted, paddingHorizontal: 12, paddingVertical: 2, fontSize: 11 }}>{message}</Text>)}
      </ScrollView>}
      <TreemapView
        stocks={filtered}
        holdings={portfolio.filter(stock => assetFilter === "all" || (stock.assetType === "crypto" ? "crypto" : "stock") === assetFilter)}
        selectionKey={`${portfolioMeta?.activeId}:${assetFilter}`}
        grouping={treemapGrouping}
        onGroupingChange={setTreemapGrouping}
        colorMode={colorMode}
        onCellPress={handleCellPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
});
