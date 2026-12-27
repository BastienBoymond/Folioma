import type { StockQuote as ProviderQuote } from "stocks-crawler";
export type * from "./integrations.js";
export type * from "./exposure.js";
export type * from "./admin.js";
export type * from "./contribution-plan.js";
export type * from "./premium-analysis.js";

export interface DailyPerformance {
  dayStartAt: string;
  referencePrice: number | null;
  referenceAt: string | null;
  /** Dated session close when its exact observation time is not provided (referenceAt is null). */
  referenceSessionDate?: string;
  status: "available" | "unavailable";
  value: number | null;
  percent: number | null;
}

export interface PortfolioSummary {
  totalValue: number;
  changeValue: number;
  changePct: number;
  /** Some holdings could not be valued in the display currency. */
  partial?: boolean;
  /** Amount and percentage use only these calculable holdings in daily mode. */
  dailyCoverage?: { available: number; total: number };
}

export interface StockQuote extends ProviderQuote {
  /** Currency of the raw price, including GBX for pence. */
  currency?: string;
  fetchedAt?: string;
  status?: "fresh" | "stale";
  /** Time of the market observation, never the time of the HTTP request. */
  quotedAt?: string;
  sessionDate?: string;
  daily?: DailyPerformance;
  /** Binance USDT per EUR used for this quote and its reference price. */
  usdtPerEur?: number;
}

export interface MarketStorage {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
}

export interface RateState {
  rates: Record<string, number>;
  status: "loading" | "fresh" | "stale" | "unavailable";
  updatedAt?: string;
}

export interface CurrencyState {
  status?: RateState["status"];
  updatedAt?: string;
  displayCurrency: string;
  secondaryCurrency?: string | null;
  convertSecondary?: (value: number, fromCurrency: string) => number;
  /** Secondary amount with an explicit currency code; absent when disabled. */
  fmtSecondary?: (value: number, fromCurrency: string) => string;
  convert: (value: number, fromCurrency: string) => number;
  fmt: (value: number, fromCurrency: string) => string;
  fmtChange: (value: number, pct: number, fromCurrency: string) => string;
  /** Raw exchange rates (not exposed by all platforms) */
  rates?: Record<string, number>;
}

export interface SecondaryStockAmounts {
  price: string;
  total: string;
  daily: string;
  profit: string;
}

export interface InstrumentSearchResult {
  /** Provider listing identifier, not the display symbol (e.g. 1rPTTE, BTC). */
  code: string;
  name: string;
  assetType: "stock" | "crypto";
  symbol?: string;
  isin?: string;
  exchange?: string;
}

export interface HoldingInput {
  code: string;
  shares: number;
  costBasis: number;
  costBasisCurrency: string;
  assetType: "stock" | "crypto";
}

export interface UserStock {
  id: string;
  code: string;        // ISIN, Boursorama symbol, or crypto ticker (BTC, ETH…)
  shares: number;      // nombre d'actions ou quantité crypto
  costBasis: number;   // original purchase price per share, in costBasisCurrency
  costBasisCurrency?: string; // absent on legacy records = EUR
  assetType?: "stock" | "crypto"; // undefined = stock (backward compat)
}

export type HoldingSortKey = "name" | "shares" | "costBasis" | "totalValue";
export type HoldingSortDirection = "asc" | "desc";

export interface HoldingSort {
  key: HoldingSortKey;
  direction: HoldingSortDirection;
}

