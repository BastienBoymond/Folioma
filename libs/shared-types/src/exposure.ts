import type { AssetFilter, CurrencyState, EnrichedStock, UserStock } from "./index.js";

export interface CompanyAnalysisProps {
  holdings: UserStock[];
  stocks: EnrichedStock[];
  currency: CurrencyState;
  assetFilter?: AssetFilter;
  /** Remount the analysis when its portfolio/filter changes, keeping the chosen view. */
  scopeKey?: string;
  loading?: boolean;
  premium: boolean;
  loadCompositions: CompositionLoader;
  onUpgrade: () => void;
}

export interface CompositionSource {
  name: string;
  url: string;
  /** Dated issuer dataset supplying security identifiers and more precise weights. */
  detailsUrl?: string;
  basis: "fund" | "index";
  cadence: "daily" | "monthly";
}

export interface FundConstituent {
  companyId: string;
  name: string;
  /** Fraction of the whole fund/index, never of the published subset. */
  weight: number;
  identity: "verified" | "unresolved";
  /** Issuer-published classifications, never inferred from the ETF's domicile. */
  sector?: string;
  country?: string;
}

export interface CompositionEstimate {
  referenceIsin: string;
  referenceName: string;
  benchmark: "MSCI WORLD" | "S&P 500" | "NASDAQ 100";
  note?: string;
}

export interface CompositionRequestOptions {
  includeEstimates?: boolean;
}

export interface FundComposition {
  isin: string;
  status: "available" | "stale" | "unavailable" | "unsupported";
  asOf: string | null;
  fetchedAt: string | null;
  source: CompositionSource | null;
  holdings: FundConstituent[];
  /** Published non-equity component; not attributed to companies. */
  otherWeight: number;
  /** Source and dates above belong to this reference, not to the user's ETF. */
  estimate?: CompositionEstimate;
  estimateUnavailable?: boolean;
  limitation?: "leveraged";
}

export interface CompanyContribution {
  investmentId: string;
  name: string;
  kind: "direct" | "fund";
  value: number;
  investmentValue: number;
  fundWeight?: number;
  source?: CompositionSource;
  asOf?: string;
  stale?: boolean;
  estimate?: CompositionEstimate;
}

export interface CompanyExposure {
  id: string;
  name: string;
  identity: "verified" | "unresolved";
  value: number;
  directValue: number;
  fundValue: number;
  estimatedValue: number;
  weight: number | null;
  overlap: boolean;
  contributions: CompanyContribution[];
}

export interface ExposureFund {
  investmentId: string;
  isin: string | null;
  name: string;
  status: FundComposition["status"];
  asOf: string | null;
  source: CompositionSource | null;
  publishedWeight: number;
  unanalysedValue: number | null;
  totalValue: number | null;
  analysedValue: number | null;
  estimatedValue: number | null;
  missingDataValue: number | null;
  otherValue: number | null;
  unvaluedCount: number;
  estimate?: CompositionEstimate;
  estimateUnavailable?: boolean;
  limitation?: FundComposition["limitation"];
}

export interface ExposureCoverage {
  publishedValue: number;
  estimatedValue: number;
  missingValue: number;
  otherValue: number;
}

export interface CompanyExposureSummary {
  totalValue: number | null;
  analysedValue: number;
  unanalysedValue: number;
  unvaluedCount: number;
  coverage: ExposureCoverage;
  coverageWeight: number | null;
  companies: CompanyExposure[];
  funds: ExposureFund[];
  notices: string[];
}

export type CompositionLoader = (isins: string[], signal?: AbortSignal, options?: CompositionRequestOptions) => Promise<FundComposition[]>;
