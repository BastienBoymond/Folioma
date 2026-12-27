import { useEffect, useRef, useState } from "react";
import { AppState, Linking } from "react-native";
import type { PremiumCheckoutStatus } from "@folioma/shared-types";
import { useAuthStore } from "../store/useAuthStore";
import * as api from "../services/api";

export function usePremiumCheckout() {
  const { user, loggedIn, init } = useAuthStore();
  const [status, setStatus] = useState<PremiumCheckoutStatus>("loading");
  const [retry, setRetry] = useState(0);
  const [subscribing, setSubscribing] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);

  useEffect(() => {
    const listener = AppState.addEventListener("change", next => {
      if (next === "active") setRetry(value => value + 1);
    });
    return () => listener.remove();
  }, []);

  useEffect(() => {
    let active = true;
    setStatus("loading");
    setError("");
    if (!loggedIn) { setStatus("anonymous"); return; }
    void api.getSubscription().then(subscription => {
      if (!active) return;
      setStatus(subscription.tier === "paid" ? "paid" : "free");
      useAuthStore.setState(current => current.user && current.user.id === user?.id
        ? { user: { ...current.user, tier: subscription.tier, billingEnabled: subscription.billingEnabled } } : {});
    }).catch(async () => {
      const authenticated = await api.isLoggedIn().catch(() => true);
      if (!active) return;
      setStatus("unavailable");
      setError(authenticated ? "Impossible de vérifier votre abonnement. Réessayez dans un instant." : "Votre session a expiré. Reconnectez-vous pour continuer.");
      if (!authenticated) void init();
    });
    return () => { active = false; };
  }, [loggedIn, user?.id, user?.tier, retry, init]);

  async function handleSubscribe() {
    if (pending.current || !loggedIn || status !== "free") return;
    pending.current = true;
    setSubscribing(true);
    setError("");
    try {
      const url = await api.createCheckout();
      await Linking.openURL(url);
    } catch {
      const authenticated = await api.isLoggedIn().catch(() => true);
      setError(authenticated ? "Le paiement est indisponible pour le moment. Réessayez." : "Votre session a expiré. Reconnectez-vous pour continuer.");
      if (!authenticated) { setStatus("unavailable"); void init(); }
    } finally {
      pending.current = false;
      setSubscribing(false);
    }
  }

  return { status, loggedIn, subscribing, error, handleSubscribe, retry: () => setRetry(value => value + 1) };
}
