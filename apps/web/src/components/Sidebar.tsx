"use client";

import { useEffect, useId, useState } from "react";
import {
  LayoutGrid,
  TrendingUp,
  BarChart3,
  CalendarDays,
  PieChart,
  Coins,
  RefreshCw,
  User,
  Filter,
  SlidersHorizontal,
  List,
  ChevronsLeft,
  ChevronsRight,
  Share2,
  Target,
  Menu,
  X,
  ChevronDown,
} from "lucide-react";
import { SUPPORTED_CURRENCIES, DAILY_BASIS_LABEL, DAILY_PARTIAL_EXPLANATION } from "@folioma/core";
import type { PortfolioMeta, ColorMode, AssetFilter } from "@folioma/shared-types";
import { Select } from "./ui/Input";
import { Modal } from "./ui/Modal";

export type DashboardView = "home" | "portfolio" | "treemap" | "wealth" | "history" | "dividends" | "allocation" | "earn" | "simulation" | "import";

interface Props {
  portfolioMeta: PortfolioMeta | null;
  totalText: string;
  changeText: string;
  changeUp: boolean;
  changeNeutral?: boolean;
  dailyNotice?: string | null;
  colorMode: ColorMode;
  assetFilter: AssetFilter;
  activeView: DashboardView;
  userTier: string;
  billingEnabled: boolean;
  onPortfolioChange: (id: string) => void;
  onCreatePortfolio: () => void;
  onFilterClick: () => void;
  onToggleMode: () => void;
  onViewChange: (view: DashboardView) => void;
  onRefresh: () => void;
  onAccountClick: () => void;
  onShareClick: () => void;
  displayCurrency: string;
  secondaryCurrency: string | null;
  onSecondaryCurrencyChange: (currency: string | null) => void;
  onCurrencyChange: (currency: string) => void;
}

const NAV_ITEMS: { id: DashboardView; label: string; Icon: typeof LayoutGrid }[] = [
  { id: "home", label: "Aperçu", Icon: LayoutGrid },
  { id: "portfolio", label: "Portefeuille", Icon: List },
  { id: "wealth", label: "Patrimoine", Icon: Coins },
  { id: "treemap", label: "Treemap", Icon: TrendingUp },
  { id: "allocation", label: "Répartition", Icon: PieChart },
  { id: "earn", label: "Rendement Crypto", Icon: Coins },
  { id: "history", label: "Historique", Icon: BarChart3 },
  { id: "dividends", label: "Dividendes", Icon: CalendarDays },
  { id: "simulation", label: "Simulation", Icon: Target },
];

export function Sidebar(props: Props) {
  const [open, setOpen] = useState(false);
  const drawerId = useId();
  const portfolioName = props.portfolioMeta?.portfolios.find(p => p.id === props.portfolioMeta?.activeId)?.name;
  const title = props.activeView === "import" ? "Importer" : NAV_ITEMS.find(item => item.id === props.activeView)?.label;
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const update = () => { if (desktop.matches) setOpen(false); };
    desktop.addEventListener("change", update);
    return () => desktop.removeEventListener("change", update);
  }, []);
  const closeAnd = (action: () => void) => { setOpen(false); action(); };

  return <>
    <div className="dashboard-desktop-navigation"><SidebarContent {...props} /></div>
    <header className="dashboard-mobile-header">
      <button type="button" data-dialog-return-focus aria-label="Ouvrir le menu" aria-expanded={open} aria-controls={drawerId}
        onClick={event => { event.currentTarget.focus(); setOpen(true); }}><Menu size={22} /></button>
      <div><strong>{title}</strong><span title={portfolioName}>{portfolioName}</span></div>
    </header>
    {open && <Modal id={drawerId} variant="drawer" ariaLabel="Navigation" panelClassName="p-0" onClose={() => setOpen(false)}>
      <MobileDrawer {...props} onClose={() => setOpen(false)}
        onViewChange={view => closeAnd(() => props.onViewChange(view))}
        onCreatePortfolio={() => closeAnd(props.onCreatePortfolio)}
        onAccountClick={() => closeAnd(props.onAccountClick)}
        onShareClick={() => closeAnd(props.onShareClick)} />
    </Modal>}
  </>;
}

