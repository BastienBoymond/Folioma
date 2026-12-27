"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ChartNoAxesCombined, Check, Layers3, ShieldCheck, Target } from "lucide-react";
import { usePremiumCheckout } from "@/lib/usePremiumCheckout";
import styles from "./pricing.module.css";

export default function PricingPage() {
  const router = useRouter();
  const { status, billingEnabled, subscribing, error, handleSubscribe, retry } = usePremiumCheckout();

  useEffect(() => {
    if (!billingEnabled) router.replace("/dashboard");
  }, [billingEnabled, router]);

  const freeHref = status === "anonymous" ? "/register" : "/dashboard";

  return (
    <main className={`standalone-page ${styles.page}`}>
      <div className={styles.container}>
        <nav className={styles.topbar} aria-label="Navigation">
          <Link href="/dashboard" className={styles.brand}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-icon.png" width={28} height={28} alt="" />
            Folioma
          </Link>
          <Link href="/dashboard" className={styles.back}>Retour au tableau de bord</Link>
        </nav>

        <header className={styles.hero}>
          <p className={styles.eyebrow}>Folioma Premium</p>
          <h1>Comprenez vos placements.<br /><span>Préparez la suite.</span></h1>
          <p className={styles.intro}>Vos ETF, vos prochains versements et tous vos portefeuilles, au même endroit.</p>
        </header>

        <div className={styles.layout}>
          <section className={styles.benefits} aria-label="Les avantages Premium">
            {[
              { Icon: ChartNoAxesCombined, title: "Comprenez vos ETF", description: "Frais annuels en euros, entreprises en commun et simulation d’un nouvel ETF." },
              { Icon: Target, title: "Préparez vos versements", description: "Un budget, votre répartition cible et les achats estimés pour vous en rapprocher." },
              { Icon: Layers3, title: "Réunissez vos portefeuilles", description: "Autant de portefeuilles que nécessaire et une vue consolidée de vos placements." },
            ].map(({ Icon, title, description }) => (
              <div className={styles.feature} key={title}>
                <span className={styles.featureIcon}><Icon size={21} aria-hidden="true" /></span>
                <div><h2>{title}</h2><p>{description}</p></div>
              </div>
            ))}
            <p className={styles.also}>Également inclus : résumés IA de l’actualité et connexions API / MCP.</p>
            <p className={styles.limits}>L’analyse peut être partielle selon les ETF et les données disponibles. Les sources, les dates et la couverture restent visibles.</p>
          </section>

          <aside className={styles.offer} aria-label="Offre Premium">
            <div className={styles.offerHeading}><h2>Tout Premium.</h2><span className={styles.badge}>Sans engagement</span></div>
            <p className={styles.price}><strong>4,99 €</strong><span>/ mois</span></p>
            <p className={styles.billing}>Abonnement mensuel, résiliable à tout moment.</p>
            <p className={styles.included}><Check size={16} aria-hidden="true" /> Toutes les fonctions Premium incluses</p>

            {error && <p role="alert" className={styles.error}>{error}</p>}
            {status === "loading" ? (
              <p className={styles.loading} role="status">Vérification de votre compte…</p>
            ) : status === "paid" ? (
              <div className={styles.already}>
                <p>Vous êtes déjà Premium !</p>
                <Link href="/account" className={styles.primary}>Gérer mon abonnement</Link>
              </div>
            ) : status === "unavailable" ? (
              <button type="button" className={styles.primary} onClick={retry}>Réessayer</button>
            ) : status === "anonymous" ? (
              <>
                <Link href="/register?redirect=%2Fpricing" className={styles.primary}>Créer mon compte pour continuer<ArrowRight size={17} aria-hidden="true" /></Link>
                <p className={styles.nextStep}>Compte gratuit d’abord. Vous confirmerez ensuite votre abonnement.</p>
                <Link href="/login?redirect=%2Fpricing" className={styles.secondary}>J’ai déjà un compte</Link>
              </>
            ) : (
              <>
                <button type="button" onClick={handleSubscribe} disabled={subscribing} className={styles.primary}>
                  {subscribing ? "Ouverture du paiement…" : "Passer en Premium — 4,99 €/mois"}
                  {!subscribing && <ArrowRight size={17} aria-hidden="true" />}
                </button>
                <p className={styles.nextStep}><ShieldCheck size={14} aria-hidden="true" /> Vous confirmerez sur le paiement sécurisé Stripe.</p>
              </>
            )}
            <Link href={freeHref} className={styles.freeLink}>{status === "paid" ? "Retrouver mes portefeuilles" : "Continuer gratuitement"}</Link>
          </aside>
        </div>

        <section className={styles.demos} aria-label="Découvrir les fonctions">
          <span>Envie de voir comment ça marche ?</span>
          <Link href="/dashboard?view=etf">Découvrir les outils ETF<ArrowRight size={14} aria-hidden="true" /></Link>
          <Link href="/dashboard?view=contribution">{status === "paid" ? "Préparer un versement" : "Découvrir le prochain versement"}<ArrowRight size={14} aria-hidden="true" /></Link>
        </section>
        <footer className={styles.footer}><strong>Le suivi d’un portefeuille reste gratuit.</strong> Treemap, historique, dividendes, répartition, import et partage sont déjà inclus.</footer>
      </div>
    </main>
  );
}
