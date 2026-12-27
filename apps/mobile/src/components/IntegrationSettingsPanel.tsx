import React, { useEffect, useRef, useState } from "react";
import {
  AppState,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  createIntegrationSettingsStore,
  integrationCredentialStatus,
  integrationActivityLabel,
  INTEGRATION_PERMISSIONS,
  INTEGRATION_DESCRIPTION,
  INTEGRATION_WRITE_DESCRIPTION,
  INTEGRATION_GUIDES,
} from "@folioma/core";
import type { IntegrationSettingsState } from "@folioma/core";
import type { IntegrationPermission } from "@folioma/shared-types";
import * as api from "../services/api";
import { colors, radius, spacing } from "../theme";

export function IntegrationSettingsPanel() {
  const store = useRef<ReturnType<
    typeof createIntegrationSettingsStore
  > | null>(null);
  const [state, setState] = useState<IntegrationSettingsState>({
    data: null,
    loading: true,
    busy: false,
    error: "",
    secret: null,
  });
  const [name, setName] = useState("");
  const [permission, setPermission] = useState<IntegrationPermission>("read");
  const [days, setDays] = useState(90);
  const [guides, setGuides] = useState(false);
  const [activity, setActivity] = useState(false);
  useEffect(() => {
    const current = createIntegrationSettingsStore(api);
    store.current = current;
    const unsubscribe = current.subscribe(setState);
    void current.load();
    const subscription = AppState.addEventListener("change", (value) => {
      if (value === "active") void current.load();
    });
    return () => {
      subscription.remove();
      unsubscribe();
      current.dispose();
    };
  }, []);
  const { data, busy } = state;
  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.title}>
        API et assistants IA
      </Text>
      <Text style={styles.text}>{INTEGRATION_DESCRIPTION}</Text>
      {state.loading && <Text style={styles.text}>Chargement…</Text>}
      {!!state.error && (
        <View>
          <Text accessibilityRole="alert" style={styles.text}>
            {state.error}
          </Text>
          <Pressable
            style={styles.button}
            onPress={() => void store.current?.load()}
          >
            <Text style={styles.text}>Réessayer</Text>
          </Pressable>
        </View>
      )}
      {data && (
        <>
          {!data.premium && (
            <Text style={styles.text}>
              Un abonnement Premium est nécessaire pour créer et utiliser une
              connexion. Vous pouvez toujours révoquer vos accès.
            </Text>
          )}
          {data.premium && (
            <View style={styles.group}>
              <Text style={styles.text}>Nom de la clé</Text>
              <TextInput
                accessibilityLabel="Nom de la clé"
                value={name}
                onChangeText={setName}
                maxLength={100}
                placeholder="Mon outil d’analyse"
                placeholderTextColor={colors.textSecondary}
                style={styles.input}
              />
              <Text style={styles.text}>Permissions</Text>
              {(["read", "read_write"] as const).map((value) => (
                <Pressable
                  key={value}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: permission === value }}
                  style={[
                    styles.button,
                    permission === value && styles.selected,
                  ]}
                  onPress={() => setPermission(value)}
                >
                  <Text style={styles.text}>
                    {INTEGRATION_PERMISSIONS[value]}
                  </Text>
                </Pressable>
              ))}
              {permission === "read_write" && (
                <Text style={styles.text}>{INTEGRATION_WRITE_DESCRIPTION}</Text>
              )}
              <Text style={styles.text}>Expiration</Text>
              <View style={styles.row}>
                {[30, 90, 365].map((value) => (
                  <Pressable
                    key={value}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: days === value }}
                    onPress={() => setDays(value)}
                    style={[styles.button, days === value && styles.selected]}
                  >
                    <Text style={styles.text}>
                      {value === 365 ? "1 an" : `${value} jours`}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Pressable
                accessibilityRole="button"
                disabled={busy || !name.trim()}
                style={[
                  styles.button,
                  styles.primary,
                  (busy || !name.trim()) && styles.disabled,
                ]}
                onPress={() =>
                  void store.current?.create({
                    name,
                    permission,
                    expiresInDays: days,
                  })
                }
              >
                <Text style={styles.text}>
                  {busy ? "Enregistrement…" : "Créer une clé"}
                </Text>
              </Pressable>
            </View>
          )}
          {state.secret && (
            <View style={[styles.group, styles.secret]}>
              <Text style={styles.text}>
                Copiez votre clé maintenant par un appui long. Elle ne sera plus
                affichée.
              </Text>
              <Text
                selectable
                accessibilityLabel="Nouvelle clé API"
                style={styles.text}
              >
                {state.secret}
              </Text>
              <Pressable
                style={styles.button}
                onPress={() => store.current?.clearSecret()}
              >
                <Text style={styles.text}>J’ai conservé ma clé</Text>
              </Pressable>
            </View>
          )}
          <Text accessibilityRole="header" style={styles.title}>
            Vos accès
          </Text>
          {!data.credentials.length && (
            <Text style={styles.text}>Aucune connexion pour le moment.</Text>
          )}
          {data.credentials.map((credential) => (
            <View key={credential.id} style={styles.credential}>
              <Text style={styles.strong}>{credential.name}</Text>
              <Text style={styles.text}>
                {credential.kind === "key" ? "Clé API" : "Assistant IA"} ·{" "}
                {INTEGRATION_PERMISSIONS[credential.permission]} ·{" "}
                {integrationCredentialStatus(credential, data.premium)}
              </Text>
              <Text style={styles.text}>
                Expire le{" "}
                {new Date(credential.expiresAt).toLocaleDateString("fr-FR")} ·
                Dernière utilisation :{" "}
                {credential.lastUsedAt
                  ? new Date(credential.lastUsedAt).toLocaleString("fr-FR")
                  : "jamais"}
              </Text>
              {!!credential.prefix && (
                <Text style={styles.text}>{credential.prefix}…</Text>
              )}
              {!credential.revokedAt && (
                <Pressable
                  accessibilityLabel={`Révoquer ${credential.name}`}
                  style={styles.button}
                  disabled={busy}
                  onPress={() => void store.current?.revoke(credential.id)}
                >
                  <Text style={styles.text}>Révoquer</Text>
                </Pressable>
              )}
            </View>
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: guides }}
            onPress={() => setGuides(!guides)}
          >
            <Text style={styles.strong}>
              Connecter un outil {guides ? "−" : "+"}
            </Text>
          </Pressable>
          {guides && (
            <View style={styles.group}>
              <Text selectable style={styles.text}>
                URL MCP :{" "}
                {data.mcpUrl ?? "Connexion IA en cours de configuration."}
              </Text>
              <Text selectable style={styles.text}>
                URL API : {data.apiUrl}
              </Text>
              <Pressable
                accessibilityRole="link"
                onPress={() => {
                  void Linking.openURL(data.apiUrl.replace(/\/v1$/, "/docs"));
                }}
              >
                <Text style={styles.text}>Documentation de l’API ↗</Text>
              </Pressable>
              {INTEGRATION_GUIDES.map((guide) => (
                <View key={guide.title}>
                  <Text style={styles.strong}>{guide.title}</Text>
                  <Text style={styles.text}>{guide.text}</Text>
                </View>
              ))}
              <Text style={styles.text}>
                Pour modifier les permissions, révoquez l’accès puis créez une
                nouvelle connexion.
              </Text>
            </View>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: activity }}
            onPress={() => setActivity(!activity)}
          >
            <Text style={styles.strong}>
              Activité récente {activity ? "−" : "+"}
            </Text>
          </Pressable>
          {activity &&
            (data.activity.length ? (
              data.activity.map((item) => (
                <Text key={item.id} style={styles.text}>
                  {integrationActivityLabel(item.action)} par{" "}
                  {item.credentialName} ·{" "}
                  {new Date(item.createdAt).toLocaleString("fr-FR")}
                </Text>
              ))
            ) : (
              <Text style={styles.text}>
                Aucune modification par une intégration.
              </Text>
            ))}
        </>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  panel: {
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderColor: colors.border,
    borderWidth: 1,
    gap: spacing.md,
  },
  group: { gap: spacing.sm },
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  title: { color: colors.text, fontSize: 18, fontWeight: "600" },
  strong: { color: colors.text, fontWeight: "600", fontSize: 14 },
  text: { color: colors.text, fontSize: 13, lineHeight: 20 },
  input: {
    color: colors.text,
    backgroundColor: colors.bg,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  button: {
    padding: spacing.md,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
  },
  selected: { borderColor: colors.accent },
  primary: { backgroundColor: colors.accent },
  disabled: { opacity: 0.5 },
  credential: {
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  secret: {
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radius.md,
  },
});
