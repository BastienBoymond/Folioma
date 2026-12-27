"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { INTEGRATION_WRITE_DESCRIPTION } from "@folioma/core";
import type {
  IntegrationConsent,
  IntegrationPermission,
} from "@folioma/shared-types";

function ConnectForm() {
  const params = useSearchParams();
  const router = useRouter();
  const request = params.get("request") ?? "";
  const [consent, setConsent] = useState<IntegrationConsent | null>(null);
  const [permission, setPermission] = useState<IntegrationPermission>("read");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let disposed = false;
    void (async () => {
      if (!request) {
        setError(
          "Demande de connexion manquante. Recommencez depuis votre assistant.",
        );
        return;
      }
      if (!(await api.isLoggedIn())) {
        router.replace(
          `/login?redirect=${encodeURIComponent(`/connect?request=${encodeURIComponent(request)}`)}`,
        );
        return;
      }
      try {
        const result = await api.getIntegrationConsent(request);
        if (!disposed) setConsent(result);
      } catch (error) {
        if (!disposed)
          setError(
            error instanceof Error ? error.message : "Connexion impossible.",
          );
      }
    })();
    return () => {
      disposed = true;
    };
  }, [request, router]);
  async function submit(approved: boolean) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await api.submitIntegrationConsent(
        request,
        approved,
        permission,
      );
      const destination = new URL(result.redirectTo);
      const apiOrigin = new URL(
        process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000/api",
      ).origin;
      if (destination.origin !== apiOrigin)
        throw new Error("Redirection invalide.");
      window.location.assign(destination.href);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Connexion impossible.",
      );
      setBusy(false);
    }
  }
  return (
    <main className="standalone-page min-h-dvh p-4 sm:p-6">
      <section className="mx-auto my-4 max-w-lg rounded-2xl border border-border bg-surface p-5 sm:p-8 space-y-5">
        <h1 className="text-2xl font-semibold">
          Connecter un assistant à Folioma
        </h1>
        {error && <p role="alert">{error}</p>}
        {!consent && !error && <p role="status">Chargement…</p>}
        {consent && (
          <>
            <p>
              <strong>{consent.clientName}</strong> demande accès à tous vos
              portefeuilles, objectifs et actifs manuels synchronisés, actuels
              et futurs.
            </p>
            <p className="text-sm text-text-muted">
              Votre abonnement Folioma Premium est requis. Vous pourrez révoquer
              cet accès dans « API et assistants IA ».
            </p>
            <p className="text-sm text-text-muted">
              Une reconnexion remplace les accès précédents de cet assistant
              pour ce compte.
            </p>
            <label className="block">
              <input
                type="radio"
                name="permission"
                checked={permission === "read"}
                onChange={() => setPermission("read")}
              />{" "}
              Lecture seule
            </label>
            {consent.writeRequested && (
              <label className="block">
                <input
                  type="radio"
                  name="permission"
                  checked={permission === "read_write"}
                  onChange={() => setPermission("read_write")}
                />{" "}
                Lecture et écriture
              </label>
            )}
            {permission === "read_write" && (
              <p>{INTEGRATION_WRITE_DESCRIPTION}</p>
            )}
            <div className="flex gap-3">
              <button
                disabled={busy}
                className="rounded-lg bg-border px-4 py-2 disabled:opacity-50"
                onClick={() => void submit(false)}
              >
                Refuser
              </button>
              <button
                disabled={busy}
                className="rounded-lg bg-accent px-4 py-2 disabled:opacity-50"
                onClick={() => void submit(true)}
              >
                {busy ? "Connexion…" : "Autoriser l’accès"}
              </button>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
export default function ConnectPage() {
  return (
    <Suspense>
      <ConnectForm />
    </Suspense>
  );
}
