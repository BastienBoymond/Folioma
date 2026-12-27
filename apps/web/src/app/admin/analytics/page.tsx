"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BarChart3,
  RefreshCw,
  Users,
  UserPlus,
  Crown,
  Globe,
  ArrowRight,
} from "lucide-react";
import type { Chart } from "chart.js";
import { parisDay } from "@folioma/core";
import type {
  AnalyticsCount,
  AnalyticsOverview,
  AnalyticsPeriod,
} from "@folioma/shared-types";
import { api } from "@/lib/api";
import { AuthGuard } from "@/components/AuthGuard";
import { AdminNav } from "@/components/AdminNav";
import { AiAcquisitionTable } from "@/components/AiAcquisitionTable";

const number = (value: number) => new Intl.NumberFormat("fr-FR").format(value);
const rate = (n: number, total: number) =>
  total
    ? new Intl.NumberFormat("fr-FR", {
        style: "percent",
        maximumFractionDigits: 1,
      }).format(n / total)
    : "—";
const views: Record<string, string> = {
  home: "Aperçu",
  portfolio: "Portefeuille",
  treemap: "Treemap",
  wealth: "Patrimoine",
  history: "Historique",
  dividends: "Dividendes",
  allocation: "Répartition",
  earn: "Rendement crypto",
  simulation: "Simulation",
  import: "Import",
};
const ctaLabels: Record<string, string> = {
  nav: "Barre de navigation",
  hero: "Hero",
  demo: "Après la démo",
  pricing_free: "Tarifs · Gratuit",
  pricing_premium: "Tarifs · Premium",
  final: "Appel final",
  sticky: "Barre mobile",
  drawer: "Menu mobile",
  footer: "Pied de page",
  page_cta: "Pages secondaires",
  login: "Se connecter",
  inconnu: "Sans libellé",
};
function label(value: string): string {
  return value
    .split(" → ")
    .map((part) => {
      const [surface, page, view] = part.split(":");
      return `${surface === "site" ? "Site" : "App"} · ${view ? (views[view] ?? view) : page}`;
    })
    .join(" → ");
}
function AudienceChart({ data, pageViewsStartedAt }: {
  data: AnalyticsOverview["daily"];
  pageViewsStartedAt: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const firstCountedDay = parisDay(new Date(pageViewsStartedAt));
  useEffect(() => {
    let chart: Chart | undefined;
    let cancelled = false;
    void import("chart.js/auto").then(({ default: ChartJS }) => {
      if (cancelled || !canvas.current) return;
      chart = new ChartJS(canvas.current, {
        type: "line",
        data: {
          labels: data.map((row) =>
            row.day.slice(5).split("-").reverse().join("/"),
          ),
          datasets: [
            {
              label: "Pages vues sans cookies",
              data: data.map((row) => row.day >= firstCountedDay ? row.pageViews : null),
              borderColor: "#2ecc71",
              tension: 0.25,
            },
            {
              label: "Visiteurs suivis",
              data: data.map((row) => row.visitors),
              borderColor: "#e94560",
              backgroundColor: "#e9456018",
              fill: true,
              tension: 0.25,
            },
            {
              label: "Inscriptions",
              data: data.map((row) => row.signups),
              borderColor: "#fff",
              tension: 0.25,
            },
            {
              label: "Comptes actifs suivis",
              data: data.map((row) => row.activeUsers),
              borderColor: "#8892b0",
              borderDash: [5, 4],
              tension: 0.25,
            },
          ],
        },
        options: {
          responsive: true,
          animation: false,
          maintainAspectRatio: false,
          interaction: { intersect: false, mode: "index" },
          plugins: {
            legend: {
              labels: { color: "#fff", usePointStyle: true, padding: 20 },
            },
          },
          scales: {
            y: {
              beginAtZero: true,
              ticks: { precision: 0, color: "#fff" },
              grid: { color: "#0f3460" },
            },
            x: {
              ticks: { maxTicksLimit: 10, color: "#fff" },
              grid: { display: false },
            },
          },
        },
      });
    });
    return () => {
      cancelled = true;
      chart?.destroy();
    };
  }, [data, firstCountedDay]);
  return (
    <>
      <div className="relative h-72 min-w-0">
        <canvas
          ref={canvas}
          className="max-w-full"
          role="img"
          aria-label="Évolution quotidienne des pages vues, visiteurs suivis, inscriptions et comptes actifs suivis"
        />
      </div>
      <details className="mt-3 text-xs text-text-muted">
        <summary className="cursor-pointer">
          Voir les valeurs quotidiennes
        </summary>
        <div className="overflow-auto max-h-56 mt-3">
          <table className="w-full text-left">
            <thead>
              <tr>
                <th>Date</th>
                <th>Pages vues sans cookies</th>
                <th>Visiteurs suivis</th>
                <th>Inscriptions</th>
                <th>Comptes actifs suivis</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={row.day}>
                  <td className="py-1">{row.day}</td>
                  <td>{row.day >= firstCountedDay ? number(row.pageViews) : "—"}</td>
                  <td>{number(row.visitors)}</td>
                  <td>{number(row.signups)}</td>
                  <td>{number(row.activeUsers)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
function Ranking({ title, rows }: { title: string; rows: AnalyticsCount[] }) {
  return (
    <section className="bg-surface border border-border rounded-2xl p-6 min-w-0">
      <h2 className="text-lg font-semibold mb-5">{title}</h2>
      {!rows.length ? (
        <p className="text-sm text-text-muted">
          Aucune navigation suivie sur cette période.
        </p>
      ) : (
        <ol className="space-y-4">
          {rows.map((row, i) => (
            <li key={row.label}>
              <div className="flex justify-between gap-4 text-sm">
                <span className="break-words min-w-0">
                  {i + 1}. {label(row.label)}
                </span>
                <strong>{number(row.count)}</strong>
              </div>
              <div className="h-1 bg-border mt-2 rounded-full">
                <div
                  className="h-1 bg-accent rounded-full"
                  style={{
                    width: `${(row.count / (rows[0]?.count || 1)) * 100}%`,
                  }}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
function Funnel({
  title,
  steps,
}: {
  title: string;
  steps: Array<{ label: string; value: number }>;
}) {
  return (
    <section className="bg-surface border border-border rounded-2xl p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-xs text-text-muted mt-1 mb-5">
        Cohorte suivie · conversion sous 7 jours
      </p>
      <div className="space-y-4">
        {steps.map((step, i) => (
          <div key={step.label}>
            <div className="flex items-center justify-between gap-4 mb-2">
              <span className="text-sm flex items-center gap-2">
                {i > 0 && <ArrowRight size={14} />}
                {step.label}
              </span>
              <span>
                <strong>{number(step.value)}</strong>
                <span className="text-xs text-text-muted ml-3">
                  {rate(step.value, steps[0].value)}
                </span>
              </span>
            </div>
            <div className="h-2 rounded-full bg-border">
              <div
                className="h-2 rounded-full bg-accent"
                style={{
                  width: `${steps[0].value ? (step.value / steps[0].value) * 100 : 0}%`,
                }}
              />
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-text-muted mt-5">
        Les cohortes récentes peuvent encore convertir pendant 7 jours.
      </p>
    </section>
  );
}
function AnalyticsDashboard() {
  const [period, setPeriod] = useState<AnalyticsPeriod>(30);
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState<AnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    void api
      .getAnalyticsOverview(period)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setData(null);
          setError(
            e instanceof Error ? e.message : "Statistiques indisponibles.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [period, refresh]);
  return (
    <main className="standalone-page min-h-dvh bg-bg px-4 sm:px-8 py-8 pb-20">
      <div className="max-w-7xl mx-auto space-y-7">
        <header>
          <Link
            href="/account"
            className="inline-flex items-center gap-2 text-sm text-text-muted mb-6"
          >
            <ArrowLeft size={16} />
            Mon compte
          </Link>
          <div className="flex flex-wrap justify-between gap-5 items-end">
            <div>
              <span className="text-xs text-accent uppercase tracking-wider font-semibold">
                Espace administrateur
              </span>
              <h1 className="text-3xl font-bold mt-2">
                Audience et conversions
              </h1>
              <p className="text-text-muted text-sm mt-2">
                De la première visite au premier abonnement.
              </p>
            </div>
            <div className="flex gap-3 items-center">
              <label className="text-sm">
                Période{" "}
                <select
                  aria-label="Période"
                  className="ml-2 bg-surface border border-border rounded-lg p-2"
                  value={period}
                  onChange={(e) =>
                    setPeriod(Number(e.target.value) as AnalyticsPeriod)
                  }
                >
                  {[
                    [1, "Aujourd’hui"],
                    [7, "7 jours"],
                    [30, "30 jours"],
                    [90, "90 jours"],
                  ].map(([value, text]) => (
                    <option key={value} value={value}>
                      {text}
                    </option>
                  ))}
                </select>
              </label>
              <button
                aria-label="Actualiser"
                onClick={() => setRefresh((v) => v + 1)}
                disabled={loading}
                className="border border-border bg-surface rounded-lg p-2.5"
              >
                <RefreshCw
                  size={18}
                  className={loading ? "animate-spin" : ""}
                />
              </button>
            </div>
          </div>
        </header>
        <AdminNav active="analytics" />
        {error && (
          <div
            role="alert"
            className="p-6 rounded-xl border border-accent/40 bg-surface"
          >
            {error}
          </div>
        )}
        {loading && !data && (
          <p role="status" className="text-text-muted py-12">
            Chargement des statistiques…
          </p>
        )}
        {data && (
          <div
            className={`space-y-7 ${loading ? "opacity-50" : ""}`}
            aria-busy={loading}
          >
            <section>
              <h2 className="text-sm text-text-muted mb-3">
                Comptes et abonnements · données du serveur
              </h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    title: "Inscriptions",
                    value: number(data.totals.signups),
                    icon: UserPlus,
                    note: "Comptes réellement créés",
                  },
                  {
                    title: "Premium actifs",
                    value: number(data.totals.premiumActive),
                    icon: Crown,
                    note: "Situation actuelle",
                  },
                  {
                    title: "Nouveaux abonnements payants",
                    value: number(data.totals.newSubscriptions),
                    icon: BarChart3,
                    note: "Premier paiement confirmé",
                  },
                  {
                    title: "Recettes brutes",
                    value: data.revenue.length
                      ? data.revenue
                          .map((r) =>
                            new Intl.NumberFormat("fr-FR", {
                              style: "currency",
                              currency: r.currency,
                            }).format(r.amount),
                          )
                          .join(" · ")
                      : "—",
                    icon: Crown,
                    note: "Renouvellements compris · sans déduire les remboursements",
                  },
                ].map((card) => (
                  <div
                    key={card.title}
                    className="p-5 rounded-2xl border border-border bg-surface"
                  >
                    <div className="flex justify-between gap-2 text-sm text-text-muted">
                      <span>{card.title}</span>
                      <card.icon size={18} className="shrink-0 text-accent" />
                    </div>
                    <strong className="block text-3xl mt-3 break-words">
                      {card.value}
                    </strong>
                    <p className="text-xs text-text-muted mt-2">{card.note}</p>
                  </div>
                ))}
              </div>
            </section>
            <section className="rounded-2xl border border-border bg-surface p-6">
              <div className="flex flex-wrap justify-between gap-6 mb-5">
                <div>
                  <h2 className="text-lg font-semibold">
                    Audience et inscriptions
                  </h2>
                  <p className="text-xs text-text-muted mt-1">
                    Journées en heure de Paris · les pages vues sont comptées sans
                    cookies, même après un refus. Les visiteurs et comptes actifs
                    suivis concernent uniquement les personnes ayant accepté
                    l’analyse détaillée.
                  </p>
                </div>
                <div className="flex flex-wrap gap-8">
                  <div>
                    <span className="text-xs text-text-muted flex items-center gap-1">
                      <BarChart3 size={14} />
                      Pages vues sans cookies
                    </span>
                    <strong className="text-2xl">
                      {number(data.totals.pageViews)}
                    </strong>
                    <p className="text-xs text-text-muted mt-1">
                      Un rechargement compte à nouveau
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-text-muted flex items-center gap-1">
                      <Globe size={14} />
                      Visiteurs suivis
                    </span>
                    <strong className="text-2xl">
                      {number(data.totals.visitors)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-xs text-text-muted flex items-center gap-1">
                      <Users size={14} />
                      Comptes actifs suivis
                    </span>
                    <strong className="text-2xl">
                      {number(data.totals.activeUsers)}
                    </strong>
                  </div>
                </div>
              </div>
              <AudienceChart data={data.daily} pageViewsStartedAt={data.pageViewsStartedAt} />
              <p className="text-xs text-text-muted mt-4">
                Comptage anonyme des pages depuis le{" "}
                {new Date(data.pageViewsStartedAt).toLocaleDateString("fr-FR", {
                  timeZone: "Europe/Paris",
                })}
                . Ce total ne représente pas un nombre de personnes uniques.
              </p>
            </section>
            <div className="grid lg:grid-cols-2 gap-5">
              <Funnel
                title="De la visite au premier actif"
                steps={[
                  {
                    label: "Visiteurs suivis",
                    value: data.activationFunnel.visitors,
                  },
                  {
                    label: "Inscription",
                    value: data.activationFunnel.signups,
                  },
                  {
                    label: "Premier actif ajouté",
                    value: data.activationFunnel.activated,
                  },
                ]}
              />
              <Funnel
                title="De l’inscription au Premium"
                steps={[
                  {
                    label: "Inscriptions suivies",
                    value: data.premiumFunnel.signups,
                  },
                  {
                    label: "Premier abonnement payé",
                    value: data.premiumFunnel.paid,
                  },
                ]}
              />
            </div>
            <AiAcquisitionTable rows={data.aiAcquisition ?? []} />
            <section className="bg-surface border border-border rounded-2xl p-6">
              <h2 className="text-lg font-semibold mb-5">Clics par bouton</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left min-w-[480px]">
                  <thead className="text-xs text-text-muted border-b border-border">
                    <tr>
                      <th className="pb-3 pr-5 font-medium">Bouton</th>
                      {[
                        "Clics",
                        "Arrivées sur l’inscription",
                        "Inscriptions (dernier clic)",
                      ].map((h) => (
                        <th className="pb-3 pl-5 font-medium text-right" key={h}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.ctaClicks.map((row) => (
                      <tr key={row.label} className="border-b border-border/50">
                        <td className="py-4 pr-4">
                          {ctaLabels[row.label] ?? row.label}
                        </td>
                        <td className="pl-5 text-right">{number(row.clicks)}</td>
                        <td className="pl-5 text-right">{number(row.arrivals)}</td>
                        <td className="pl-5 text-right">{number(row.signups)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!data.ctaClicks.length && (
                <p className="text-sm text-text-muted mt-5">
                  Aucun clic vers l’application sur cette période.
                </p>
              )}
              <p className="text-xs text-text-muted mt-5">
                Arrivée : page d’inscription vue dans la même visite sous 30
                minutes. Inscription : dernier bouton cliqué dans les 7 jours
                précédant la création du compte.
              </p>
            </section>
            <section className="bg-surface border border-border rounded-2xl p-6">
              <h2 className="text-lg font-semibold">Sources et campagnes</h2>
              <p className="text-xs text-text-muted mt-1 mb-5">
                Dernier clic non direct sous 7 jours, figé à l’inscription.
                Campagnes identifiées par les paramètres des liens. Les colonnes
                comptent les événements de la période, pas un taux de
                conversion.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left min-w-[680px]">
                  <thead className="text-xs text-text-muted border-b border-border">
                    <tr>
                      {[
                        "Source",
                        "Campagne",
                        "Ensemble",
                        "Publicité",
                        "Visiteurs",
                        "Inscriptions",
                        "Abonnements",
                      ].map((h) => (
                        <th className="pb-3 pr-5 font-medium" key={h}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.campaigns.map((row, i) => (
                      <tr key={i} className="border-b border-border/50">
                        <td className="py-4 pr-4 text-accent">{row.source}</td>
                        <td className="pr-4 max-w-48 break-words">
                          {row.campaign}
                        </td>
                        <td className="pr-4">{row.adset}</td>
                        <td className="pr-4">{row.ad}</td>
                        <td>{number(row.visitors)}</td>
                        <td>{number(row.signups)}</td>
                        <td>{number(row.subscriptions)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!data.campaigns.length && (
                <p className="text-sm text-text-muted mt-5">
                  Aucune campagne attribuée sur cette période.
                </p>
              )}
            </section>
            <div className="grid lg:grid-cols-2 gap-5">
              <Ranking title="Pages et onglets consultés" rows={data.pages} />
              <Ranking
                title="Principales transitions"
                rows={data.transitions}
              />
            </div>
            <div
              className={`grid ${data.meta.enabled ? "lg:grid-cols-2" : ""} gap-5`}
            >
              <section className="bg-surface border border-border rounded-2xl p-6">
                <h2 className="text-lg font-semibold mb-4">
                  Retour des nouveaux utilisateurs
                </h2>
                <div className="grid grid-cols-2 gap-6">
                  {data.retention.map((row) => (
                    <div key={row.day}>
                      <p className="text-sm text-text-muted">À J{row.day}</p>
                      <strong className="text-3xl block mt-2">
                        {rate(row.returned, row.eligible)}
                      </strong>
                      <p className="text-xs text-text-muted mt-2">
                        {number(row.returned)} sur {number(row.eligible)}{" "}
                        comptes suivis éligibles
                      </p>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-text-muted mt-5">
                  Seules les journées complètes après l’inscription sont prises
                  en compte.
                </p>
              </section>
              {data.meta.enabled && (
                <section className="bg-surface border border-border rounded-2xl p-6">
                  <h2 className="text-lg font-semibold mb-3">
                    Réception des conversions Meta
                  </h2>
                  <p className="text-sm text-accent mb-4">
                    {data.meta.configured
                      ? data.meta.testMode
                        ? "Mode Test Events"
                        : "Envoi activé"
                      : "Jeton serveur à configurer"}
                  </p>
                  <div className="flex gap-6 text-sm">
                    <span>
                      <strong>{number(data.meta.accepted)}</strong> reçues
                    </span>
                    <span>
                      <strong>{number(data.meta.pending)}</strong> en attente
                    </span>
                    <span>
                      <strong>{number(data.meta.failed)}</strong> en échec /
                      expirées
                    </span>
                  </div>
                  <p className="text-xs text-text-muted mt-4">
                    {data.meta.lastAcceptedAt
                      ? `Dernière réception : ${new Date(data.meta.lastAcceptedAt).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}. `
                      : ""}
                    La réception par Meta ne confirme pas l’attribution à une
                    publicité.
                  </p>
                </section>
              )}
            </div>
            <p className="text-xs text-text-muted">
              Navigation, attribution et paiements suivis depuis le{" "}
              {new Date(data.trackingStartedAt).toLocaleDateString("fr-FR", {
                timeZone: "Europe/Paris",
              })}
              . L’historique des inscriptions provient des comptes existants.
              Les utilisateurs non suivis restent inclus dans les totaux métier.
              Les visites sont des estimations par navigateur ; les bloqueurs
              peuvent limiter la collecte.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
export default function AnalyticsPage() {
  return (
    <AuthGuard>
      <AnalyticsDashboard />
    </AuthGuard>
  );
}
