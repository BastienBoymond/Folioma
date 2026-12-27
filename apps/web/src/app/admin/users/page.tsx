"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  Users,
  Wallet,
  Layers,
  Crown,
  ShieldCheck,
  Landmark,
} from "lucide-react";
import type {
  AdminUserDetail,
  AdminUserSummary,
  AdminUsersQuery,
  EnrichedStock,
  RateState,
} from "@folioma/shared-types";
import {
  MANUAL_ASSET_KINDS,
  createCurrencyState,
  enrichStock,
  formatCurrency,
} from "@folioma/core";
import { api } from "@/lib/api";
import { AuthGuard } from "@/components/AuthGuard";
import { AdminNav } from "@/components/AdminNav";
import { PortfolioBoard } from "./PortfolioBoard";
import styles from "./users.module.css";

const number = (value: number) =>
  value.toLocaleString("fr-FR", { maximumFractionDigits: 12 });
const date = (value: string) =>
  new Date(value).toLocaleDateString("fr-FR", {
    timeZone: "Europe/Paris",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const buttonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm transition hover:border-accent/60 disabled:opacity-40";
const fieldClass =
  "min-h-11 w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm";

function useAdminRead<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void load(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setData(result);
        setUpdatedAt(new Date().toISOString());
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setData(null);
        setUpdatedAt("");
        setError(
          reason instanceof Error
            ? reason.message
            : "Chargement indisponible. Réessayez.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    const sessionChanged = (event: StorageEvent) => {
      if (event.key !== null && event.key !== "folioma_auth") return;
      controller.abort();
      setData(null);
      setUpdatedAt("");
      setVersion((value) => value + 1);
    };
    window.addEventListener("storage", sessionChanged);
    return () => {
      controller.abort();
      window.removeEventListener("storage", sessionChanged);
    };
  }, [load, version]);
  return {
    data,
    loading,
    error,
    updatedAt,
    refresh: () => setVersion((value) => value + 1),
  };
}

