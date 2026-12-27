import type { CompositionLoader, RateState, StockQuote, UserStock } from "./index.js";

export interface AnalysisPortfolio {
  id: string;
  name: string;
  holdings: UserStock[];
  /** Same order as holdings; absent prices remain null. */
  quotes: (StockQuote | null)[];
}
export interface PremiumAnalysisContext { portfolios: AnalysisPortfolio[]; rates: RateState }
export interface EtfCatalogEntry { isin: string; name: string; benchmark: string; feeUrl: string; feeFormat: "ishares-html" | "ssga-html" | "amundi-kid"; compositionLimitation?: "leveraged" }
export interface EtfFee {
  isin: string;
  status: "available" | "stale" | "unavailable" | "unsupported";
  /** Annual fraction, not a percentage. */
  rate: number | null;
  metric: "TER" | "Frais de gestion et autres coûts administratifs ou d’exploitation";
  sourceUrl: string | null;
  documentDate: string | null;
  fetchedAt: string | null;
}
export interface PremiumAnalysisProps {
  premium: boolean;
  scopeKey: string;
  initialPortfolioId?: string;
  load: (signal?: AbortSignal) => Promise<PremiumAnalysisContext>;
  loadFees: (isins: string[], signal?: AbortSignal) => Promise<EtfFee[]>;
  loadCompositions: CompositionLoader;
  onUpgrade: () => void;
}
