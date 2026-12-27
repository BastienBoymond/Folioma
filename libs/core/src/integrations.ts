import type {
  CreatedIntegrationKey,
  CreateIntegrationKey,
  IntegrationCredential,
  IntegrationPermission,
  IntegrationSettings,
} from "@folioma/shared-types";

export const INTEGRATION_PERMISSIONS: Record<IntegrationPermission, string> = {
  read: "Lecture seule",
  read_write: "Lecture et écriture",
};
export const INTEGRATION_DESCRIPTION =
  "Connectez vos outils à tous vos portefeuilles et actifs synchronisés, actuels et futurs. Les données invitées sont accessibles après leur synchronisation vers le cloud. Fonctionnalité Premium.";
export const INTEGRATION_WRITE_DESCRIPTION =
  "L’accès en écriture permet de créer, modifier et supprimer vos données directement, sans validation supplémentaire dans Folioma.";
export function integrationActivityLabel(action: string): string {
  const labels: Record<string, string> = {
    create_portfolio: "Portefeuille créé",
    rename_portfolio: "Portefeuille renommé",
    delete_portfolio: "Portefeuille supprimé",
    add_holding: "Position ajoutée",
    update_holding: "Position modifiée",
    remove_holding: "Position supprimée",
    set_goal: "Objectif enregistré",
    delete_goal: "Objectif supprimé",
    create_manual_asset: "Actif manuel ajouté",
    update_manual_asset: "Actif manuel modifié",
    delete_manual_asset: "Actif manuel supprimé",
  };
  return labels[action] ?? "Modification";
}
export const INTEGRATION_GUIDES = [
  {
    title: "ChatGPT",
    text: "Sur ChatGPT web, activez le mode développeur, ajoutez une connexion MCP personnalisée avec l’URL ci-dessous et choisissez OAuth. Connectez-vous à Folioma puis choisissez vos permissions. La disponibilité dépend de votre compte ChatGPT.",
  },
  {
    title: "Claude",
    text: "Dans les connecteurs de Claude, ajoutez un connecteur personnalisé avec l’URL ci-dessous. Cliquez sur Connecter, identifiez-vous dans Folioma et choisissez vos permissions.",
  },
  {
    title: "API REST",
    text: "Créez une clé puis transmettez-la dans l’en-tête Authorization: Bearer VOTRE_CLE. Pour une écriture, ajoutez Idempotency-Key avec un identifiant unique ; réutilisez-le seulement pour réessayer la même écriture. Limites : 60 appels/minute par connexion, 120 par compte.",
  },
];
export function integrationCredentialStatus(
  credential: IntegrationCredential,
  premium: boolean,
  now = Date.now(),
): string {
  return credential.revokedAt
    ? "Révoqué"
    : Date.parse(credential.expiresAt) <= now
      ? "Expiré"
      : premium
        ? "Actif"
        : "Suspendu — Premium requis";
}
export interface IntegrationSettingsState {
  data: IntegrationSettings | null;
  loading: boolean;
  busy: boolean;
  error: string;
  secret: string | null;
}
interface IntegrationSource {
  getIntegrationSettings(): Promise<IntegrationSettings>;
  createIntegrationKey(
    input: CreateIntegrationKey,
  ): Promise<CreatedIntegrationKey>;
  revokeIntegrationCredential(id: string): Promise<unknown>;
}
export function createIntegrationSettingsStore(source: IntegrationSource) {
  let state: IntegrationSettingsState = {
    data: null,
    loading: true,
    busy: false,
    error: "",
    secret: null,
  };
  let disposed = false;
  let loadId = 0;
  const listeners = new Set<(state: IntegrationSettingsState) => void>();
  const set = (patch: Partial<IntegrationSettingsState>) => {
    if (!disposed) {
      state = { ...state, ...patch };
      listeners.forEach((listener) => listener(state));
    }
  };
  const message = (error: unknown) =>
    error instanceof Error ? error.message : "La requête a échoué. Réessayez.";
  const load = async () => {
    const id = ++loadId;
    set({ loading: true, error: "" });
    try {
      const data = await source.getIntegrationSettings();
      if (id === loadId) set({ data });
    } catch (error) {
      if (id === loadId) set({ error: message(error) });
    } finally {
      if (id === loadId) set({ loading: false });
    }
  };
  return {
    getState: () => state,
    subscribe: (listener: (state: IntegrationSettingsState) => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    load,
    clearSecret: () => set({ secret: null }),
    create: async (input: CreateIntegrationKey) => {
      if (disposed || state.busy) return;
      set({ busy: true, error: "", secret: null });
      try {
        const result = await source.createIntegrationKey(input);
        set({ secret: result.secret });
        await load();
      } catch (error) {
        set({ error: message(error) });
      } finally {
        set({ busy: false });
      }
    },
    revoke: async (id: string) => {
      if (disposed || state.busy) return;
      set({ busy: true, error: "" });
      try {
        await source.revokeIntegrationCredential(id);
        set({ secret: null });
        await load();
      } catch (error) {
        set({ error: message(error) });
      } finally {
        set({ busy: false });
      }
    },
    dispose: () => {
      disposed = true;
      ++loadId;
      state = {
        data: null,
        loading: false,
        busy: false,
        error: "",
        secret: null,
      };
      listeners.clear();
    },
  };
}