function Tier({ tier }: { tier: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${tier === "paid" ? "bg-accent/10 text-accent" : "bg-border/30 text-text-muted"}`}
    >
      {tier === "paid" && <Crown size={12} aria-hidden="true" />}
      {tier === "paid" ? "Premium" : "Gratuit"}
    </span>
  );
}

function Refresh({
  loading,
  onClick,
  updatedAt,
}: {
  loading: boolean;
  onClick: () => void;
  updatedAt: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {updatedAt && (
        <span className="text-xs text-text-muted">
          Actualisé à{" "}
          {new Date(updatedAt).toLocaleTimeString("fr-FR", {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      )}
      <button className={buttonClass} onClick={onClick} disabled={loading}>
        <RefreshCw
          size={16}
          className={loading ? "animate-spin" : ""}
          aria-hidden="true"
        />
        Actualiser
      </button>
    </div>
  );
}

function ErrorMessage({ error }: { error: string }) {
  return error ? (
    <div
      role="alert"
      className="rounded-xl border border-accent/40 bg-surface p-5 text-sm"
    >
      {error}
    </div>
  ) : null;
}

function UserList({ params }: { params: URLSearchParams }) {
  const router = useRouter();
  const q = params.get("q") ?? "";
  const tier: AdminUsersQuery["tier"] =
    params.get("tier") === "paid"
      ? "paid"
      : params.get("tier") === "free"
        ? "free"
        : "all";
  const assets: AdminUsersQuery["assets"] =
    params.get("assets") === "with"
      ? "with"
      : params.get("assets") === "without"
        ? "without"
        : "all";
  const rawPage = Number(params.get("page") ?? 1);
  const page =
    Number.isInteger(rawPage) && rawPage > 0 && rawPage <= 1000000
      ? rawPage
      : 1;
  const [search, setSearch] = useState(q);
  const load = useCallback(
    (signal: AbortSignal) =>
      api.getAdminUsers({ q, tier, assets, page }, signal),
    [q, tier, assets, page],
  );
  const { data, loading, error, updatedAt, refresh } = useAdminRead(load);
  useEffect(() => {
    if (!data || loading) return;
    const lastPage = Math.max(1, Math.ceil(data.total / data.pageSize));
    if (page <= lastPage) return;
    const next = new URLSearchParams(params);
    next.set("page", String(lastPage));
    router.replace(`/admin/users?${next}`, { scroll: false });
  }, [data, loading, page, params, router]);
  function change(values: Record<string, string>) {
    const next = new URLSearchParams(params);
    next.delete("page");
    for (const [key, value] of Object.entries(values)) {
      if (!value || value === "all") next.delete(key);
      else next.set(key, value);
    }
    router.push(`/admin/users?${next}`, { scroll: false });
  }
  function detailLink(id: number) {
    const next = new URLSearchParams(params);
    next.set("userId", String(id));
    return `/admin/users?${next}`;
  }
  return (
    <>
      <section
        className={styles.hero}
        aria-label="Vue d’ensemble des utilisateurs"
      >
        <div>
          <p className={styles.eyebrow}>Les comptes Folioma</p>
          <h1>Utilisateurs & patrimoine</h1>
          <p className={styles.description}>
            Chaque utilisateur, ses portefeuilles, ses placements. Ouvrez un
            compte pour explorer son patrimoine en un coup d’œil.
          </p>
        </div>
        {data && (
          <div className={styles.heroCount}>
            <Users size={32} strokeWidth={1.5} aria-hidden="true" />
            <div>
              <strong>{number(data.total)}</strong>
              <span>
                {q || tier !== "all" || assets !== "all"
                  ? "comptes correspondant aux filtres"
                  : "comptes inscrits"}
              </span>
            </div>
          </div>
        )}
      </section>
      <div className={styles.sectionHeading}>
        <div>
          <h2>Explorer les utilisateurs</h2>
          <p>Sélectionnez une carte pour ouvrir le tableau de bord.</p>
        </div>
        <Refresh loading={loading} onClick={refresh} updatedAt={updatedAt} />
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          change({ q: search.trim() });
        }}
        className="grid grid-cols-2 gap-4 rounded-2xl border border-border bg-surface p-4 sm:p-5 md:grid-cols-[minmax(0,1fr)_170px_190px]"
        role="search"
        aria-label="Rechercher un utilisateur"
      >
        <div className="col-span-2 min-w-0 text-sm md:col-span-1">
          <label htmlFor="admin-user-search">Email ou identifiant</label>
          <div className="mt-2 flex gap-2">
            <input
              id="admin-user-search"
              type="search"
              maxLength={255}
              placeholder="Rechercher un utilisateur…"
              className={fieldClass}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <button
              type="submit"
              className={buttonClass}
              aria-label="Rechercher"
            >
              <Search size={18} />
            </button>
          </div>
        </div>
        <div className="text-sm">
          <label htmlFor="admin-user-tier">Formule</label>
          <select
            id="admin-user-tier"
            className={`${fieldClass} mt-2`}
            value={tier}
            onChange={(event) =>
              change({ tier: event.target.value, q: search.trim() })
            }
          >
            <option value="all">Toutes</option>
            <option value="free">Gratuit</option>
            <option value="paid">Premium</option>
          </select>
        </div>
        <div className="text-sm">
          <label htmlFor="admin-user-assets">Patrimoine</label>
          <select
            id="admin-user-assets"
            className={`${fieldClass} mt-2`}
            value={assets}
            onChange={(event) =>
              change({ assets: event.target.value, q: search.trim() })
            }
          >
            <option value="all">Tous</option>
            <option value="with">Avec des actifs</option>
            <option value="without">Sans actifs</option>
          </select>
        </div>
      </form>
      <ErrorMessage error={error} />
      {loading && !data && (
        <p role="status" className="py-12 text-center text-text-muted">
          Chargement des utilisateurs…
        </p>
      )}
      {data && (
        <section
          aria-label="Utilisateurs"
          aria-busy={loading}
          className="space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-text-muted">
            <strong className="font-medium text-text">
              {number(data.total)}{" "}
              {data.total === 1 ? "utilisateur" : "utilisateurs"}
            </strong>
            <span>Inscriptions récentes en premier</span>
            {(q || tier !== "all" || assets !== "all") && (
              <button
                type="button"
                onClick={() => change({ q: "", tier: "all", assets: "all" })}
                className="min-h-11 text-accent"
              >
                Réinitialiser les filtres
              </button>
            )}
          </div>
          {!data.items.length ? (
            <div className={styles.empty}>
              <Search size={32} strokeWidth={1.5} aria-hidden="true" />
              <h2>Aucun utilisateur trouvé</h2>
              <p>
                Modifiez votre recherche ou vos filtres pour retrouver un
                compte.
              </p>
            </div>
          ) : (
            <div className={styles.userGrid}>
              {data.items.map((user) => (
                <Link
                  key={user.id}
                  href={detailLink(user.id)}
                  aria-labelledby={`admin-user-${user.id}`}
                  className={styles.userCard}
                >
                  <div className={styles.cardTop}>
                    <span
                      className={styles.avatar}
                      data-premium={user.tier === "paid"}
                      aria-hidden="true"
                    >
                      {user.email.slice(0, 2)}
                    </span>
                    <Tier tier={user.tier} />
                  </div>
                  <h3 id={`admin-user-${user.id}`}>{user.email}</h3>
                  <p className={styles.userMeta}>
                    Compte #{user.id} · Inscrit le {date(user.createdAt)}
                  </p>
                  <p
                    className={styles.cardStatus}
                    data-populated={
                      user.holdingCount + user.manualAssetCount > 0
                    }
                  >
                    <i aria-hidden="true" />
                    {user.holdingCount + user.manualAssetCount > 0
                      ? "Patrimoine renseigné"
                      : "Aucun actif enregistré"}
                  </p>
                  <dl className={styles.cardCounts}>
                    <div>
                      <dt>Portefeuilles</dt>
                      <dd>{number(user.portfolioCount)}</dd>
                    </div>
                    <div>
                      <dt>Lignes détenues</dt>
                      <dd>{number(user.holdingCount)}</dd>
                    </div>
                    <div>
                      <dt>Actifs manuels</dt>
                      <dd>{number(user.manualAssetCount)}</dd>
                    </div>
                  </dl>
                  <span className={styles.cardAction}>
                    Voir le tableau de bord
                    <ArrowRight size={16} aria-hidden="true" />
                  </span>
                </Link>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5 text-sm">
            <span className="text-text-muted">
              Page {data.page} sur{" "}
              {Math.max(1, Math.ceil(data.total / data.pageSize))}
            </span>
            <div className="flex gap-2">
              <button
                className={buttonClass}
                disabled={loading || page <= 1}
                onClick={() => change({ page: String(page - 1) })}
              >
                <ChevronLeft size={16} />
                Précédent
              </button>
              <button
                className={buttonClass}
                disabled={loading || page * data.pageSize >= data.total}
                onClick={() => change({ page: String(page + 1) })}
              >
                Suivant
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </section>
      )}
    </>
  );
}

function UserCounts({ user }: { user: AdminUserSummary }) {
  return (
    <dl className="grid grid-cols-3 gap-3">
      {[
        { label: "Portefeuilles", value: user.portfolioCount, icon: Wallet },
        { label: "Lignes détenues", value: user.holdingCount, icon: Layers },
        {
          label: "Actifs manuels",
          value: user.manualAssetCount,
          icon: Landmark,
        },
      ].map(({ label, value, icon: Icon }) => (
        <div
          key={label}
          className="rounded-2xl border border-border bg-surface p-4 sm:p-6"
        >
          <dt className="flex items-center justify-between gap-2 text-xs text-text-muted sm:text-sm">
            {label}
            <Icon size={16} className="hidden shrink-0 sm:block" />
          </dt>
          <dd className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">
            {number(value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function UserAssets({ data }: { data: AdminUserDetail }) {
  const [market, setMarket] = useState<{
    enriched: EnrichedStock[];
    rates: RateState;
    loading: boolean;
  }>({
    enriched: [],
    rates: { rates: { EUR: 1 }, status: "loading" },
    loading: true,
  });
  useEffect(() => {
    let active = true;
    const holdings = data.portfolios.flatMap((portfolio) => portfolio.stocks);
    void Promise.all([
      holdings.length
        ? api.fetchQuotes(holdings).catch(() => [])
        : Promise.resolve([]),
      api.ratesStore
        .refresh()
        .catch((): RateState => ({ rates: { EUR: 1 }, status: "unavailable" })),
    ]).then(([quotes, rates]) => {
      if (!active) return;
      setMarket({
        rates,
        loading: false,
        enriched: holdings.flatMap((holding, i) =>
          quotes[i]
            ? [enrichStock(holding, quotes[i]!, undefined, rates.rates)]
            : [],
        ),
      });
    });
    return () => {
      active = false;
    };
  }, [data]);
  const currency = createCurrencyState(market.rates, "EUR");
  return (
    <>
      {market.loading && (
        <p role="status" className="text-sm text-text-muted">
          Actualisation des cours et des taux…
        </p>
      )}
      <div className="space-y-5">
        <h2 className="text-lg font-semibold">Portefeuilles</h2>
        {!data.portfolios.length && (
          <p className="rounded-xl border border-border bg-surface p-6 text-sm text-text-muted">
            Aucun portefeuille enregistré.
          </p>
        )}
        {data.portfolios.length > 1 && (
          <nav
            aria-label="Accéder à un portefeuille"
            className={styles.portfolioLinks}
          >
            {data.portfolios.map((portfolio) => (
              <a key={portfolio.id} href={`#portfolio-${portfolio.id}`}>
                <Wallet size={14} aria-hidden="true" />
                {portfolio.name}
              </a>
            ))}
          </nav>
        )}
        {data.portfolios.map((portfolio) => (
          <PortfolioBoard
            key={portfolio.id}
            portfolio={portfolio}
            enriched={market.enriched}
            currency={currency}
            loading={market.loading}
          />
        ))}
      </div>
      <section className="space-y-4" aria-labelledby="manual-assets-heading">
        <div>
          <h2 id="manual-assets-heading" className="text-lg font-semibold">
            Actifs manuels
          </h2>
          <p className="mt-1 text-sm text-text-muted">
            Montants déclarés par l’utilisateur, indépendants de ses
            portefeuilles.
          </p>
        </div>
        {!data.manualAssets.length ? (
          <p className="rounded-xl border border-border bg-surface p-6 text-sm text-text-muted">
            Aucun actif manuel enregistré.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.manualAssets.map((asset) => (
              <article key={asset.id} className={styles.manualCard}>
                <Landmark size={22} strokeWidth={1.5} aria-hidden="true" />
                <p className="text-xs text-text-muted">
                  {MANUAL_ASSET_KINDS[asset.kind]}
                </p>
                <h3 className="mt-2 break-words font-semibold">{asset.name}</h3>
                <strong className="tabular-nums">
                  {formatCurrency(asset.value, asset.currency)}{" "}
                  <span className="text-xs font-normal text-text-muted">
                    {asset.currency}
                  </span>
                </strong>
                <p className="mt-3 text-xs text-text-muted">
                  Mis à jour le {date(asset.updatedAt)}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function UserDetail({ id, back }: { id: number; back: string }) {
  const load = useCallback(
    (signal: AbortSignal) => api.getAdminUser(id, signal),
    [id],
  );
  const { data, loading, error, updatedAt, refresh } = useAdminRead(load);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          href={back}
          className="inline-flex min-h-11 items-center gap-2 text-sm text-text-muted hover:text-text"
        >
          <ArrowLeft size={16} />
          Tous les utilisateurs
        </Link>
        <Refresh loading={loading} onClick={refresh} updatedAt={updatedAt} />
      </div>
      <ErrorMessage error={error} />
      {loading && !data && (
        <p role="status" className="py-12 text-center text-text-muted">
          Chargement du patrimoine…
        </p>
      )}
      {data && (
        <div className="space-y-7" aria-busy={loading}>
          <header className={styles.hero}>
            <div className={styles.profile}>
              <span
                className={styles.avatar}
                data-premium={data.user.tier === "paid"}
                aria-hidden="true"
              >
                {data.user.email.slice(0, 2)}
              </span>
              <div className="min-w-0">
                <p className={styles.eyebrow}>Tableau de bord utilisateur</p>
                <h1>{data.user.email}</h1>
                <div className={styles.profileMeta}>
                  <Tier tier={data.user.tier} />
                  <span>
                    Compte #{data.user.id} · Inscrit le{" "}
                    {date(data.user.createdAt)}
                  </span>
                </div>
              </div>
            </div>
            <span className={styles.readonly}>
              <ShieldCheck size={15} aria-hidden="true" />
              Consultation uniquement
            </span>
          </header>
          <UserCounts user={data.user} />
          <UserAssets key={updatedAt} data={data} />
        </div>
      )}
    </>
  );
}

function UsersContent() {
  const searchParams = useSearchParams();
  const params = new URLSearchParams(searchParams.toString());
  const selected = params.get("userId");
  const id =
    selected && /^[1-9]\d*$/.test(selected) && Number(selected) <= 2147483647
      ? Number(selected)
      : null;
  params.delete("userId");
  const back = `/admin/users${params.size ? `?${params}` : ""}`;
  return (
    <main className="standalone-page min-h-dvh bg-bg px-4 py-8 pb-20 sm:px-8">
      <div className="mx-auto max-w-7xl space-y-7">
        <header>
          <Link
            href="/account"
            className="mb-6 inline-flex items-center gap-2 text-sm text-text-muted"
          >
            <ArrowLeft size={16} />
            Mon compte
          </Link>
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">
            Espace administrateur
          </p>
        </header>
        <AdminNav active="users" />
        {selected !== null ? (
          id ? (
            <UserDetail key={id} id={id} back={back} />
          ) : (
            <>
              <ErrorMessage error="Identifiant utilisateur invalide." />
              <Link href={back} className={buttonClass}>
                Tous les utilisateurs
              </Link>
            </>
          )
        ) : (
          <UserList key={params.toString()} params={params} />
        )}
      </div>
    </main>
  );
}

export default function AdminUsersPage() {
  return (
    <AuthGuard>
      <Suspense
        fallback={
          <p role="status" className="p-8 text-text-muted">
            Chargement…
          </p>
        }
      >
        <UsersContent />
      </Suspense>
    </AuthGuard>
  );
}
