"use client";
import { useEffect, useRef, useState } from "react";
import type { PremiumCheckoutStatus } from "@folioma/shared-types";
import { api } from "./api";

export function usePremiumCheckout() {
  const pending = useRef(false);
  const [status, setStatus] = useState<PremiumCheckoutStatus>("loading");
  const [retry, setRetry] = useState(0);
  const [subscribing, setSubscribing] = useState(false);
  const [error, setError] = useState("");
  const [billingEnabled, setBillingEnabled] = useState(true);

  useEffect(() => {
    let active = true;
    setStatus("loading");
    setError("");
    void (async () => {
      try {
        if (!(await api.isLoggedIn())) {
          if (active) setStatus("anonymous");
          return;
        }
        const subscription = await api.getSubscription();
        if (active) {
          setStatus(subscription.tier === "paid" ? "paid" : "free");
          setBillingEnabled(subscription.billingEnabled !== false);
        }
      } catch {
        const loggedIn = await api.isLoggedIn().catch(() => true);
        if (active) {
          setStatus(loggedIn ? "unavailable" : "anonymous");
          setError(
            loggedIn
              ? "Impossible de vérifier votre abonnement. Réessayez dans un instant."
              : "Votre session a expiré. Reconnectez-vous pour continuer.",
          );
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [retry]);

  async function handleSubscribe() {
    if (pending.current || status !== "free") return;
    pending.current = true;
    setSubscribing(true);
    setError("");
    try {
      const url = await api.createCheckout();
      window.location.href = url;
    } catch {
      const loggedIn = await api.isLoggedIn().catch(() => true);
      if (!loggedIn) setStatus("anonymous");
      setError(
        loggedIn
          ? "Le paiement est indisponible pour le moment. Réessayez."
          : "Votre session a expiré. Reconnectez-vous pour continuer.",
      );
      pending.current = false;
      setSubscribing(false);
    }
  }

  return { status, billingEnabled, subscribing, error, handleSubscribe, retry: () => setRetry(value => value + 1) };
}
