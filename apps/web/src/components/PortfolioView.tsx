"use client";

import { useId, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, Pencil, Plus, Search, Trash2, Upload, Wallet } from "lucide-react";
import { filterHoldings, formatPurchasePrice, holdingCategory, sortHoldings } from "@folioma/core";
import type { HoldingFilter } from "@folioma/core";
import type { CurrencyState, EnrichedStock, HoldingSort, HoldingSortKey, PortfolioMeta, UserStock } from "@folioma/shared-types";
import { HoldingLogo } from "./HoldingLogo";
import { PortfolioActionDialog } from "./PortfolioActionDialog";
import "./PortfolioView.css";

interface Props {
  stocks: UserStock[];
  enrichedStocks: EnrichedStock[];
  metadata: PortfolioMeta;
  currency: CurrencyState;
  loading: boolean;
  notice?: string;
  onAdd: () => void;
  onImport: () => void;
  onEdit: (stock: UserStock) => void;
  onRemove: (portfolioId: string, stockId: string) => Promise<void>;
  onRename: (portfolioId: string, name: string) => Promise<void>;
  onDeletePortfolio: (portfolioId: string) => Promise<void>;
  onSwitch: (id: string) => void;
}

const FILTERS: { value: HoldingFilter; label: string }[] = [{ value: "all", label: "Tous" }, { value: "stock", label: "Actions" }, { value: "fund", label: "ETF" }, { value: "crypto", label: "Crypto" }];
const SORT_COLUMNS: { key: HoldingSortKey; label: string }[] = [
  { key: "name", label: "Actif" },
  { key: "shares", label: "Quantité" },
  { key: "costBasis", label: "Prix moyen d’achat" },
  { key: "totalValue", label: "Valeur actuelle" },
];

