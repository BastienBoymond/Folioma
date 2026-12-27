"use client";
import { useEffect, useRef, useState } from "react";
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
import { api } from "@/lib/api";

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
  useEffect(() => {
    const current = createIntegrationSettingsStore(api);
    store.current = current;
    const unsubscribe = current.subscribe(setState);
    void current.load();
    const refresh = () => {
      if (document.visibilityState === "visible") void current.load();
    };
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      unsubscribe();
      current.dispose();
    };
  }, []);
  const { data, busy } = state;
  const inputClass =
    "w-full rounded-lg border border-border bg-bg p-2 text-text";
  const buttonClass =
    "rounded-lg bg-border px-3 py-2 text-sm text-text disabled:opacity-50";
  return (
    <section
      className="mt-6 rounded-2xl border border-border bg-surface p-6 space-y-4"
      aria-labelledby="integrations-heading"
    >
      <h2 id="integrations-heading" className="text-xl font-semibold">
        API et assistants IA
      </h2>
      <p className="text-sm text-text-muted">{INTEGRATION_DESCRIPTION}</p>
      {state.loading && <p role="status">Chargement…</p>}
      {state.error && (
        <div role="alert">
          <p>{state.error}</p>
          <button
            type="button"
            className={buttonClass}
            onClick={() => void store.current?.load()}
          >
            Réessayer
          </button>
        </div>
      )}
      {data && (
        <>
          {!data.premium && (
            <p>
              Un abonnement Premium est nécessaire pour créer et utiliser une
              connexion. Vous pouvez toujours révoquer vos accès.
            </p>
          )}
          {data.premium && (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                void store.current?.create({
                  name,
                  permission,
                  expiresInDays: days,
                });
              }}
            >
              <label className="block text-sm">
                Nom de la clé
                <input
                  className={inputClass}
                  required
                  maxLength={100}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Mon outil d’analyse"
                />
              </label>
              <label className="block text-sm">
                Permissions
                <select
                  aria-label="Permissions"
                  className={inputClass}
                  value={permission}
                  onChange={(event) =>
                    setPermission(
                      event.target.value === "read_write"
                        ? "read_write"
                        : "read",
                    )
                  }
                >
                  <option value="read">Lecture seule</option>
                  <option value="read_write">Lecture et écriture</option>
                </select>
              </label>
              {permission === "read_write" && (
                <p className="text-sm text-text-muted">
                  {INTEGRATION_WRITE_DESCRIPTION}
                </p>
              )}
              <label className="block text-sm">
                Expiration
                <select
                  aria-label="Expiration"
                  className={inputClass}
                  value={days}
                  onChange={(event) => setDays(Number(event.target.value))}
                >
                  <option value={30}>30 jours</option>
                  <option value={90}>90 jours</option>
                  <option value={365}>1 an</option>
                </select>
              </label>
              <button disabled={busy} className={`${buttonClass} !bg-accent`}>
                {busy ? "Enregistrement…" : "Créer une clé"}
              </button>
            </form>
          )}
          {state.secret && (
            <div
              className="space-y-2 rounded-lg border border-accent p-3"
              role="status"
            >
              <p>Copiez votre clé maintenant. Elle ne sera plus affichée.</p>
              <textarea
                aria-label="Nouvelle clé API"
                readOnly
                value={state.secret}
                className={inputClass}
                onFocus={(event) => event.target.select()}
              />
              <button
                type="button"
                className={buttonClass}
                onClick={() => store.current?.clearSecret()}
              >
                J’ai conservé ma clé
              </button>
            </div>
          )}
          <h3 className="font-semibold">Vos accès</h3>
          {!data.credentials.length && (
            <p className="text-sm text-text-muted">
              Aucune connexion pour le moment.
            </p>
          )}
          <ul className="space-y-3">
            {data.credentials.map((credential) => (
              <li
                key={credential.id}
                className="rounded-lg border border-border p-3 space-y-1"
              >
                <strong>{credential.name}</strong>
                <p className="text-sm">
                  {credential.kind === "key" ? "Clé API" : "Assistant IA"} ·{" "}
                  {INTEGRATION_PERMISSIONS[credential.permission]} ·{" "}
                  {integrationCredentialStatus(credential, data.premium)}
                </p>
                <p className="text-xs text-text-muted">
                  Expire le{" "}
                  {new Date(credential.expiresAt).toLocaleDateString("fr-FR")} ·
                  Dernière utilisation :{" "}
                  {credential.lastUsedAt
                    ? new Date(credential.lastUsedAt).toLocaleString("fr-FR")
                    : "jamais"}
                </p>
                {credential.prefix && <code>{credential.prefix}…</code>}
                {!credential.revokedAt && (
                  <div>
                    <button
                      type="button"
                      className={buttonClass}
                      disabled={busy}
                      onClick={() => void store.current?.revoke(credential.id)}
                      aria-label={`Révoquer ${credential.name}`}
                    >
                      Révoquer
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <details>
            <summary className="cursor-pointer font-semibold">
              Connecter un outil
            </summary>
            <div className="space-y-3 pt-3">
              <p className="text-sm">
                URL MCP :{" "}
                {data.mcpUrl ? (
                  <code className="break-all">{data.mcpUrl}</code>
                ) : (
                  "Connexion IA en cours de configuration."
                )}
              </p>
              <p className="text-sm">
                URL API : <code className="break-all">{data.apiUrl}</code>
              </p>
              <a
                className="block text-sm underline"
                href={data.apiUrl.replace(/\/v1$/, "/docs")}
                target="_blank"
                rel="noopener noreferrer"
              >
                Documentation de l’API
              </a>
              {INTEGRATION_GUIDES.map((guide) => (
                <div key={guide.title}>
                  <h4 className="font-semibold">{guide.title}</h4>
                  <p className="text-sm text-text-muted">{guide.text}</p>
                </div>
              ))}
              <p className="text-sm">
                Exemples : « Analyse la concentration de mon portefeuille » ; «
                Compare mon allocation et mes objectifs ». Pour modifier les
                permissions, révoquez l’accès puis créez une nouvelle connexion.
              </p>
            </div>
          </details>
          <details>
            <summary className="cursor-pointer font-semibold">
              Activité récente
            </summary>
            {data.activity.length ? (
              <ul className="space-y-2 pt-2">
                {data.activity.map((activity) => (
                  <li key={activity.id} className="text-sm">
                    {integrationActivityLabel(activity.action)} par{" "}
                    {activity.credentialName} ·{" "}
                    {new Date(activity.createdAt).toLocaleString("fr-FR")}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-text-muted">
                Aucune modification par une intégration.
              </p>
            )}
          </details>
        </>
      )}
    </section>
  );
}