function MobileDrawer(props: Props & { onClose: () => void }) {
  const currencyId = useId();
  const filterLabel = props.assetFilter === "all" ? "Tous" : props.assetFilter === "stock" ? "Actions" : "Crypto";
  return <aside className="dashboard-drawer-content">
    <div className="drawer-header">
      <div className="drawer-brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-icon.png" alt="" width={26} height={26} /><span>Folioma</span>
      </div>
      <button type="button" onClick={props.onClose} aria-label="Fermer le menu"><X size={21} /></button>
    </div>
    <div className="drawer-scroll">
      <div className="drawer-portfolio">
        <label htmlFor={`${currencyId}-portfolio`}>Votre portefeuille</label>
        <Select id={`${currencyId}-portfolio`} aria-label="Portefeuille actif" value={props.portfolioMeta?.activeId ?? ""}
          onChange={event => event.target.value === "__create__" ? props.onCreatePortfolio() : props.onPortfolioChange(event.target.value)}>
          {props.portfolioMeta?.portfolios.map(portfolio => <option key={portfolio.id} value={portfolio.id}>{portfolio.name}</option>)}
          <option value="__create__">+ Nouveau portefeuille</option>
        </Select>
        <div className="drawer-balance"><strong>{props.totalText}</strong>
          {props.changeText && <span className={props.changeNeutral ? "text-text-muted" : props.changeUp ? "text-up" : "text-down"}>{props.changeText}</span>}
        </div>
        <p className="drawer-balance-caption">{props.colorMode === "daily" ? DAILY_BASIS_LABEL : "Depuis l’achat"}{props.dailyNotice && props.colorMode === "daily" ? ` · ${props.dailyNotice}` : ""}</p>
      </div>
      <nav aria-label="Navigation principale" className="drawer-navigation">
        {NAV_ITEMS.map(({ id, label, Icon }, index) => <div key={id}>
          {index === 3 && <p className="drawer-section-label">Explorer</p>}
          <button type="button" onClick={() => props.onViewChange(id)} aria-current={props.activeView === id ? "page" : undefined}>
            <Icon size={18} /><span>{label}</span>{props.activeView === id && <span className="drawer-current" aria-hidden="true" />}
          </button>
        </div>)}
      </nav>
      <details className="drawer-preferences">
        <summary><SlidersHorizontal size={17} /><span>Affichage et devises</span><ChevronDown size={16} /></summary>
        <div className="drawer-preferences-body">
          <label htmlFor={`${currencyId}-primary`}>Devise principale</label>
          <Select id={`${currencyId}-primary`} value={props.displayCurrency} onChange={event => props.onCurrencyChange(event.target.value)}>
            {SUPPORTED_CURRENCIES.map(currency => <option key={currency}>{currency}</option>)}
          </Select>
          <label htmlFor={`${currencyId}-secondary`}>Devise secondaire</label>
          <Select id={`${currencyId}-secondary`} value={props.secondaryCurrency ?? ""} onChange={event => props.onSecondaryCurrencyChange(event.target.value || null)}>
            <option value="">Aucune</option>
            {SUPPORTED_CURRENCIES.filter(currency => currency !== props.displayCurrency).map(currency => <option key={currency}>{currency}</option>)}
          </Select>
          {props.activeView !== "portfolio" && props.activeView !== "import" && <div className="drawer-view-settings">
            <button type="button" onClick={props.onFilterClick}><Filter size={16} />Filtre : {filterLabel}</button>
            <button type="button" onClick={props.onToggleMode}><SlidersHorizontal size={16} />Mode : {props.colorMode === "daily" ? "Jour" : "P&L"}</button>
          </div>}
        </div>
      </details>
      <div className="drawer-actions">
        <button type="button" onClick={props.onRefresh}><RefreshCw size={16} />Actualiser</button>
        <button type="button" onClick={props.onShareClick}><Share2 size={16} />Partager</button>
      </div>
    </div>
    <div className="drawer-account">
      <button type="button" onClick={props.onAccountClick} aria-label="Mon compte"><User size={19} /><span>Mon compte</span>
        {props.billingEnabled && <span className="drawer-tier">{props.userTier === "paid" ? "Premium" : "Gratuit"}</span>}
      </button>
    </div>
  </aside>;
}

