import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
} from "react-native";
import { X, Pencil, Plus, Lock } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useAppStore } from "../../store/useAppStore";
import { useAuthStore } from "../../store/useAuthStore";
import { InputModal } from "../../components/InputModal";
import { ConfirmModal } from "../../components/ConfirmModal";
import { InfoModal } from "../../components/InfoModal";
import { colors, spacing, radius } from "../../theme";
import type { RootStackParams } from "../../navigation/types";

type Props = NativeStackScreenProps<RootStackParams, "PortfolioSelector">;

const FREE_PORTFOLIO_LIMIT = 1;

export function PortfolioSelectorModal({ navigation }: Props) {
  const {
    portfolioMeta,
    switchPortfolio,
    createPortfolio,
    deletePortfolio,
    renamePortfolio,
  } = useAppStore();

  const { loggedIn, user } = useAuthStore();
  const insets = useSafeAreaInsets();

  const [inputModal, setInputModal] = useState<{
    visible: boolean;
    title: string;
    message?: string;
    placeholder?: string;
    defaultValue?: string;
    submitLabel?: string;
    onSubmit: (value: string) => void;
  }>({ visible: false, title: "", onSubmit: () => {} });

  const [confirmModal, setConfirmModal] = useState<{
    visible: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    destructive?: boolean;
    onConfirm: () => void;
  }>({ visible: false, title: "", message: "", onConfirm: () => {} });

  const [infoModal, setInfoModal] = useState<{
    visible: boolean;
    title: string;
    message: string;
  }>({ visible: false, title: "", message: "" });

  if (!portfolioMeta) return null;

  const isPremium = loggedIn && user?.tier === "paid";
  const canCreateMore =
    isPremium || portfolioMeta.portfolios.length < FREE_PORTFOLIO_LIMIT;

  const closeInputModal = () =>
    setInputModal((prev) => ({ ...prev, visible: false }));
  const closeConfirmModal = () =>
    setConfirmModal((prev) => ({ ...prev, visible: false }));
  const closeInfoModal = () =>
    setInfoModal((prev) => ({ ...prev, visible: false }));

  const handleSelect = useCallback(
    async (id: string) => {
      await switchPortfolio(id);
      navigation.goBack();
    },
    [switchPortfolio, navigation]
  );

  const handleCreate = useCallback(() => {
    if (!canCreateMore) {
      if (!loggedIn) {
        setConfirmModal({
          visible: true,
          title: "Fonctionnalité Premium",
          message:
            "Connectez-vous et passez en Premium pour créer plusieurs portefeuilles.",
          confirmLabel: "Se connecter",
          destructive: false,
          onConfirm: () => {
            closeConfirmModal();
            navigation.goBack();
            (navigation as any).navigate("AccountTab");
          },
        });
      } else {
        setInfoModal({
          visible: true,
          title: "Fonctionnalité Premium",
          message: "Passez en Premium pour créer plusieurs portefeuilles.",
        });
      }
      return;
    }

    setInputModal({
      visible: true,
      title: "Nouveau portefeuille",
      message: "Choisissez un nom pour votre portefeuille.",
      placeholder: "Nom du portefeuille",
      defaultValue: "",
      submitLabel: "Créer",
      onSubmit: async (name) => {
        closeInputModal();
        await createPortfolio(name);
        navigation.goBack();
      },
    });
  }, [createPortfolio, navigation, canCreateMore, loggedIn]);

  const handleDelete = useCallback(
    (id: string, name: string) => {
      if (portfolioMeta.portfolios.length < 2) return;
      setConfirmModal({
        visible: true,
        title: "Supprimer",
        message: `Supprimer le portefeuille \u00ab ${name} \u00bb ?`,
        confirmLabel: "Supprimer",
        destructive: true,
        onConfirm: async () => {
          closeConfirmModal();
          await deletePortfolio(id);
        },
      });
    },
    [deletePortfolio, portfolioMeta.portfolios.length]
  );

  const handleRename = useCallback(
    (id: string, currentName: string) => {
      setInputModal({
        visible: true,
        title: "Renommer",
        message: "Entrez le nouveau nom du portefeuille.",
        placeholder: "Nouveau nom",
        defaultValue: currentName,
        submitLabel: "Renommer",
        onSubmit: async (name) => {
          closeInputModal();
          if (name !== currentName) {
            await renamePortfolio(id, name);
          }
        },
      });
    },
    [renamePortfolio]
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Portefeuilles</Text>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.closeBtn}
        >
          <X size={18} color={colors.textMuted} />
        </TouchableOpacity>
      </View>

      <FlatList
        data={portfolioMeta.portfolios}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const isActive = item.id === portfolioMeta.activeId;
          return (
            <TouchableOpacity
              style={[styles.row, isActive && styles.rowActive]}
              onPress={() => handleSelect(item.id)}
              activeOpacity={0.7}
            >
              <View style={styles.rowContent}>
                <View style={styles.rowNameRow}>
                  {isActive && <View style={styles.activeDot} />}
                  <Text style={[styles.rowName, isActive && styles.rowNameActive]}>
                    {item.name}
                  </Text>
                </View>
              </View>
              <View style={styles.rowActions}>
                <TouchableOpacity
                  onPress={() => handleRename(item.id, item.name)}
                  style={styles.actionBtn}
                  hitSlop={8}
                >
                  <Pencil size={16} color={colors.textMuted} />
                </TouchableOpacity>
                {portfolioMeta.portfolios.length > 1 && (
                  <TouchableOpacity
                    onPress={() => handleDelete(item.id, item.name)}
                    style={styles.actionBtn}
                    hitSlop={8}
                  >
                    <X size={16} color={colors.textMuted} />
                  </TouchableOpacity>
                )}
              </View>
            </TouchableOpacity>
          );
        }}
      />

      <TouchableOpacity
        style={[
          styles.createBtn,
          !canCreateMore && styles.createBtnLocked,
          { marginBottom: Math.max(insets.bottom, spacing.sm) },
        ]}
        onPress={handleCreate}
      >
        {canCreateMore ? (
          <Plus size={18} color={colors.accent} />
        ) : (
          <Lock size={16} color={colors.textMuted} />
        )}
        <Text style={[styles.createText, !canCreateMore && styles.createTextLocked]}>
          {canCreateMore
            ? "Nouveau portefeuille"
            : loggedIn
              ? "Premium requis"
              : "Connectez-vous pour en créer plus"}
        </Text>
      </TouchableOpacity>

      <InputModal
        visible={inputModal.visible}
        title={inputModal.title}
        message={inputModal.message}
        placeholder={inputModal.placeholder}
        defaultValue={inputModal.defaultValue}
        submitLabel={inputModal.submitLabel}
        onSubmit={inputModal.onSubmit}
        onCancel={closeInputModal}
      />
      <ConfirmModal
        visible={confirmModal.visible}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmLabel={confirmModal.confirmLabel}
        destructive={confirmModal.destructive}
        onConfirm={confirmModal.onConfirm}
        onCancel={closeConfirmModal}
      />
      <InfoModal
        visible={infoModal.visible}
        title={infoModal.title}
        message={infoModal.message}
        onClose={closeInfoModal}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    color: colors.white,
    fontSize: 18,
    fontWeight: "700",
  },
  closeBtn: {
    padding: spacing.xs,
    borderRadius: radius.xs,
  },
  list: {
    padding: spacing.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    marginVertical: spacing.xs / 2,
    borderRadius: radius.sm,
    backgroundColor: "transparent",
  },
  rowActive: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  rowContent: {
    flex: 1,
  },
  rowNameRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  activeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
    marginRight: spacing.sm,
  },
  rowName: {
    color: colors.text,
    fontSize: 15,
  },
  rowNameActive: {
    color: colors.accent,
    fontWeight: "600",
  },
  rowActions: {
    flexDirection: "row",
    gap: spacing.xs,
  },
  actionBtn: {
    padding: spacing.xs,
    borderRadius: radius.xs,
  },
  createBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    padding: spacing.lg,
    marginHorizontal: spacing.sm,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceElevated,
  },
  createBtnLocked: {
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  createText: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: "600",
  },
  createTextLocked: {
    color: colors.textMuted,
    fontSize: 13,
  },
});