export interface EnrichedStock extends UserStock {
  isin?: string;
  name: string;
  currency: string;        // Native trading currency (e.g. "USD" for US stocks, "EUR" for FR)
  currentPrice: number;    // In native currency
  dailyChangePercent: number;
  dailyChangeValue: number; // In native currency
  totalValue: number;      // shares × currentPrice, in native currency
  totalCost: number;       // shares × costBasis, in costBasisCurrency (legacy EUR)
  totalValueEur: number;
  totalCostEur: number;
  gainLossPercent: number; // computed after bringing both amounts into the same currency
  quoteStatus?: "fresh" | "stale";
  quoteFetchedAt?: string;
  assetCategory?: AssetCategory; // presentation only; assetType still routes quotes
  quoteAsOf?: string;
  daily?: DailyPerformance;
  lastSession?: { date: string; value: number; percent: number };
  sector?: string;         // Yahoo sector (French), "ETF", or a crypto category
  country?: string;        // Derived from ISIN prefix or "Crypto"
}

export type AssetCategory = "stock" | "fund" | "commodity" | "crypto" | "unknown";
export type AllocationDimension = "category" | "sector" | "country" | "currency";

export interface AllocationPosition {
  stock: UserStock;
  name: string;
  category: AssetCategory;
  sector: string;
  country: string;
  currency: string | null;
  value: number | null;
  weight: number | null; // fraction of the known portfolio value
  quoteStatus?: "fresh" | "stale";
  quoteFetchedAt?: string;
}

export interface AllocationGroup {
  id: string;
  dimension: AllocationDimension;
  label: string;
  value: number;
  weight: number;
  color: string;
  positionIds: string[];
}

export interface AllocationSummary {
  totalValue: number | null;
  positions: AllocationPosition[];
  valuedCount: number;
  partial: boolean;
  groups: Record<AllocationDimension, AllocationGroup[]>;
  topPositions: AllocationPosition[];
  topFiveWeight: number | null;
  notices: string[];
}

export interface AllocationDetails {
  group: AllocationGroup | null;
  positions: (AllocationPosition & { groupWeight: number | null })[];
}

export interface ExchangeRates {
  base: "EUR";
  rates: Record<string, number>; // rates["USD"] = 1.09 means 1 EUR = 1.09 USD
  updatedAt: string;
  expiresAt?: number;
  status?: "fresh" | "stale";
}

export type ColorMode = "daily" | "gainloss";

export interface PortfolioWidgetData {
  portfolioName: string;
  lastUpdated: string;
  dayStartAt: string;
  dayEndAt: string;
  timeZone: string;
  colorMode: ColorMode;
  statusLabel: string;
  totalValue: number | null;
  dailyChangePercent: number | null;
  rects: { x: number; y: number; w: number; h: number; name: string; percent: number | null; color: string; textColor: string }[];
}

export interface SharedPortfolioData {
  portfolioName: string;
  sharedAt: string;
  expiresAt: string | null;
  stocks: EnrichedStock[];
  holdings?: UserStock[];
}

// ── Portfolio management types ──────────────────────────────────────

export interface PortfolioEntry {
  id: string;
  name: string;
}

export interface PortfolioMeta {
  portfolios: PortfolioEntry[];
  activeId: string;
}

export type AssetFilter = "all" | "stock" | "crypto";

// Manual balances are account-level assets, independent of quoted holdings.
export type ManualAssetKind = "livret_a" | "ldds" | "lep" | "pel" | "savings" | "cash" | "life_insurance" | "retirement" | "property" | "other";
export interface ManualAssetInput {
  name: string;
  kind: ManualAssetKind;
  value: number;
  currency: string;
}
export interface ManualAsset extends ManualAssetInput {
  id: string;
  updatedAt: string;
}
export interface WealthData {
  portfolios: (PortfolioEntry & { stocks: UserStock[] })[];
  manualAssets: ManualAsset[];
}
export type WealthCategory = AssetCategory | "savings" | "cash" | "life_insurance" | "retirement" | "property" | "other";
export interface WealthPosition {
  id: string;
  name: string;
  category: WealthCategory;
  value: number | null;
  weight: number | null;
  currency: string | null;
  updatedAt?: string;
  quoteStatus?: "fresh" | "stale";
  source: { type: "manual"; asset: ManualAsset } | { type: "holding"; portfolio: PortfolioEntry; stock: UserStock };
}
export interface WealthSummary {
  totalValue: number | null;
  partial: boolean;
  positions: WealthPosition[];
  groups: { category: WealthCategory; label: string; color: string; value: number; weight: number }[];
  notices: string[];
}

