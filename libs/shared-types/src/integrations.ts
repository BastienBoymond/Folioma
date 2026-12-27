import type {
  AllocationSummary,
  ContributionRecord,
  CurrencyState,
  DividendDashboard,
  EnrichedStock,
  InvestmentGoal,
  ManualAsset,
  UserStock,
  WealthSummary,
} from "./index.js";

export type IntegrationPermission = "read" | "read_write";
export interface IntegrationCredential {
  id: string;
  kind: "key" | "oauth";
  name: string;
  permission: IntegrationPermission;
  prefix: string | null;
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}
export interface IntegrationActivity {
  id: string;
  credentialName: string;
  action: string;
  createdAt: string;
}
export interface IntegrationSettings {
  premium: boolean;
  mcpUrl: string | null;
  apiUrl: string;
  credentials: IntegrationCredential[];
  activity: IntegrationActivity[];
}
export interface CreateIntegrationKey {
  name: string;
  permission: IntegrationPermission;
  expiresInDays?: number;
}
export interface CreatedIntegrationKey {
  credential: IntegrationCredential;
  secret: string;
}
export interface IntegrationConsent {
  clientName: string;
  writeRequested: boolean;
}
export interface IntegrationPage<T> {
  items: T[];
  total: number;
  offset: number;
  limit: number;
}
export interface IntegrationQuery {
  offset?: number;
  limit?: number;
  from?: string;
  to?: string;
  currency?: string;
  dayStartAt?: string;
  portfolioId?: string;
}
export interface IntegrationPortfolio {
  id: string;
  name: string;
  isActive: boolean;
  updatedAt: string;
}
export interface IntegrationValuation {
  currency: string;
  generatedAt: string;
  ratesUpdatedAt: string | null;
  ratesStatus: CurrencyState["status"];
}
type CalculatedAmount =
  | "currentPrice"
  | "dailyChangePercent"
  | "dailyChangeValue"
  | "totalValue"
  | "totalCost"
  | "totalValueEur"
  | "totalCostEur"
  | "gainLossPercent";
export type IntegrationEnrichedStock = Omit<EnrichedStock, CalculatedAmount> &
  Record<CalculatedAmount, number | null>;
export interface IntegrationPortfolioData extends IntegrationValuation {
  portfolio: IntegrationPortfolio;
  holdings: UserStock[];
  stocks: IntegrationEnrichedStock[];
  allocation: AllocationSummary;
}
export interface IntegrationWealth extends IntegrationValuation {
  portfolio: IntegrationPortfolio | null;
  manualAssets: ManualAsset[];
  summary: WealthSummary;
  qualifications: string[];
}
export interface HistoryData {
  dates: string[];
  stocks: Record<
    string,
    Array<{
      p: number;
      v: number;
      g: number;
      calculationVersion?: number;
    } | null>
  >;
  portfolio: Array<{
    totalValue: number;
    totalCost: number;
    gainLossPercent: number;
    calculationVersion?: number;
  }>;
  names: Record<string, string>;
}
export interface IntegrationHistory extends HistoryData {
  currency: "EUR";
  from: string;
  to: string;
  notices: string[];
}
export type IntegrationGoalInput = InvestmentGoal;
export interface IntegrationGoal extends InvestmentGoal {
  currency: "EUR";
}
export interface IntegrationReadResults {
  portfolios: IntegrationPage<IntegrationPortfolio>;
  portfolio: IntegrationPortfolioData;
  holdings: IntegrationPage<UserStock>;
  allocation: IntegrationValuation & { allocation: AllocationSummary };
  history: IntegrationHistory;
  dividends: DividendDashboard;
  contributions: IntegrationPage<ContributionRecord> & { currency: "EUR" };
  goal: IntegrationGoal | null;
  wealth: IntegrationWealth;
  assets: IntegrationPage<ManualAsset>;
}
