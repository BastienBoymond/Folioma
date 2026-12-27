import type { ManualAsset, UserStock } from "./index.js";

export interface AdminUsersQuery {
  q?: string;
  tier?: "all" | "free" | "paid";
  assets?: "all" | "with" | "without";
  page?: number;
}

export interface AdminUserSummary {
  id: number;
  email: string;
  tier: string;
  createdAt: string;
  portfolioCount: number;
  holdingCount: number;
  manualAssetCount: number;
}

export interface AdminUsersPage {
  items: AdminUserSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminUserDetail {
  user: AdminUserSummary;
  portfolios: {
    id: string;
    name: string;
    isActive: boolean;
    stocks: UserStock[];
  }[];
  manualAssets: ManualAsset[];
}