function SidebarContent({
  portfolioMeta,
  totalText,
  changeText,
  changeUp,
  changeNeutral,
  dailyNotice,
  colorMode,
  assetFilter,
  activeView,
  userTier,
  billingEnabled,
  onPortfolioChange,
  onCreatePortfolio,
  onFilterClick,
  onToggleMode,
  onViewChange,
  onRefresh,
  onAccountClick,
  onShareClick,
  displayCurrency,
  secondaryCurrency,
  onSecondaryCurrencyChange,
  onCurrencyChange,
}: Props) {
  const [collapsed, setCollapsed] = useState(false);
  const secondaryId = useId();

  const filterLabel =
    assetFilter === "all" ? "Tous" : assetFilter === "stock" ? "Actions" : "Crypto";

  return (
    <aside
      className={`dashboard-sidebar ${
        collapsed ? "w-14" : "w-56"
      } h-full flex flex-col bg-surface border-r border-border shrink-0 transition-all duration-200 overflow-hidden`}
    >
      {/* Logo + collapse toggle — toggle always stays top-right */}
      <div className="px-2 pt-4 pb-3.5 border-b border-border flex items-center justify-between gap-1">
        <div className="flex items-center gap-2 min-w-0 overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo-icon.png"
            alt="Folioma"
            width={24}
            height={24}
            className="shrink-0"
          />
          {!collapsed && (
            <span className="text-white font-bold text-[17px] tracking-tight whitespace-nowrap">
              Folioma
            </span>
          )}
        </div>
        <button
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? "Développer" : "Réduire"}
          className="p-1 rounded-md text-text-muted hover:text-text hover:bg-border/50 transition-colors shrink-0"
          title={collapsed ? "Développer" : "Réduire"}
        >
          {collapsed ? <ChevronsRight size={15} /> : <ChevronsLeft size={15} />}
        </button>
      </div>

      {/* Portfolio value — hidden when collapsed */}
      {!collapsed && (
        <div className="px-4 py-3 border-b border-border">
          <div className="text-xl font-bold text-white tabular-nums">{totalText}</div>
          {changeText && (
            <div className={`text-sm font-medium mt-0.5 tabular-nums ${changeNeutral ? "text-text-muted" : changeUp ? "text-up" : "text-down"}`}>
              {changeText}
            </div>
          )}
          {colorMode === "daily" && (
            <div className="mt-2 space-y-1">
              {dailyNotice && <p className="text-[11px] text-text-muted" title={DAILY_PARTIAL_EXPLANATION}>{dailyNotice}</p>}
              <p className="text-[10px] text-text-muted">{DAILY_BASIS_LABEL}</p>
            </div>
          )}
        </div>
      )}

      {/* Portfolio selector — hidden when collapsed */}
      {!collapsed && (
        <div className="px-3 pt-3 pb-3 border-b border-border">
          <p className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-1.5">
            Portefeuille
          </p>
          <Select
            className="w-full"
            aria-label="Portefeuille actif"
            value={portfolioMeta?.activeId ?? ""}
            onChange={(e) => {
              if (e.target.value === "__create__") {
                onCreatePortfolio();
              } else {
                onPortfolioChange(e.target.value);
              }
            }}
          >
            {portfolioMeta?.portfolios.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            <option value="__create__">+ Nouveau portefeuille</option>
          </Select>
          <p className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mt-3 mb-1.5">
            Devise
          </p>
          <Select
            className="w-full"
            aria-label="Devise principale"
            value={displayCurrency}
            onChange={(e) => onCurrencyChange(e.target.value)}
          >
            {SUPPORTED_CURRENCIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
          <label htmlFor={secondaryId} className="block text-[10px] font-semibold text-text-muted uppercase tracking-wider mt-3 mb-1.5">Devise secondaire</label>
          <Select id={secondaryId} className="w-full" value={secondaryCurrency ?? ""} onChange={e => onSecondaryCurrencyChange(e.target.value || null)}>
            <option value="">Aucune</option>
            {SUPPORTED_CURRENCIES.filter(code => code !== displayCurrency).map(code => <option key={code} value={code}>{code}</option>)}
          </Select>
        </div>
      )}

      {/* Navigation */}
      <nav className={`flex-1 py-3 space-y-0.5 overflow-y-auto ${collapsed ? "px-1.5" : "px-2"}`}>
        {NAV_ITEMS.map(({ id, label, Icon }) => (
          <button
            key={id}
            onClick={() => onViewChange(id)}
            title={collapsed ? label : undefined}
            aria-label={label}
            aria-current={activeView === id ? "page" : undefined}
            className={`w-full flex items-center rounded-lg text-sm font-medium transition-colors ${
              collapsed ? "justify-center px-0 py-2.5" : "gap-3 px-3 py-2.5"
            } ${
              activeView === id
                ? "bg-accent/15 text-accent"
                : "text-text-muted hover:bg-border/50 hover:text-text"
            }`}
          >
            <Icon size={16} />
            {!collapsed && label}
          </button>
        ))}
      </nav>

      {/* Controls */}
      <div className={`py-3 border-t border-border space-y-0.5 ${collapsed ? "px-1.5" : "px-3"}`}>
        {activeView !== "portfolio" && activeView !== "import" && <>
        <button
          onClick={onFilterClick}
          title={collapsed ? `Filtre : ${filterLabel}` : undefined}
          className={`w-full flex items-center rounded-lg text-sm transition-colors ${
            collapsed ? "justify-center px-0 py-2" : "gap-2.5 px-3 py-2"
          } ${
            assetFilter !== "all"
              ? "text-accent bg-accent/10"
              : "text-text-muted hover:bg-border/50 hover:text-text"
          }`}
        >
          <Filter size={14} className="shrink-0" />
          {!collapsed && <span>Filtre : {filterLabel}</span>}
        </button>

        <button
          onClick={onToggleMode}
          title={collapsed ? `Mode : ${colorMode === "daily" ? "Jour" : "P&L"}` : undefined}
          className={`w-full flex items-center rounded-lg text-sm transition-colors ${
            collapsed ? "justify-center px-0 py-2" : "gap-2.5 px-3 py-2"
          } ${
            colorMode !== "daily"
              ? "text-accent bg-accent/10"
              : "text-text-muted hover:bg-border/50 hover:text-text"
          }`}
        >
          <SlidersHorizontal size={14} className="shrink-0" />
          {!collapsed && <span>Mode : {colorMode === "daily" ? "Jour" : "P&L"}</span>}
        </button>

        </>}
        <button
          onClick={onRefresh}
          title={collapsed ? "Actualiser" : undefined}
          className={`w-full flex items-center rounded-lg text-sm text-text-muted hover:bg-border/50 hover:text-text transition-colors ${
            collapsed ? "justify-center px-0 py-2" : "gap-2.5 px-3 py-2"
          }`}
        >
          <RefreshCw size={14} className="shrink-0" />
          {!collapsed && <span>Actualiser</span>}
        </button>

        <button
          onClick={onShareClick}
          title={collapsed ? "Partager" : undefined}
          className={`w-full flex items-center rounded-lg text-sm text-text-muted hover:bg-border/50 hover:text-text transition-colors ${
            collapsed ? "justify-center px-0 py-2" : "gap-2.5 px-3 py-2"
          }`}
        >
          <Share2 size={14} className="shrink-0" />
          {!collapsed && <span>Partager</span>}
        </button>
      </div>

      {/* Account */}
      <div className={`py-3 border-t border-border space-y-1.5 ${collapsed ? "px-1.5" : "px-3"}`}>
        <button
          onClick={onAccountClick}
          title={collapsed ? (billingEnabled && userTier === "paid" ? "Premium" : "Mon compte") : undefined}
          className={`w-full flex items-center rounded-lg text-sm transition-colors ${
            collapsed ? "justify-center px-0 py-2" : "gap-2.5 px-3 py-2"
          } ${
            billingEnabled && userTier === "paid"
              ? "text-accent hover:bg-accent/10"
              : "text-text-muted hover:bg-border/50 hover:text-text"
          }`}
        >
          <User size={14} className="shrink-0" />
          {!collapsed && <span>{billingEnabled && userTier === "paid" ? "Premium" : "Mon compte"}</span>}
        </button>
      </div>

    </aside>
  );
}
