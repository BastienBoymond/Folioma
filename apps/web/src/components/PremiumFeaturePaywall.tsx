"use client";

import { useEffect, useRef } from "react";
import { ArrowRight, LockKeyhole, ShieldCheck } from "lucide-react";
import { PREMIUM_FEATURES } from "@folioma/core";
import type { PremiumPaywallProps } from "@folioma/shared-types";
import { useAuth } from "@/lib/auth-context";
import { usePremiumCheckout } from "@/lib/usePremiumCheckout";
import "./PremiumFeaturePaywall.css";

export function PremiumFeaturePaywall({ feature, onBack, onUpgrade }: PremiumPaywallProps) {
  const details = PREMIUM_FEATURES[feature];
  const heading = useRef<HTMLHeadingElement>(null);
  const { status, error, subscribing, handleSubscribe, retry } = usePremiumCheckout();
  const { refreshUser } = useAuth();
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [feature]);

  return <section className="allocation-paywall" aria-label={`${details.name} — accès Premium`} onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); onBack(); } }}>
    <header className="allocation-paywall-heading"><h2>{details.name}</h2><span>Aperçu illustratif</span></header>
    <div className="allocation-paywall-stage">
      <div className="allocation-paywall-preview" aria-hidden="true">
        {details.previewLabels.map((label, index) => <div className="allocation-paywall-tile" key={label}>
          <span>{label}</span><strong>— —</strong><div className="allocation-paywall-bars">{[65, 90, 40, 72, 52].map((height, row) => <i key={row} style={{ height: `${height - index * 6}%` }} />)}</div>
        </div>)}
        <div className="allocation-paywall-preview-table">{details.previewLabels.map(label => <div key={label}><span>{label}</span><i /><b>—</b></div>)}</div>
      </div>
      <div className="allocation-paywall-card">
        <span className="allocation-paywall-lock"><LockKeyhole size={22} aria-hidden="true" /></span>
        <p className="allocation-paywall-eyebrow">Réservé à Premium</p>
        <h3 ref={heading} tabIndex={-1}>{details.headline}</h3>
        <p className="allocation-paywall-description">{details.description}</p>
        <p className="allocation-paywall-price"><strong>4,99 €</strong><span>/ mois</span></p>
        <p className="allocation-paywall-terms">Toutes les fonctions Premium · Résiliable à tout moment.</p>
        {error && <p className="allocation-paywall-error" role="alert">{error}</p>}
        {status === "loading" ? <p className="allocation-paywall-status" role="status">Vérification de votre compte…</p>
          : status === "paid" ? <><p>Vous êtes déjà Premium !</p><button type="button" className="allocation-paywall-primary" onClick={() => void refreshUser()}>Actualiser mon accès</button></>
          : status === "unavailable" ? <button type="button" className="allocation-paywall-primary" onClick={retry}>Réessayer</button>
          : status === "anonymous" ? <button type="button" className="allocation-paywall-primary" onClick={onUpgrade}>Se connecter pour continuer</button>
          : <button type="button" className="allocation-paywall-primary" disabled={subscribing} onClick={handleSubscribe}>{subscribing ? "Ouverture du paiement…" : "Débloquer avec Premium"}{!subscribing && <ArrowRight size={17} aria-hidden="true" />}</button>}
        <p className="allocation-paywall-payment"><ShieldCheck size={13} aria-hidden="true" />Confirmation sur le paiement sécurisé Stripe.</p>
        <button type="button" className="allocation-paywall-back" onClick={onBack}>Revenir à la vue d’ensemble</button>
      </div>
    </div>
    {feature !== "contribution" && <p className="allocation-paywall-footnote">La couverture dépend des ETF et des données disponibles. Les sources et les limites sont indiquées dans l’analyse.</p>}
  </section>;
}