export interface TreemapRect {
  x: number;
  y: number;
  w: number;
  h: number;
  stock: EnrichedStock;
}

export type TreemapGrouping = "positions" | "category" | "sector";

export interface TreemapGroup {
  id: string;
  label: string;
  positionIds: string[];
  valueEur: number;
  value: number;
  currency: string;
  weight: number;
  partialValue: boolean;
  performance: PortfolioSummary;
}

export type TreemapTile =
  | { kind: "position"; stock: EnrichedStock }
  | { kind: "group"; group: TreemapGroup };

export interface TreemapTileRect {
  x: number;
  y: number;
  w: number;
  h: number;
  tile: TreemapTile;
}

export interface TreemapLabel {
  text: string;
  x: number;
  y: number;
  fontSize: number;
  fontWeight: "400" | "600" | "700";
  anchor: "start" | "middle" | "end";
  opacity: number;
  color: string;
  letterSpacing?: number;
}

export interface TreemapPalette {
  background: string;
  border: string;
  text: string;
  muted: string;
  change: string;
}

// ── Dividend types ─────────────────────────────────────────────────

export interface Dividend {
  code: string;
  fiscalYear: number;
  exDate: string;            // ISO "2024-05-15"
  payDate: string | null;
  amount: number;            // Per share, in currency (legacy info endpoint normalizes to EUR)
  currency: string;
}

export interface DividendInfo {
  code: string;
  name: string;
  history: Dividend[];
  annualYield: number | null;
  frequency: "annual" | "semi-annual" | "quarterly" | "unknown";
  lastAmount: number | null;
  nextExDate: string | null;
  nextPayDate: string | null;
}

export interface DividendCalendarEntry {
  code: string;
  name: string;
  exDate: string;
  payDate: string | null;
  amountPerShare: number;
  shares: number;
  totalAmount: number;
  isPredicted: boolean;
}

export type DividendEventStatus = "historical" | "announced" | "forecast";
export type DividendCoverageStatus = "complete" | "partial" | "unavailable";

export interface DividendHistoryCoverage {
  status: DividendCoverageStatus;
  fromDate: string | null;
  throughDate: string | null;
  updatedAt: string | null;
  announcementsAvailable?: boolean;
}

export interface DividendHoldingHistory {
  code: string;
  name: string;
  shares: number;
  history: Dividend[];
  coverage: DividendHistoryCoverage;
}

export interface DividendHoldingCoverage extends DividendHistoryCoverage {
  code: string;
  name: string;
  forecastSupported: boolean;
}

export interface DividendDashboardEntry {
  code: string;
  name: string;
  exDate: string;
  payDate: string | null;
  amountPerShare: number;
  shares: number;
  totalAmount: number;
  currency: string;
  status: DividendEventStatus;
}

export interface DividendDashboard {
  asOf: string;
  currentYear: number;
  years: number[];
  entries: DividendDashboardEntry[];
  coverage: DividendHoldingCoverage[];
  /** Additive fields: older servers may omit share distributions. */
  shareDistributions?: ShareDistributionEntry[];
  shareDistributionCoverage?: ShareDistributionCoverage[];
  /** Includes distributions of another security; prefer these arrays when present. */
  securityDistributions?: SecurityDistributionEntry[];
  securityDistributionCoverage?: SecurityDistributionCoverage[];
}

export interface ConvertedDividendEntry extends DividendDashboardEntry {
  id: string;
  kind: "cash";
  displayAmount: number | null;
  displayAmountPerShare: number | null;
}

export interface ShareDistributionRatio {
  newShares: number;
  existingShares: number;
}

export interface ShareDistributionEvent {
  id: string;
  isin: string;
  market: string;
  exDate: string;
  allocationDate: string | null;
  ratio: ShareDistributionRatio | null;
  sources: string[];
}

