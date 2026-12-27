"use client";

import { useMemo, useState } from "react";
import { LayoutGrid, List, Wallet, X } from "lucide-react";
import type {
  AdminUserDetail,
  ColorMode,
  CurrencyState,
  EnrichedStock,
} from "@folioma/shared-types";
import {
  ASSET_CATEGORY_LABELS,
  buildWealthSummary,
  formatAllocationPercent,
  formatCurrency,
  formatPurchasePrice,
} from "@folioma/core";
import { TreemapView } from "@/components/Treemap";
import styles from "./users.module.css";

interface Props {
  portfolio: AdminUserDetail["portfolios"][number];
  enriched: EnrichedStock[];
  currency: CurrencyState;
  loading: boolean;
}

export function PortfolioBoard({
  portfolio,
  enriched,
  currency,
  loading,
}: Props) {
  const [colorMode, setColorMode] = useState<ColorMode>("daily");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const stocks = useMemo(() => {
    const ids = new Set(portfolio.stocks.map((stock) => stock.id));
    return enriched.filter((stock) => ids.has(stock.id));
  }, [enriched, portfolio.stocks]);
  const summary = buildWealthSummary(
    { portfolios: [portfolio], manualAssets: [] },
    stocks,
    currency,
  );
  const enrichedById = new Map(stocks.map((stock) => [stock.id, stock]));
  const values = new Map(
    summary.positions.flatMap((position) =>
      position.source.type === "holding"
        ? [[position.source.stock.id, position.value] as const]
        : [],
    ),
  );
  const selected = stocks.find((stock) => stock.id === selectedId);
  const valueText = (value: number | null | undefined) =>
    value == null ? "Indisponible" : formatCurrency(value, "EUR");

  return (
    <section
      id={`portfolio-${portfolio.id}`}
      aria-label={`Portefeuille ${portfolio.name}`}
      className={styles.portfolio}
    >
      <div className={styles.portfolioHeader}>
        <div className={styles.portfolioIdentity}>
          <div className={styles.portfolioIcon}>
            <Wallet size={21} aria-hidden="true" />
          </div>
          <div>
            <h3 className="break-words">{portfolio.name}</h3>
            <div className={styles.portfolioMeta}>
              <span>
                {portfolio.stocks.length.toLocaleString("fr-FR")}{" "}
                {portfolio.stocks.length === 1
                  ? "ligne détenue"
                  : "lignes détenues"}
              </span>
              <span aria-hidden="true">·</span>
              <span className={portfolio.isActive ? styles.active : undefined}>
                {portfolio.isActive
                  ? "Portefeuille actif"
                  : "Portefeuille inactif"}
              </span>
            </div>
          </div>
        </div>
        <div
          className={styles.portfolioValue}
          role="group"
          aria-label="Valorisation du portefeuille"
        >
          <p>
            {summary.partial && !loading
              ? "Valeur connue · partielle"
              : "Valeur estimée en euros"}
          </p>
          <strong>
            {loading && portfolio.stocks.length
              ? "Chargement…"
              : valueText(summary.totalValue)}
          </strong>
          <small>Placements de ce portefeuille</small>
        </div>
      </div>
      {!loading && summary.notices.length > 0 && (
        <div className={styles.notice}>
          {summary.notices.map((notice) => (
            <p key={notice}>{notice}</p>
          ))}
        </div>
      )}
      {portfolio.stocks.length > 0 && !loading && (
        <div className={styles.visualBoard}>
          <div className={styles.mapPanel}>
            <div className={styles.mapToolbar}>
              <span>
                <LayoutGrid size={14} aria-hidden="true" />
                Carte des placements
              </span>
              <div
                className={styles.modeSwitch}
                role="group"
                aria-label="Couleur des variations"
              >
                <button
                  type="button"
                  aria-pressed={colorMode === "daily"}
                  onClick={() => setColorMode("daily")}
                >
                  Jour
                </button>
                <button
                  type="button"
                  aria-pressed={colorMode === "gainloss"}
                  onClick={() => setColorMode("gainloss")}
                >
                  Depuis l’achat
                </button>
              </div>
            </div>
            <div className={styles.map}>
              <TreemapView
                title="Positions du portefeuille"
                stocks={stocks}
                holdings={portfolio.stocks}
                totalStockCount={portfolio.stocks.length}
                selectionKey={portfolio.id}
                colorMode={colorMode}
                currency={currency}
                onStockClick={(stock) => setSelectedId(stock.id)}
              />
            </div>
          </div>
          <aside
            className={styles.allocation}
            aria-label={`Répartition de ${portfolio.name}`}
          >
            <h4>Répartition par catégorie</h4>
            {summary.groups.length > 0 ? (
              <>
                <div className={styles.donut} aria-hidden="true">
                  <svg viewBox="0 0 100 100">
                    <circle
                      cx="50"
                      cy="50"
                      r="40"
                      fill="none"
                      stroke="var(--color-border)"
                      strokeWidth="9"
                    />
                    {summary.groups.map((group, index) => (
                      <circle
                        key={group.category}
                        cx="50"
                        cy="50"
                        r="40"
                        fill="none"
                        stroke={group.color}
                        strokeWidth="9"
                        pathLength="100"
                        strokeDasharray={`${group.weight * 100} ${100 - group.weight * 100}`}
                        strokeDashoffset={
                          -summary.groups
                            .slice(0, index)
                            .reduce(
                              (total, previous) =>
                                total + previous.weight * 100,
                              0,
                            )
                        }
                      />
                    ))}
                  </svg>
                  <div className={styles.donutCenter}>
                    <strong>{summary.groups.length}</strong>
                    <span>
                      {summary.groups.length === 1 ? "catégorie" : "catégories"}
                    </span>
                  </div>
                </div>
                <ul className={styles.allocationList}>
                  {summary.groups.map((group) => (
                    <li key={group.category} className={styles.allocationItem}>
                      <i
                        style={{ background: group.color }}
                        aria-hidden="true"
                      />
                      <span>{group.label}</span>
                      <strong>{formatAllocationPercent(group.weight)}</strong>
                      <small>{formatCurrency(group.value, "EUR")}</small>
                    </li>
                  ))}
                </ul>
                <p className={`${styles.allocationNote} mt-5`}>
                  {summary.partial
                    ? "Répartition de la valeur connue uniquement."
                    : "Part de la valeur de ce portefeuille."}
                </p>
              </>
            ) : (
              <p className={`${styles.allocationNote} mt-5`}>
                La répartition sera disponible lorsque des positions auront une
                valeur positive connue.
              </p>
            )}
            {selected ? (
              <div
                className={styles.selection}
                role="region"
                aria-label="Placement sélectionné"
              >
                <div className={styles.selectionHeader}>
                  <div>
                    <strong>{selected.name}</strong>
                    <p>{selected.code}</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Fermer le détail du placement"
                    onClick={() => setSelectedId(null)}
                  >
                    <X size={15} />
                  </button>
                </div>
                <dl>
                  <div>
                    <dt>Quantité</dt>
                    <dd>
                      {selected.shares.toLocaleString("fr-FR", {
                        maximumFractionDigits: 12,
                      })}
                    </dd>
                  </div>
                  <div>
                    <dt>Prix d’achat</dt>
                    <dd>
                      {formatPurchasePrice(
                        selected.costBasis,
                        selected.costBasisCurrency ?? "EUR",
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Valeur en euros</dt>
                    <dd>{valueText(values.get(selected.id))}</dd>
                  </div>
                </dl>
              </div>
            ) : (
              <p className={`${styles.allocationNote} mt-4`}>
                Sélectionnez une case de la carte pour consulter le placement.
              </p>
            )}
          </aside>
        </div>
      )}
      {!portfolio.stocks.length ? (
        <p className="border-t border-border px-6 py-8 text-sm text-text-muted">
          Ce portefeuille ne contient aucun placement.
        </p>
      ) : (
        <>
          <div className={styles.tableHeading}>
            <List size={15} className="text-text-muted" aria-hidden="true" />
            Détail des placements
          </div>
          <div className={styles.holdings}>
            <table>
              <caption className="sr-only">
                Placements de {portfolio.name}
              </caption>
              <thead>
                <tr>
                  {[
                    "Placement",
                    "Catégorie",
                    "Quantité",
                    "Prix d’achat unitaire",
                    "Cours disponible",
                    "Valeur en EUR",
                  ].map((label) => (
                    <th key={label} scope="col">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {portfolio.stocks.map((stock) => {
                  const quote = enrichedById.get(stock.id);
                  return (
                    <tr key={stock.id} data-selected={selectedId === stock.id}>
                      <td className="max-w-xs">
                        <span className="block font-medium">
                          {quote?.name ?? stock.code}
                        </span>
                        {quote && (
                          <span className="mt-1 block text-xs text-text-muted">
                            {stock.code}
                          </span>
                        )}
                      </td>
                      <td className="text-text-muted">
                        {quote?.assetCategory
                          ? ASSET_CATEGORY_LABELS[quote.assetCategory]
                          : stock.assetType === "crypto"
                            ? "Crypto"
                            : "Titre"}
                      </td>
                      <td className="whitespace-nowrap">
                        {stock.shares.toLocaleString("fr-FR", {
                          maximumFractionDigits: 12,
                        })}
                      </td>
                      <td className="whitespace-nowrap">
                        {formatPurchasePrice(
                          stock.costBasis,
                          stock.costBasisCurrency ?? "EUR",
                        )}
                      </td>
                      <td>
                        <span className="whitespace-nowrap">
                          {quote
                            ? `${formatCurrency(quote.currentPrice, quote.currency)} ${quote.currency}`
                            : loading
                              ? "Chargement…"
                              : "Indisponible"}
                        </span>
                        {quote?.quoteFetchedAt && (
                          <span className="mt-1 block text-xs text-text-muted">
                            {quote.quoteStatus === "stale"
                              ? "Cours ancien · "
                              : ""}
                            {new Date(
                              quote.quoteAsOf ?? quote.quoteFetchedAt,
                            ).toLocaleDateString("fr-FR", {
                              timeZone: "Europe/Paris",
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap font-medium">
                        {loading
                          ? "Chargement…"
                          : valueText(values.get(stock.id))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
