"use client";

import { DAILY_BASIS_LABEL, DAILY_PARTIAL_EXPLANATION } from "@folioma/core";

import type { PortfolioMeta, ColorMode, AssetFilter } from "@folioma/shared-types";
import {
  RefreshCw,
  PanelRightOpen,
  PanelRightClose,
  BarChart3,
  CalendarDays,
  Filter,
  User,
  Plus,
} from "lucide-react";

interface Props {
  portfolioMeta: PortfolioMeta | null;
  totalText: string;
  changeText: string;
  changeUp: boolean;
  changeNeutral?: boolean;
  dailyNotice?: string | null;
  colorMode: ColorMode;
  assetFilter: AssetFilter;
  historyMode: boolean;
  dividendMode: boolean;
  panelOpen: boolean;
  userTier: string;
  onPortfolioChange: (id: string) => void;
  onCreatePortfolio: () => void;
  onFilterClick: () => void;
  onToggleMode: () => void;
  onHistoryToggle: () => void;
  onDividendToggle: () => void;
  onRefresh: () => void;
  onPanelToggle: () => void;
  onAccountClick: () => void;
}

export function HeaderBar({
  portfolioMeta,
  totalText,
  changeText,
  changeUp,
  changeNeutral,
  dailyNotice,
  colorMode,
  assetFilter,
  historyMode,
  dividendMode,
  panelOpen,
  userTier,
  onPortfolioChange,
  onCreatePortfolio,
  onFilterClick,
  onToggleMode,
  onHistoryToggle,
  onDividendToggle,
  onRefresh,
  onPanelToggle,
  onAccountClick,
}: Props) {
  const filterLabel =
    assetFilter === "all"
      ? "Tous"
      : assetFilter === "stock"
        ? "Actions"
        : "Crypto";

  return (
    <header className="flex items-center gap-3 px-4 py-2.5 bg-surface border-b border-border shrink-0">
      {/* Portfolio selector */}
      <div className="flex items-center gap-2">
        <select
          className="bg-bg border border-border rounded-lg px-2 py-1.5 text-sm text-text outline-none focus:border-accent cursor-pointer"
          value={portfolioMeta?.activeId ?? ""}
          onChange={(e) => onPortfolioChange(e.target.value)}
        >
          {portfolioMeta?.portfolios.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button
          onClick={onCreatePortfolio}
          className="p-1.5 rounded-lg hover:bg-border/50 transition text-text-muted hover:text-text"
          title="Nouveau portefeuille"
        >
          <Plus size={16} />
        </button>
      </div>

      {/* Portfolio summary */}
      <div className="flex items-baseline gap-2 ml-2">
        <span className="text-white font-semibold text-sm">{totalText}</span>
        {changeText && (
          <span
            className={`text-xs font-medium ${changeNeutral ? "text-text-muted" : changeUp ? "text-up" : "text-down"}`}
          >
            {changeText}
          </span>
        )}
        {colorMode === "daily" && <span className="text-[10px] text-text-muted" title={DAILY_PARTIAL_EXPLANATION}>{dailyNotice && `${dailyNotice} · `}{DAILY_BASIS_LABEL}</span>}
      </div>

      <div className="flex-1" />

      {/* Action buttons */}
      <div className="flex items-center gap-1">
        <button
          onClick={onFilterClick}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
            assetFilter !== "all"
              ? "bg-accent/20 text-accent"
              : "hover:bg-border/50 text-text-muted hover:text-text"
          }`}
          title="Filtrer"
        >
          <Filter size={14} className="inline mr-1" />
          {filterLabel}
        </button>

        <button
          onClick={onToggleMode}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
            colorMode === "gainloss"
              ? "bg-accent/20 text-accent"
              : "hover:bg-border/50 text-text-muted hover:text-text"
          }`}
          title={colorMode === "daily" ? "Passer en P&L" : "Passer en Jour"}
        >
          {colorMode === "daily" ? "Jour" : "P&L"}
        </button>

        <button
          onClick={onHistoryToggle}
          className={`p-1.5 rounded-lg transition ${
            historyMode
              ? "bg-accent/20 text-accent"
              : "hover:bg-border/50 text-text-muted hover:text-text"
          }`}
          title="Historique"
        >
          <BarChart3 size={16} />
        </button>

        <button
          onClick={onDividendToggle}
          className={`p-1.5 rounded-lg transition ${
            dividendMode
              ? "bg-accent/20 text-accent"
              : "hover:bg-border/50 text-text-muted hover:text-text"
          }`}
          title="Calendrier Dividendes"
        >
          <CalendarDays size={16} />
        </button>

        <button
          onClick={onRefresh}
          className="p-1.5 rounded-lg hover:bg-border/50 transition text-text-muted hover:text-text"
          title="Rafraîchir"
        >
          <RefreshCw size={16} />
        </button>

        <button
          onClick={onPanelToggle}
          className={`p-1.5 rounded-lg transition ${
            panelOpen
              ? "bg-accent/20 text-accent"
              : "hover:bg-border/50 text-text-muted hover:text-text"
          }`}
          title="Panneau latéral"
        >
          {panelOpen ? (
            <PanelRightClose size={16} />
          ) : (
            <PanelRightOpen size={16} />
          )}
        </button>

        <button
          onClick={onAccountClick}
          className={`p-1.5 rounded-lg transition ${
            userTier === "paid"
              ? "text-accent"
              : "text-text-muted hover:text-text"
          } hover:bg-border/50`}
          title="Compte"
        >
          <User size={16} />
        </button>
      </div>
    </header>
  );
}