export interface ShareDistributionQuote {
  price: number;
  currency: string;
  asOf: string;
  status: "fresh" | "stale";
}

export interface ShareDistributionHolding {
  code: string;
  name: string;
  shares: number;
  events: ShareDistributionEvent[];
  coverage: Omit<ShareDistributionCoverage, "code" | "name" | "forecastSupported">;
  quote: ShareDistributionQuote | null;
  securityEvents?: SecurityDistributionEvent[];
  securityCoverage?: Omit<SecurityDistributionCoverage, "code" | "name" | "forecastSupported">;
  recipientQuotes?: Record<string, ShareDistributionQuote | null>;
}

export interface ShareDistributionCoverage extends DividendHoldingCoverage {
  reason?: "unsupported_market" | "source_unavailable";
}

export interface ShareDistributionEntry extends ShareDistributionEvent {
  code: string;
  name: string;
  shares: number;
  quantity: number | null;
  wholeShares: number | null;
  fractionalShares: number | null;
  quote: ShareDistributionQuote | null;
  currency: string | null;
  totalAmount: number | null;
  status: DividendEventStatus;
}

export interface ConvertedShareDistributionEntry extends ShareDistributionEntry {
  kind: "shares";
  payDate: string | null;
  amountPerShare: null;
  displayAmount: number | null;
  displayAmountPerShare: null;
}

export interface DistributionSecurity {
  isin: string | null;
  symbol: string;
  name: string;
  market: string;
}

export interface SecurityDistributionEvent {
  id: string;
  type: "bonus" | "spin_off";
  heldSecurity: DistributionSecurity;
  receivedSecurity: DistributionSecurity;
  exDate: string | null;
  allocationDate: string | null;
  ratio: ShareDistributionRatio | null;
  sources: string[];
  /** Provider revision, independent of the event's dates. */
  revision?: number;
}

export interface SecurityDistributionCoverage extends DividendHoldingCoverage {
  applicability: "applicable" | "not_applicable";
  reason?: "unsupported_market" | "source_unavailable" | "unclassified_event";
  sources?: string[];
}

export interface SecurityDistributionEntry extends SecurityDistributionEvent, Omit<ShareDistributionEntry, keyof ShareDistributionEvent> {
  /** Calendar date; an allocation date never masquerades as an ex-date. */
  date: string;
  dateBasis: "ex_date" | "allocation_date";
}

export interface ConvertedSecurityDistributionEntry extends SecurityDistributionEntry {
  kind: "security";
  payDate: string | null;
  amountPerShare: null;
  displayAmount: number | null;
  displayAmountPerShare: null;
}

export type DistributionEntry = ConvertedDividendEntry | ConvertedShareDistributionEntry | ConvertedSecurityDistributionEntry;

export interface DividendMonthSummary {
  month: number; // 1–12
  total: number;
  cashTotal: number;
  shareTotal: number;
  amounts: Record<DividendEventStatus, number>;
}

export interface DividendCompanySummary {
  code: string;
  name: string;
  total: number;
  contribution: number; // Percent of the known annual total
  monthlyAmounts: number[]; // January–December, in the selected display currency
}

export interface DividendYearSummary {
  year: number;
  total: number;
  cashTotal: number;
  shareTotal: number;
  cashAvailable: boolean;
  shareAvailable: boolean;
  monthlyAverage: number;
  changePercent: number | null;
  payerCount: number;
  complete: boolean;
  available: boolean;
  months: DividendMonthSummary[];
  companies: DividendCompanySummary[];
  entries: DistributionEntry[];
}

// ── Investment goals & compound interest ───────────────────────────

