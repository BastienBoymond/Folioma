import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { LogOut, Upload, Download, User, Crown } from "lucide-react-native";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useAuthStore } from "../../store/useAuthStore";
import { useAppStore } from "../../store/useAppStore";
import * as api from "../../services/api";
import { createPortfolioManager } from "@folioma/portfolio-manager";
import { createHistoryManager } from "@folioma/history-manager";
import { asyncStorageAdapter } from "../../services/storage-adapter";
import { ConfirmModal } from "../../components/ConfirmModal";
import { InfoModal } from "../../components/InfoModal";
import { IntegrationSettingsPanel } from "../../components/IntegrationSettingsPanel";
import { colors, spacing, radius } from "../../theme";
import type { AccountStackParams } from "../../navigation/types";

export function AccountScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<AccountStackParams>>();
  const { user, loggedIn, logout } = useAuthStore();
  const { init } = useAppStore();
  const [syncing, setSyncing] = useState(false);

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
    type: "success" | "error";
  }>({ visible: false, title: "", message: "", type: "success" });

  const closeConfirmModal = () =>
    setConfirmModal((prev) => ({ ...prev, visible: false }));
  const closeInfoModal = () =>
    setInfoModal((prev) => ({ ...prev, visible: false }));

  const handleLogout = () => {
    setConfirmModal({
      visible: true,
      title: "Déconnexion",
      message: "Voulez-vous vous déconnecter ?",
      confirmLabel: "Déconnexion",
      destructive: true,
      onConfirm: async () => {
        closeConfirmModal();
        await logout();
        await init();
      },
    });
  };

  const handleUpload = async () => {
    if (!loggedIn || syncing) return;
    setSyncing(true);
    try {
      const local = createPortfolioManager(asyncStorageAdapter);
      await local.migrateIfNeeded();
      const history = createHistoryManager(asyncStorageAdapter, async () => (await local.getPortfolioMeta()).activeId);
      await api.syncUpload(await local.getSyncCollection(history.getHistory), "replace");
      await init();
      setInfoModal({
        visible: true,
        title: "Succès",
        message: "Portefeuilles et actifs locaux envoyés vers le cloud",
        type: "success",
      });
    } catch (err: any) {
      setInfoModal({
        visible: true,
        title: "Erreur",
        message: err.message,
        type: "error",
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleDownload = async () => {
    if (!loggedIn) return;
    setSyncing(true);
    try {
      await init();
      setInfoModal({
        visible: true,
        title: "Succès",
        message: "Données synchronisées depuis le cloud",
        type: "success",
      });
    } catch (err: any) {
      setInfoModal({
        visible: true,
        title: "Erreur",
        message: err.message,
        type: "error",
      });
    } finally {
      setSyncing(false);
    }
  };

  if (!loggedIn) {
    return (
      <View style={styles.container}>
        <View style={styles.centered}>
          <User size={48} color={colors.textMuted} />
          <Text style={styles.notLoggedTitle}>Non connecté</Text>
          <Text style={styles.notLoggedSubtitle}>
            Connectez-vous pour synchroniser vos portefeuilles entre vos appareils
          </Text>
        </View>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* User info */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.avatar}>
            <User size={24} color={colors.accent} />
          </View>
          <View style={styles.userInfo}>
            <Text style={styles.email}>{user?.email}</Text>
            {user?.billingEnabled !== false && (
              <View style={styles.tierBadge}>
                <Text style={styles.tierText}>
                  {user?.tier === "paid" ? "Premium" : "Gratuit"}
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>

      {/* Sync section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Synchronisation</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.actionRow}
            onPress={handleDownload}
            disabled={syncing}
          >
            <Download size={20} color={colors.text} />
            <View style={styles.actionContent}>
              <Text style={styles.actionTitle}>Récupérer depuis le cloud</Text>
              <Text style={styles.actionSubtitle}>
                Charger vos portefeuilles sauvegardés
              </Text>
            </View>
            {syncing && <ActivityIndicator size="small" color={colors.textSecondary} />}
          </TouchableOpacity>

          <View style={styles.separator} />

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => setConfirmModal({ visible: true, title: "Envoyer les données locales", message: "Tous les portefeuilles et actifs du serveur seront remplacés par les données locales de cet appareil. Continuer ?", confirmLabel: "Remplacer", destructive: true, onConfirm: () => { closeConfirmModal(); void handleUpload(); } })}
            disabled={syncing}
          >
            <Upload size={20} color={colors.text} />
            <View style={styles.actionContent}>
              <Text style={styles.actionTitle}>Envoyer vers le cloud</Text>
              <Text style={styles.actionSubtitle}>
                Envoyer tous les portefeuilles et actifs locaux
              </Text>
            </View>
            {syncing && <ActivityIndicator size="small" color={colors.textSecondary} />}
          </TouchableOpacity>
        </View>
      </View>

      {/* Premium upgrade */}
      {user?.tier !== "paid" && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Abonnement</Text>
          <TouchableOpacity
            style={styles.upgradeBtn}
            onPress={() => navigation.navigate("Pricing")}
          >
            <Crown size={20} color={colors.accent} />
            <View style={styles.actionContent}>
              <Text style={styles.actionTitle}>Passer en Premium</Text>
              <Text style={styles.actionSubtitle}>
                Résumés IA, portefeuilles illimités et plus
              </Text>
            </View>
          </TouchableOpacity>
        </View>
      )}

      <IntegrationSettingsPanel />
      {/* Logout */}
      <View style={styles.section}>
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <LogOut size={18} color={colors.down} />
          <Text style={styles.logoutText}>Se déconnecter</Text>
        </TouchableOpacity>
      </View>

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
        type={infoModal.type}
        onClose={closeInfoModal}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.xl,
    gap: spacing.md,
  },
  notLoggedTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "600",
  },
  notLoggedSubtitle: {
    color: colors.textMuted,
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    padding: spacing.lg,
    gap: spacing.md,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.accentGlow,
    justifyContent: "center",
    alignItems: "center",
  },
  userInfo: {
    flex: 1,
    gap: spacing.xs,
  },
  email: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  tierBadge: {
    alignSelf: "flex-start",
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  tierText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    paddingHorizontal: spacing.xs,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: spacing.lg,
    gap: spacing.md,
  },
  actionContent: {
    flex: 1,
    gap: 2,
  },
  actionTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "500",
  },
  actionSubtitle: {
    color: colors.textMuted,
    fontSize: 12,
  },
  separator: {
    height: 1,
    backgroundColor: colors.border,
    marginHorizontal: spacing.lg,
  },
  upgradeBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.accent,
    padding: spacing.lg,
    gap: spacing.md,
  },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
  },
  logoutText: {
    color: colors.down,
    fontSize: 14,
    fontWeight: "600",
  },
});
