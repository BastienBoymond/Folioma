import {
  pgTable,
  serial,
  varchar,
  boolean,
  timestamp,
  integer,
  bigint,
  doublePrecision,
  jsonb,
  text,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import type { DividendHistoryCoverage } from "@folioma/shared-types";
import type { IntegrationPermission } from "@folioma/shared-types";

// ── Tables ──────────────────────────────────────────────────────────

export const analyticsSettings = pgTable("analytics_settings", {
  id: serial("id").primaryKey(), startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
});
export const analyticsConsents = pgTable("analytics_consents", {
  id: serial("id").primaryKey(), consentId: varchar("consent_id", { length: 36 }).notNull().unique(),
  analytics: boolean("analytics").notNull(), marketing: boolean("marketing").notNull(),
  version: varchar("version", { length: 20 }).notNull().default("2026-10-23"),
  decidedAt: timestamp("decided_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    email: varchar("email", { length: 255 }).notNull().unique(),
    passwordHash: varchar("password_hash", { length: 255 }),
    googleId: varchar("google_id", { length: 255 }).unique(),
    tier: varchar("tier", { length: 10 }).notNull().default("free"),
    stripeCustomerId: varchar("stripe_customer_id", { length: 255 }),
    stripeSubscriptionId: varchar("stripe_subscription_id", { length: 255 }),
    stripeSubscriptionStatus: varchar("stripe_subscription_status", { length: 50 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [index("users_stripe_customer_idx").on(table.stripeCustomerId)],
);

export const refreshTokens = pgTable(
  "refresh_tokens",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    deviceLabel: varchar("device_label", { length: 50 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("refresh_tokens_user_idx").on(table.userId),
    uniqueIndex("refresh_tokens_hash_idx").on(table.tokenHash),
  ],
);

export const analyticsAccounts = pgTable("analytics_accounts", {
  id: serial("id").primaryKey(), userId: integer("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  consentId: varchar("consent_id", { length: 36 }).references(() => analyticsConsents.consentId, { onDelete: "set null" }),
  signupConsentId: varchar("signup_consent_id", { length: 36 }), trackedSignup: boolean("tracked_signup").notNull().default(false),
  attribution: jsonb("attribution").$type<import("@folioma/shared-types").CampaignAttribution>(),
  fbc: varchar("fbc", { length: 512 }), fbp: varchar("fbp", { length: 128 }), userAgent: varchar("user_agent", { length: 512 }),
  marketingUpdatedAt: timestamp("marketing_updated_at", { withTimezone: true }),
  hasActivated: boolean("has_activated").notNull().default(false), activatedAt: timestamp("activated_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("analytics_accounts_consent_idx").on(table.signupConsentId)]);
export const analyticsEvents = pgTable("analytics_events", {
  id: serial("id").primaryKey(), eventId: varchar("event_id", { length: 36 }).notNull().unique(),
  consentId: varchar("consent_id", { length: 36 }).notNull().references(() => analyticsConsents.consentId), sessionId: varchar("session_id", { length: 36 }).notNull(),
  userId: integer("user_id").references(() => users.id, { onDelete: "set null" }), surface: varchar("surface", { length: 10 }).notNull(),
  name: varchar("name", { length: 30 }).notNull(), page: varchar("page", { length: 80 }).notNull(), view: varchar("view", { length: 30 }),
  label: varchar("label", { length: 30 }),
  attribution: jsonb("attribution").$type<import("@folioma/shared-types").CampaignAttribution>(), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("analytics_events_time_idx").on(table.createdAt),index("analytics_events_visitor_idx").on(table.consentId,table.createdAt),index("analytics_events_user_idx").on(table.userId,table.createdAt)]);
export const analyticsSubscriptions = pgTable("analytics_subscriptions", {
  id: serial("id").primaryKey(), subscriptionId: varchar("subscription_id", { length: 255 }).notNull().unique(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(), firstPaidAt: timestamp("first_paid_at", { withTimezone: true }),
});
export const analyticsPayments = pgTable("analytics_payments", {
  id: serial("id").primaryKey(), invoiceId: varchar("invoice_id", { length: 255 }).notNull().unique(),subscriptionId: varchar("subscription_id", { length: 255 }).notNull(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }), amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),currency: varchar("currency", { length: 3 }).notNull(),
  paidAt: timestamp("paid_at", { withTimezone: true }).notNull(),
}, table => [index("analytics_payments_time_idx").on(table.paidAt),index("analytics_payments_subscription_idx").on(table.subscriptionId,table.paidAt)]);
export const analyticsMetaOutbox = pgTable("analytics_meta_outbox", {
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }),
  id: serial("id").primaryKey(),eventId: varchar("event_id", { length: 255 }).notNull().unique(),
  consentId: varchar("consent_id", { length: 36 }).notNull().references(() => analyticsConsents.consentId),payload: jsonb("payload").notNull().$type<Record<string,unknown>>(),testEventCode: varchar("test_event_code", { length: 128 }),
  status: varchar("status", { length: 20 }).notNull().default("pending"), attempts: integer("attempts").notNull().default(0),nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),acceptedAt: timestamp("accepted_at", { withTimezone: true }),lastError: varchar("last_error", { length: 120 }),
}, table => [index("analytics_meta_due_idx").on(table.status,table.nextAttemptAt)]);

export const portfolios = pgTable(
  "portfolios",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    isActive: boolean("is_active").notNull().default(false),
    contributionPlan: jsonb("contribution_plan").$type<import("@folioma/shared-types").ContributionPlanSettings>(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [index("portfolios_user_idx").on(table.userId)],
);

export const portfolioStocks = pgTable(
  "portfolio_stocks",
  {
    id: varchar("id", { length: 36 }).primaryKey(), // UUID
    portfolioId: integer("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 50 }).notNull(),
    shares: doublePrecision("shares").notNull(),
    costBasis: doublePrecision("cost_basis").notNull(),
    costBasisCurrency: varchar("cost_basis_currency", { length: 3 }).notNull().default("EUR"),
    assetType: varchar("asset_type", { length: 10 }),
  },
  (table) => [index("portfolio_stocks_portfolio_idx").on(table.portfolioId)],
);

export const manualAssets = pgTable("manual_assets", {
  id: serial("id").primaryKey(),
  assetId: varchar("asset_id", { length: 36 }).notNull(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 100 }).notNull(),
  kind: varchar("kind", { length: 30 }).notNull(),
  value: doublePrecision("value").notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, table => [uniqueIndex("manual_assets_user_asset_idx").on(table.userId, table.assetId)]);

export const histories = pgTable(
  "histories",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    portfolioId: integer("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "cascade" }),
    dates: jsonb("dates").notNull().$type<string[]>().default([]),
    stocks: jsonb("stocks").notNull().$type<Record<string, (IStockSnapshot | null)[]>>().default({}),
    portfolioSnapshots: jsonb("portfolio_snapshots").notNull().$type<IPortfolioSnapshot[]>().default([]),
    names: jsonb("names").notNull().$type<Record<string, string>>().default({}),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [uniqueIndex("histories_user_portfolio_idx").on(table.userId, table.portfolioId)],
);

export const marketDataCache = pgTable("market_data_cache", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  value: jsonb("value").notNull().$type<unknown>(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const quoteCache = pgTable(
  "quote_cache",
  {
    id: serial("id").primaryKey(),
    code: varchar("code", { length: 50 }).notNull(),
    assetType: varchar("asset_type", { length: 10 }).notNull(),
    date: varchar("date", { length: 10 }).notNull(),
    quote: jsonb("quote").notNull().$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("quote_cache_code_date_idx").on(table.code, table.date),
    index("quote_cache_date_idx").on(table.date),
  ],
);

// ── Normalized history tables ─────────────────────────────────────

export const stockPrices = pgTable(
  "stock_prices",
  {
    id: serial("id").primaryKey(),
    code: varchar("code", { length: 50 }).notNull(),
    date: varchar("date", { length: 10 }).notNull(),
    price: doublePrecision("price").notNull(),
    calculationVersion: integer("calculation_version").notNull().default(1),
    name: varchar("name", { length: 255 }).notNull(),
    assetType: varchar("asset_type", { length: 10 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("stock_prices_code_date_idx").on(table.code, table.date),
    index("stock_prices_date_idx").on(table.date),
  ],
);

export const portfolioSnapshots = pgTable(
  "portfolio_snapshots",
  {
    id: serial("id").primaryKey(),
    portfolioId: integer("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "cascade" }),
    date: varchar("date", { length: 10 }).notNull(),
    totalValue: doublePrecision("total_value").notNull(),
    totalCost: doublePrecision("total_cost").notNull(),
    gainLossPct: doublePrecision("gain_loss_pct").notNull(),
    calculationVersion: integer("calculation_version").notNull().default(1),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("portfolio_snapshots_pid_date_idx").on(table.portfolioId, table.date),
  ],
);

export const portfolioStockSnapshots = pgTable(
  "portfolio_stock_snapshots",
  {
    id: serial("id").primaryKey(),
    portfolioId: integer("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "cascade" }),
    portfolioStockId: varchar("portfolio_stock_id", { length: 36 }).notNull(),
    code: varchar("code", { length: 50 }).notNull(),
    date: varchar("date", { length: 10 }).notNull(),
    value: doublePrecision("value").notNull(),
    gainPct: doublePrecision("gain_pct").notNull(),
    calculationVersion: integer("calculation_version").notNull().default(1),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("pss_stockid_date_idx").on(table.portfolioStockId, table.date),
    index("pss_portfolio_date_idx").on(table.portfolioId, table.date),
  ],
);

export const sharedPortfolios = pgTable(
  "shared_portfolios",
  {
    id: text("id").primaryKey(), // UUID token
    portfolioId: integer("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at"), // null = forever
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("shared_portfolios_portfolio_idx").on(table.portfolioId),
    index("shared_portfolios_user_idx").on(table.userId),
  ],
);

export const aiAnalyses = pgTable(
  "ai_analyses",
  {
    id: serial("id").primaryKey(),
    code: varchar("code", { length: 50 }).notNull(),
    assetType: varchar("asset_type", { length: 10 }).notNull(),
    summary: text("summary").notNull(),
    sentiment: varchar("sentiment", { length: 10 }).notNull(), // "bullish" | "bearish"
    lastArticleDate: timestamp("last_article_date").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ai_analyses_code_idx").on(table.code),
    index("ai_analyses_updated_idx").on(table.updatedAt),
  ],
);

// ── Dividend tables ─────────────────────────────────────────────────

export const dividends = pgTable(
  "dividends",
  {
    id: serial("id").primaryKey(),
    code: varchar("code", { length: 50 }).notNull(),
    fiscalYear: integer("fiscal_year").notNull(),
    exDate: varchar("ex_date", { length: 10 }).notNull(),
    payDate: varchar("pay_date", { length: 10 }),
    amount: doublePrecision("amount").notNull(),
    currency: varchar("currency", { length: 5 }).notNull().default("EUR"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("dividends_code_exdate_idx").on(table.code, table.exDate),
    index("dividends_code_idx").on(table.code),
    index("dividends_ex_date_idx").on(table.exDate),
  ],
);

export const dividendCacheMeta = pgTable(
  "dividend_cache_meta",
  {
    id: serial("id").primaryKey(),
    code: varchar("code", { length: 50 }).notNull().unique(),
    lastScrapedAt: timestamp("last_scraped_at").notNull().defaultNow(),
    hasData: boolean("has_data").notNull().default(false),
    dataVersion: integer("data_version").notNull().default(0),
    coverage: jsonb("coverage").$type<DividendHistoryCoverage>(),
  },
);

// Yahoo Finance sector lookups, cached by ISIN. Stored in English so relabelling
// in French stays a code change. Pure cache, no FK — safe to truncate.
export const stockSectors = pgTable(
  "stock_sectors",
  {
    id: serial("id").primaryKey(),
    isin: varchar("isin", { length: 12 }).notNull(),
    sectorEn: varchar("sector_en", { length: 50 }),
    quoteType: varchar("quote_type", { length: 20 }),
    resolvedAt: timestamp("resolved_at").notNull().defaultNow(),
  },
  (table) => [uniqueIndex("stock_sectors_isin_idx").on(table.isin)],
);

// ── Investment goals & contribution tracking ────────────────────────

export const portfolioGoals = pgTable(
  "portfolio_goals",
  {
    id: serial("id").primaryKey(),
    portfolioId: integer("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "cascade" }),
    monthlyContributionStocks: doublePrecision("monthly_contribution_stocks").notNull().default(0),
    monthlyContributionCrypto: doublePrecision("monthly_contribution_crypto").notNull().default(0),
    targetAmountStocks: doublePrecision("target_amount_stocks"),
    targetAmountCrypto: doublePrecision("target_amount_crypto"),
    targetDate: varchar("target_date", { length: 10 }),
    annualRateOverrideStocks: doublePrecision("annual_rate_override_stocks"),
    annualRateOverrideCrypto: doublePrecision("annual_rate_override_crypto"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [uniqueIndex("portfolio_goals_portfolio_idx").on(table.portfolioId)],
);

export const contributionRecords = pgTable(
  "contribution_records",
  {
    id: serial("id").primaryKey(),
    portfolioId: integer("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "cascade" }),
    yearMonth: varchar("year_month", { length: 7 }).notNull(), // ex: "2025-04"
    amountStocks: doublePrecision("amount_stocks").notNull().default(0),
    amountCrypto: doublePrecision("amount_crypto").notNull().default(0),
    met: boolean("met").notNull().default(false),
    isManualOverride: boolean("is_manual_override").notNull().default(false),
    dismissed: boolean("dismissed").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("contribution_records_pid_ym_idx").on(table.portfolioId, table.yearMonth),
    index("contribution_records_portfolio_idx").on(table.portfolioId),
  ],
);

// ── Relations ───────────────────────────────────────────────────────

export const applicationIdCounters = pgTable("application_id_counters", {
  id: serial("id").primaryKey(),
  tableName: varchar("table_name", { length: 64 }).notNull().unique(),
  lastId: integer("last_id").notNull().default(0),
});
export const integrationCredentials = pgTable("integration_credentials", {
  id: serial("id").primaryKey(),
  credentialId: varchar("credential_id", { length: 36 }).notNull().unique(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 10 }).notNull().$type<"key" | "oauth">(),
  name: varchar("name", { length: 100 }).notNull(),
  permission: varchar("permission", { length: 20 }).notNull().$type<IntegrationPermission>(),
  tokenHash: varchar("token_hash", { length: 64 }).unique(),
  prefix: varchar("prefix", { length: 24 }),
  oauthGrantId: text("oauth_grant_id").unique(),
  oauthClientId: text("oauth_client_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, table => [index("integration_credentials_user_idx").on(table.userId), index("integration_credentials_oauth_client_idx").on(table.userId, table.oauthClientId)]);

export const integrationActivity = pgTable("integration_activity", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  credentialId: varchar("credential_id", { length: 36 }).notNull(),
  credentialName: varchar("credential_name", { length: 100 }).notNull(),
  action: varchar("action", { length: 100 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("integration_activity_user_date_idx").on(table.userId, table.createdAt)]);

export const integrationOperations = pgTable("integration_operations", {
  id: serial("id").primaryKey(),
  credentialId: varchar("credential_id", { length: 36 }).notNull().references(() => integrationCredentials.credentialId, { onDelete: "cascade" }),
  requestKey: varchar("request_key", { length: 128 }).notNull(),
  requestHash: varchar("request_hash", { length: 64 }).notNull(),
  status: integer("status").notNull(),
  response: jsonb("response").notNull().$type<unknown>(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, table => [uniqueIndex("integration_operations_credential_key_idx").on(table.credentialId, table.requestKey), index("integration_operations_expiry_idx").on(table.expiresAt)]);

export const integrationOAuthStore = pgTable("integration_oauth_store", {
  id: serial("id").primaryKey(),
  model: varchar("model", { length: 50 }).notNull(),
  storageKey: varchar("storage_key", { length: 64 }).notNull().unique(),
  payload: jsonb("payload").notNull().$type<Record<string, unknown>>(),
  grantId: text("grant_id"), uid: text("uid"), userCode: text("user_code"),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
}, table => [index("integration_oauth_grant_idx").on(table.grantId), index("integration_oauth_uid_idx").on(table.uid), index("integration_oauth_expiry_idx").on(table.expiresAt)]);

export const usersRelations = relations(users, ({ many }) => ({
  portfolios: many(portfolios),
  refreshTokens: many(refreshTokens),
}));

export const refreshTokensRelations = relations(refreshTokens, ({ one }) => ({
  user: one(users, { fields: [refreshTokens.userId], references: [users.id] }),
}));

export const portfoliosRelations = relations(portfolios, ({ one, many }) => ({
  user: one(users, { fields: [portfolios.userId], references: [users.id] }),
  stocks: many(portfolioStocks),
  history: one(histories, { fields: [portfolios.id], references: [histories.portfolioId] }),
}));

export const portfolioStocksRelations = relations(portfolioStocks, ({ one }) => ({
  portfolio: one(portfolios, { fields: [portfolioStocks.portfolioId], references: [portfolios.id] }),
}));

export const historiesRelations = relations(histories, ({ one }) => ({
  user: one(users, { fields: [histories.userId], references: [users.id] }),
  portfolio: one(portfolios, { fields: [histories.portfolioId], references: [portfolios.id] }),
}));

export const portfolioSnapshotsRelations = relations(portfolioSnapshots, ({ one }) => ({
  portfolio: one(portfolios, { fields: [portfolioSnapshots.portfolioId], references: [portfolios.id] }),
}));

export const portfolioStockSnapshotsRelations = relations(portfolioStockSnapshots, ({ one }) => ({
  portfolio: one(portfolios, { fields: [portfolioStockSnapshots.portfolioId], references: [portfolios.id] }),
}));

// ── JSONB types (used by history / migration) ───────────────────────

export interface IStockSnapshot {
  calculationVersion?: number;
  p: number; // currentPrice
  v: number; // totalValue
  g: number; // gainLossPercent
}

export interface IPortfolioSnapshot {
  calculationVersion?: number;
  totalValue: number;
  totalCost: number;
  gainLossPercent: number;
}

// ── Inferred row types ──────────────────────────────────────────────

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Portfolio = typeof portfolios.$inferSelect;
export type PortfolioStock = typeof portfolioStocks.$inferSelect;
export type History = typeof histories.$inferSelect;
export type QuoteCache = typeof quoteCache.$inferSelect;
export type RefreshToken = typeof refreshTokens.$inferSelect;
export type AiAnalysis = typeof aiAnalyses.$inferSelect;
export type NewAiAnalysis = typeof aiAnalyses.$inferInsert;
export type StockPrice = typeof stockPrices.$inferSelect;
export type PortfolioSnapshotRow = typeof portfolioSnapshots.$inferSelect;
export type PortfolioStockSnapshotRow = typeof portfolioStockSnapshots.$inferSelect;
export type DividendRow = typeof dividends.$inferSelect;
export type NewDividend = typeof dividends.$inferInsert;
export type DividendCacheMetaRow = typeof dividendCacheMeta.$inferSelect;
export type StockSectorRow = typeof stockSectors.$inferSelect;
export type SharedPortfolio = typeof sharedPortfolios.$inferSelect;
export type PortfolioGoal = typeof portfolioGoals.$inferSelect;
export type NewPortfolioGoal = typeof portfolioGoals.$inferInsert;
export type ContributionRecord = typeof contributionRecords.$inferSelect;
export type NewContributionRecord = typeof contributionRecords.$inferInsert;