export interface InvestmentGoal {
  monthlyContributionStocks: number;   // versement mensuel bourse (€)
  monthlyContributionCrypto: number;   // versement mensuel crypto (€)
  targetAmountStocks?: number;         // capital objectif bourse (€)
  targetAmountCrypto?: number;         // capital objectif crypto (€)
  targetDate?: string;                 // ISO date (ex: "2035-01-01")
  annualRateOverrideStocks?: number;   // % annuel manuel bourse (ex: 7.5)
  annualRateOverrideCrypto?: number;   // % annuel manuel crypto
}

export interface ContributionRecord {
  yearMonth: string;       // ex: "2025-04"
  amountStocks: number;    // montant réellement investi en bourse (€)
  amountCrypto: number;    // montant réellement investi en crypto (€)
  met: boolean;            // objectif global tenu ou non
  isManualOverride: boolean;
  dismissed: boolean;      // mois ignoré volontairement par l'utilisateur
}

export type SimulationDraft = { [K in keyof Required<InvestmentGoal>]: string };
export type SimulationErrors = Partial<Record<keyof SimulationDraft, string>>;

export interface SimulationCapital {
  stocks: number;
  crypto: number;
  available: boolean;
  notice: string | null;
}

export interface CompoundInterestParams {
  currentCapitalStocks: number;
  currentCapitalCrypto: number;
  monthlyContributionStocks: number;
  monthlyContributionCrypto: number;
  annualRateStocks: number;
  annualRateCrypto: number;
  targetDate: string;
}

export interface YearlyProjection {
  year: number;
  elapsedMonths: number;
  date: string;
  totalValue: number;
  stocksValue: number;
  cryptoValue: number;
  totalContributed: number;
  totalGains: number;
}

export interface CompoundInterestResult {
  yearlyProjections: YearlyProjection[];
  monthlyProjections: YearlyProjection[];
  finalAmount: number;
  finalStocks: number;
  finalCrypto: number;
  initialCapital: number;
  futureContributions: number;
  totalContributed: number;
  totalGains: number;
  months: number;
}

// ── Benchmarks (ETF trackers for performance comparison) ───────────

export type BenchmarkId = "MSCI" | "CAC40" | "SP500" | "BTC";

export interface BenchmarkInfo {
  id: BenchmarkId;
  label: string;          // Short label shown in the UI
  color: string;          // Hex color used on the chart
}

export const BENCHMARKS: BenchmarkInfo[] = [
  { id: "MSCI",  label: "MSCI World", color: "#5b8def" },
  { id: "CAC40", label: "CAC 40",     color: "#00b8d4" },
  { id: "SP500", label: "S&P 500",    color: "#ffb300" },
  { id: "BTC",   label: "Bitcoin",    color: "#f7931a" },
];

export interface BenchmarkPoint {
  date: string;  // ISO date (YYYY-MM-DD)
  close: number; // Native currency close price
}

export interface BenchmarkHistory {
  id: BenchmarkId;
  currency: string;        // Native currency of the index quotes
  points: BenchmarkPoint[]; // Sorted by date ascending
}

// ── Bank import ─────────────────────────────────────────────────────

export interface ImportedHolding {
  isin: string;
  name: string;
  quantity: number;       // nombre d'unités / actions
  averageBuyIn: number;   // original PRU, in costBasisCurrency
  costBasisCurrency?: string; // missing = user must choose before import
  assetType: "stock" | "crypto";
  pruAvailable: boolean;  // false = valeur estimée, l'utilisateur doit vérifier
}
export type { AnalyticsPeriod, AnalyticsSurface, AnalyticsEventName, CampaignAttribution, AnalyticsConsent, AnalyticsConsentInput, AnalyticsContext, AnalyticsEventInput, AnalyticsPageViewInput, AnalyticsCount, AnalyticsCtaLabel, AnalyticsCtaClick, AnalyticsOverview } from "./analytics.js";

export type { PremiumFeature, PremiumCheckoutStatus, PremiumFeatureDescription, PremiumPaywallProps } from "./premium-access.js";
export type { AiReferralSource, AiAcquisitionRow } from "./analytics.js";
