import React, { useCallback, useState } from "react";
import { View, Text, TouchableOpacity, FlatList, StyleSheet } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useAppStore } from "../../store/useAppStore";
import { StockRow } from "../../components/StockRow";
import { EmptyState } from "../../components/EmptyState";
import { ConfirmModal } from "../../components/ConfirmModal";
import { colors } from "../../theme";
import type { PortfolioStackParams } from "../../navigation/types";


type Props = NativeStackScreenProps<PortfolioStackParams, "PortfolioList">;

export function PortfolioListScreen({ navigation }: Props) {
  const { portfolio, enrichedStocks, removeStock } = useAppStore();

  const [confirmModal, setConfirmModal] = useState<{
    visible: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => void;
  }>({ visible: false, title: "", message: "", onConfirm: () => {} });

  const closeConfirmModal = () =>
    setConfirmModal((prev) => ({ ...prev, visible: false }));

  const handleDelete = useCallback(
    (id: string, name: string) => {
      setConfirmModal({
        visible: true,
        title: "Supprimer",
        message: `Supprimer \u00ab ${name} \u00bb du portefeuille ?`,
        confirmLabel: "Supprimer",
        onConfirm: () => {
          closeConfirmModal();
          removeStock(id);
        },
      });
    },
    [removeStock]
  );

  const handlePress = useCallback(
    (stockId: string) => {
      const enriched = enrichedStocks.find((e) => e.id === stockId);
      if (enriched) {
        navigation.navigate("StockDetail", { stock: enriched });
      } else {
        const stock = portfolio.find((item) => item.id === stockId);
        if (stock) navigation.navigate("AddStock", { stock });
      }
    },
    [navigation, enrichedStocks, portfolio]
  );

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={() => navigation.navigate("ImportPortfolio")} style={{ padding: 12 }}><Text style={{ color: colors.accent }}>Importer un relevé CSV</Text></TouchableOpacity>
      <FlatList
        data={portfolio}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const enriched = enrichedStocks.find((e) => e.id === item.id);
          return (
            <StockRow
              stock={item}
              enriched={enriched}
              onPress={() => handlePress(item.id)}
              onDelete={() =>
                handleDelete(item.id, enriched?.name ?? item.code)
              }
            />
          );
        }}
        ListEmptyComponent={
          <EmptyState message="Aucune action dans ce portefeuille" />
        }
      />
      <ConfirmModal
        visible={confirmModal.visible}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmLabel={confirmModal.confirmLabel}
        destructive
        onConfirm={confirmModal.onConfirm}
        onCancel={closeConfirmModal}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  list: {
    paddingVertical: 4,
  },
});