export function PortfolioView({ stocks, enrichedStocks, metadata, currency, loading, notice, onAdd, onImport, onEdit, onRemove, onRename, onDeletePortfolio, onSwitch }: Props) {
  const sortId = useId();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<HoldingFilter>("all");
  const [sort, setSort] = useState<HoldingSort | null>(null);
  const [removing, setRemoving] = useState<{ stock: UserStock; name: string } | null>(null);
  const [settings, setSettings] = useState<"rename" | "delete" | null>(null);
  const [message, setMessage] = useState("");
  const current = metadata.portfolios.find(p => p.id === metadata.activeId);
  const rows = useMemo(() => sortHoldings(filterHoldings(stocks, enrichedStocks, query, filter), enrichedStocks, sort, currency.convert), [stocks, enrichedStocks, query, filter, sort, currency.convert]);
  const quotes = useMemo(() => new Map(enrichedStocks.map(stock => [stock.id, stock])), [enrichedStocks]);
  const cycleSort = (key: HoldingSortKey) => setSort(previous => previous?.key !== key ? { key, direction: "asc" } : previous.direction === "asc" ? { key, direction: "desc" } : null);
  if (!current) return <section className="portfolio-view"><p>Aucun portefeuille disponible.</p></section>;

  return <section className="portfolio-view" aria-label="Gestion du portefeuille">
    <header className="portfolio-heading">
      <div><p className="portfolio-eyebrow">Portefeuille</p><h1 tabIndex={-1} data-dialog-return-focus>{current.name}</h1><p className="portfolio-caption">{stocks.length} actif{stocks.length > 1 ? "s" : ""}<span className="portfolio-caption-detail"> · Gérez vos investissements en un seul endroit.</span></p></div>
      <div className="portfolio-header-actions"><button type="button" className="portfolio-button portfolio-primary" onClick={event => { event.currentTarget.focus(); onAdd(); }}><Plus size={17} />Ajouter un actif</button><button type="button" className="portfolio-button" onClick={onImport}><Upload size={16} />Importer</button></div>
    </header>

    <div className="portfolio-settings-row">
      {metadata.portfolios.length > 1 && <label className="portfolio-mobile-selector">Portefeuille<select value={current.id} onChange={event => onSwitch(event.target.value)}>{metadata.portfolios.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
      <details className="portfolio-settings" onKeyDown={event => { if (event.key === "Escape") event.currentTarget.open = false; }}><summary>Gérer le portefeuille <ChevronDown size={14} /></summary><div className="portfolio-settings-menu"><button type="button" onClick={event => { event.currentTarget.closest("details")?.removeAttribute("open"); setSettings("rename"); }}>Renommer le portefeuille</button><button type="button" className="portfolio-danger" disabled={metadata.portfolios.length < 2} title={metadata.portfolios.length < 2 ? "Conservez au moins un portefeuille." : undefined} onClick={event => { event.currentTarget.closest("details")?.removeAttribute("open"); setSettings("delete"); }}>Supprimer le portefeuille</button></div></details>
    </div>

    {(notice || message) && <p role="status" className="portfolio-notice">{message || notice}</p>}

    <div className="portfolio-holdings">
      {stocks.length > 0 && <div className="portfolio-toolbar">
        <div className="portfolio-search"><Search size={17} /><input aria-label="Rechercher dans mes actifs" value={query} onChange={event => setQuery(event.target.value)} placeholder="Rechercher dans mes actifs…" /></div>
        <div className="portfolio-filters" aria-label="Filtrer les actifs">{FILTERS.map(item => <button type="button" key={item.value} aria-pressed={filter === item.value} onClick={() => setFilter(item.value)}>{item.label}</button>)}</div>
        {stocks.length > 0 && <div className="portfolio-sort-controls">
          <div className="portfolio-sort-field"><label htmlFor={sortId}>Trier par</label><select id={sortId} value={sort?.key ?? ""} onChange={event => {
            const column = SORT_COLUMNS.find(item => item.key === event.target.value);
            setSort(column ? { key: column.key, direction: "asc" } : null);
          }}><option value="">Ordre initial</option>{SORT_COLUMNS.map(column => <option key={column.key} value={column.key}>{column.label}</option>)}</select></div>
          {sort && <button type="button" className="portfolio-sort-direction" aria-label={sort.direction === "asc" ? "Trier par ordre décroissant" : "Trier par ordre croissant"} onClick={() => setSort({ ...sort, direction: sort.direction === "asc" ? "desc" : "asc" })}>
            {sort.direction === "asc" ? <ArrowUp size={14} aria-hidden="true" /> : <ArrowDown size={14} aria-hidden="true" />}{sort.direction === "asc" ? "Croissant" : "Décroissant"}
          </button>}
        </div>}
      </div>}
      {stocks.length === 0 ? <div className="portfolio-empty"><Wallet size={34} /><h2>{loading ? "Chargement des actifs…" : "Votre portefeuille commence ici"}</h2>{!loading && <><p>Ajoutez votre premier actif ou importez un relevé de portefeuille.</p><div className="portfolio-header-actions"><button className="portfolio-button portfolio-primary" onClick={event => { event.currentTarget.focus(); onAdd(); }}>Ajouter mon premier actif</button><button className="portfolio-button" onClick={onImport}>Importer un relevé</button></div></>}</div> : rows.length === 0 ? <div className="portfolio-empty"><Search size={28} /><h2>Aucun actif ne correspond</h2><p>Essayez un autre nom ou affichez tous vos actifs.</p><button type="button" className="portfolio-button" onClick={() => { setQuery(""); setFilter("all"); }}>Effacer les filtres</button></div> : <table className="portfolio-table">
        <caption className="sr-only">Actifs du portefeuille {current.name}</caption>
        <thead><tr>{SORT_COLUMNS.map(column => {
          const direction = sort?.key === column.key ? sort.direction : null;
          const Icon = direction === "asc" ? ArrowUp : direction === "desc" ? ArrowDown : ArrowUpDown;
          return <th key={column.key} scope="col" aria-sort={direction === "asc" ? "ascending" : direction === "desc" ? "descending" : undefined}>
            <button type="button" className="portfolio-sort-header" onClick={() => cycleSort(column.key)} title={direction === "asc" ? "Trier par ordre décroissant" : direction === "desc" ? "Rétablir l’ordre initial" : "Trier par ordre croissant"}>{column.label}<Icon size={13} aria-hidden="true" /></button>
          </th>;
        })}<th scope="col">Actions</th></tr></thead>
        <tbody>{rows.map(stock => {
          const quote = quotes.get(stock.id);
          const name = quote?.name ?? stock.code;
          const category = holdingCategory(stock, quote);
          const label = category === "crypto" ? "Crypto" : category === "fund" ? "ETF" : quote?.assetCategory === "stock" ? "Action" : "Action / ETF";
          return <tr key={stock.id}>
            <td className="portfolio-identity"><HoldingLogo stock={quote ?? stock} name={name} /><div><span className="portfolio-name">{name}</span><span className="portfolio-code">{stock.code} <span className="portfolio-type">{label}</span></span></div></td>
            <td data-label="Quantité" className="portfolio-number portfolio-quantity">{stock.shares.toLocaleString("fr-FR", { maximumSignificantDigits: 21 })}</td>
            <td data-label="Prix moyen d’achat" className="portfolio-number portfolio-cost">{formatPurchasePrice(stock.costBasis, stock.costBasisCurrency ?? "EUR")}</td>
            <td data-label="Valeur actuelle" className="portfolio-number portfolio-current-value"><div>{quote ? currency.fmt(quote.totalValue, quote.currency) : <span className="portfolio-unavailable">Cours indisponible</span>}{quote?.quoteStatus === "stale" && <small>Dernier cours connu</small>}</div></td>
            <td className="portfolio-row-actions"><button type="button" aria-label={`Modifier ${name}`} onClick={event => { event.currentTarget.focus(); onEdit(stock); }}><Pencil size={14} />Modifier</button><button type="button" className="portfolio-remove" aria-label={`Retirer ${name}`} onClick={event => { event.currentTarget.focus(); setRemoving({ stock, name }); }}><Trash2 size={14} />Retirer</button></td>
          </tr>;
        })}</tbody>
      </table>}
      {stocks.length > 0 && <footer className="portfolio-table-footer">{rows.length} actif{rows.length > 1 ? "s" : ""} affiché{rows.length > 1 ? "s" : ""}{rows.length !== stocks.length ? ` sur ${stocks.length}` : ""}<span>Les prix d’achat conservent leur devise d’origine.{sort?.key === "costBasis" && <> Le tri compare leur équivalent en {currency.displayCurrency}.</>}</span></footer>}
    </div>

    {removing && <PortfolioActionDialog title="Retirer cet actif ?" message={`« ${removing.name} » sera retiré du portefeuille « ${current.name} ».`} confirmLabel="Retirer l’actif" onClose={() => setRemoving(null)} onConfirm={async () => { await onRemove(current.id, removing.stock.id); setMessage("Actif retiré du portefeuille."); }} />}
    {settings && <PortfolioActionDialog key={settings} title={settings === "rename" ? "Renommer le portefeuille" : "Supprimer le portefeuille ?"} message={settings === "rename" ? "Choisissez un nom pour retrouver facilement vos investissements." : `Le portefeuille « ${current.name} » et ses actifs seront supprimés. Cette action est irréversible.`} initialName={settings === "rename" ? current.name : undefined} confirmLabel={settings === "rename" ? "Enregistrer" : "Supprimer le portefeuille"} onClose={() => setSettings(null)} onConfirm={async name => { if (settings === "rename") { await onRename(current.id, name); setMessage("Portefeuille renommé."); } else await onDeletePortfolio(current.id); }} />}
  </section>;
}
