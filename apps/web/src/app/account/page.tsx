"use client";

import Link from "next/link";
import { analyticsEnabled, metaEnabled, resetAnalyticsSession } from "@/lib/analytics";
import { AnalyticsConsentPanel } from "../../../../shared/AnalyticsConsent";
import { IntegrationSettingsPanel } from "@/components/IntegrationSettingsPanel";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { AuthUser } from "@folioma/api-client";
import { User, Crown, LogOut, CreditCard, Loader2 } from "lucide-react";

export default function AccountPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [tier, setTier] = useState("");
  const [billingEnabled, setBillingEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [portalLoading, setPortalLoading] = useState(false);

  useEffect(() => {
    Promise.all([api.getProfile().catch(() => api.getUser()), api.getSubscription().catch(() => null)])
      .then(([u, sub]) => {
        setUser(u);
        if (sub) {
          setTier(sub.tier);
          setBillingEnabled(sub.billingEnabled !== false);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleLogout() {
    await api.logout();
    resetAnalyticsSession();
    router.push("/login");
  }

  async function handleManageSubscription() {
    setPortalLoading(true);
    try {
      const url = await api.createPortal();
      window.location.href = url;
    } catch {
      // ignore
    } finally {
      setPortalLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 size={24} className="animate-spin text-text-muted" />
      </div>
    );
  }

  const isPremium = tier === "paid";

  return (
    <div className="standalone-page min-h-dvh px-4">
      <div className="mx-auto w-full max-w-2xl py-8">
        <div className="bg-surface border border-border rounded-2xl p-5 sm:p-8">
          <div className="text-center mb-6">
            <div className="w-14 h-14 mx-auto rounded-full bg-border/30 flex items-center justify-center mb-3">
              <User size={28} className="text-text-muted" />
            </div>
            <p className="text-white font-medium break-words">{user?.email}</p>
            {billingEnabled && (
              <span
                className={`inline-block mt-1 text-xs px-2 py-0.5 rounded-full font-medium ${
                  isPremium
                    ? "bg-accent/10 text-accent"
                    : "bg-border/50 text-text-muted"
                }`}
              >
                {isPremium ? "Premium" : "Gratuit"}
              </span>
            )}
          </div>

          <div className="space-y-2">
            {user?.isAdmin && <Link href="/admin/analytics" className="block py-3 text-center rounded-lg bg-accent/10 text-accent">Audience et conversions</Link>}
            {user?.isAdmin && <Link href="/admin/users" className="block py-3 text-center rounded-lg bg-accent/10 text-accent">Utilisateurs et patrimoine</Link>}
            {billingEnabled && (isPremium ? (
              <button
                onClick={handleManageSubscription}
                disabled={portalLoading}
                className="w-full flex items-center justify-center gap-2 py-2.5 bg-border/30 hover:bg-border/50 text-text rounded-lg text-sm font-medium transition disabled:opacity-50"
              >
                <CreditCard size={16} />
                {portalLoading
                  ? "Redirection…"
                  : "Gérer l'abonnement"}
              </button>
            ) : (
              <button
                onClick={() => router.push("/pricing")}
                className="w-full flex items-center justify-center gap-2 py-2.5 bg-accent/10 hover:bg-accent/20 text-accent rounded-lg text-sm font-medium transition"
              >
                <Crown size={16} />
                Passer en Premium
              </button>
            ))}

            <AnalyticsConsentPanel
              enabled={analyticsEnabled}
              marketingEnabled={metaEnabled}
              triggerVariant="inline"
            />

            <button
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 py-2.5 bg-down/10 hover:bg-down/20 text-down rounded-lg text-sm font-medium transition"
            >
              <LogOut size={16} />
              Déconnexion
            </button>
          </div>

          <button
            onClick={() => router.push("/dashboard")}
            className="w-full text-center text-sm text-text-muted hover:text-text mt-4 transition"
          >
            Retour au tableau de bord
          </button>
        </div>
        <IntegrationSettingsPanel />
      </div>
    </div>
  );
}
