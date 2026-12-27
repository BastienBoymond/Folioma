export interface ContributionTarget { key: string; percent: number }
export interface ContributionPlanSettings {
  budget: number;
  fractionalShares: boolean;
  targets: ContributionTarget[];
}
export interface ContributionPosition {
  key: string;
  code: string;
  name: string;
  assetType: "stock" | "crypto";
  shares: number;
  priceEur: number | null;
  quoteDate: string | null;
  stale: boolean;
}
export interface ContributionPlanContext {
  portfolioName: string;
  positions: ContributionPosition[];
  settings: ContributionPlanSettings | null;
  notices: string[];
}
export interface ContributionPlanRow extends ContributionPosition {
  targetPercent: number;
  beforeValue: number;
  beforePercent: number;
  buyShares: number;
  buyValue: number;
  afterValue: number;
  afterPercent: number;
}
export interface ContributionPlanResult {
  rows: ContributionPlanRow[];
  beforeValue: number;
  afterValue: number;
  invested: number;
  remainingCash: number;
  cashPercent: number;
}
export interface ContributionPlanDraft {
  budget: string;
  fractionalShares: boolean;
  targets: Record<string, string>;
}
export interface ContributionPlannerProps {
  premium: boolean;
  scopeKey: string;
  load: (signal?: AbortSignal) => Promise<ContributionPlanContext>;
  save: (settings: ContributionPlanSettings, signal?: AbortSignal) => Promise<ContributionPlanSettings>;
  onUpgrade: () => void;
}
