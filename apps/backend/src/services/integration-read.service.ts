import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  buildAllocationSummary,
  buildWealthSummary,
  createCurrencyState,
  SUPPORTED_CURRENCIES,
  WEALTH_EXPLANATION,
} from "@folioma/core";
import type {
  IntegrationPage,
  IntegrationPortfolio,
  IntegrationReadResults,
  UserStock,
  WealthData,
} from "@folioma/shared-types";
import { db } from "../db/index.js";
import {
  contributionRecords,
  portfolioGoals,
  portfolios,
  portfolioStocks,
  type PortfolioStock,
} from "../db/schema.js";
import {
  ownedPortfolio,
  idSchema,
  domainError,
} from "./domain-write.service.js";
import {
  instrumentQuerySchema,
  instrumentSearch,
} from "./instrument-search.service.js";
export { instrumentQuerySchema } from "./instrument-search.service.js";
import { fetchAndEnrichStocks } from "./enrichment.service.js";
import { ratesStore } from "./market-data.service.js";
import { getHistoryData } from "./snapshot.service.js";
import { getManualAssets } from "./wealth.service.js";
import { getPortfolioDividendDashboard } from "./dividend.service.js";
import { dayStartAtSchema } from "../schemas/quote.schema.js";

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (v) =>
      Number.isFinite(Date.parse(v)) &&
      new Date(v).toISOString().slice(0, 10) === v,
    "Date invalide",
  );
const readQueryObject = z.object({
  offset: z.coerce.number().int().nonnegative().default(0),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  from: date.optional(),
  to: date.optional(),
  currency: z.enum(SUPPORTED_CURRENCIES).default("EUR"),
  portfolioId: idSchema.optional(),
  dayStartAt: dayStartAtSchema,
});
const orderedDates = (v: { from?: string; to?: string }) =>
  !v.from || !v.to || v.from <= v.to;
export const readQuerySchema = readQueryObject.refine(
  orderedDates,
  "La date de début doit précéder la date de fin.",
);
export const portfolioReadQuerySchema = readQueryObject
  .extend({ portfolioId: idSchema })
  .refine(orderedDates, "La date de début doit précéder la date de fin.");
export type ReadAction =
  | "portfolios"
  | "portfolio"
  | "holdings"
  | "allocation"
  | "history"
  | "dividends"
  | "goal"
  | "contributions"
  | "wealth"
  | "assets";
export const readActions: ReadAction[] = [
  "portfolios",
  "portfolio",
  "holdings",
  "allocation",
  "history",
  "dividends",
  "goal",
  "contributions",
  "wealth",
  "assets",
];
export const serializePortfolio = (
  row: typeof portfolios.$inferSelect,
): IntegrationPortfolio => ({
  id: String(row.id),
  name: row.name,
  isActive: row.isActive,
  updatedAt: row.updatedAt.toISOString(),
});
export const serializeGoal = (row: typeof portfolioGoals.$inferSelect) => ({
  currency: "EUR" as const,
  monthlyContributionStocks: row.monthlyContributionStocks,
  monthlyContributionCrypto: row.monthlyContributionCrypto,
  targetAmountStocks: row.targetAmountStocks ?? undefined,
  targetAmountCrypto: row.targetAmountCrypto ?? undefined,
  targetDate: row.targetDate ?? undefined,
  annualRateOverrideStocks: row.annualRateOverrideStocks ?? undefined,
  annualRateOverrideCrypto: row.annualRateOverrideCrypto ?? undefined,
});
export const serializeHolding = (stock: PortfolioStock): UserStock => ({
  id: stock.id,
  code: stock.code,
  shares: stock.shares,
  costBasis: stock.costBasis,
  costBasisCurrency: stock.costBasisCurrency,
  assetType: stock.assetType === "crypto" ? "crypto" : "stock",
});
const page = <T>(
  items: T[],
  offset: number,
  limit: number,
): IntegrationPage<T> => ({
  items: items.slice(offset, offset + limit),
  total: items.length,
  offset,
  limit,
});
export async function searchIntegrationInstruments(input: unknown) {
  const data = instrumentQuerySchema.parse(input);
  try {
    return {
      results: await instrumentSearch.search(data.query, data.assetType),
    };
  } catch {
    domainError(503, "La recherche est momentanément indisponible. Réessayez.");
  }
}

export async function readIntegration(
  userId: number,
  action: ReadAction,
  input: unknown = {},
): Promise<IntegrationReadResults[ReadAction]> {
  const query = readQuerySchema.parse(input);
  const { offset, limit } = query;
  if (action === "portfolios")
    return page(
      (
        await db
          .select()
          .from(portfolios)
          .where(eq(portfolios.userId, userId))
          .orderBy(asc(portfolios.id))
      ).map(serializePortfolio),
      offset,
      limit,
    );
  if (action === "assets")
    return page(await getManualAssets(userId), offset, limit);
  if (action === "wealth") {
    const [active] = query.portfolioId
      ? [await ownedPortfolio(userId, query.portfolioId)]
      : await db
          .select()
          .from(portfolios)
          .where(eq(portfolios.userId, userId))
          .orderBy(desc(portfolios.isActive), asc(portfolios.id))
          .limit(1);
    const stocks = active
      ? await db
          .select()
          .from(portfolioStocks)
          .where(eq(portfolioStocks.portfolioId, active.id))
      : [];
    const assets = await getManualAssets(userId);
    const [enriched, rates] = await Promise.all([
      stocks.length ? fetchAndEnrichStocks(stocks, query.dayStartAt) : [],
      ratesStore.refresh(),
    ]);
    const data: WealthData = {
      portfolios: active
        ? [
            {
              id: String(active.id),
              name: active.name,
              stocks: stocks.map(serializeHolding),
            },
          ]
        : [],
      manualAssets: assets,
    };
    return {
      portfolio: active ? serializePortfolio(active) : null,
      manualAssets: assets,
      summary: buildWealthSummary(
        data,
        enriched,
        createCurrencyState(rates, query.currency),
      ),
      qualifications: [WEALTH_EXPLANATION],
      currency: query.currency,
      generatedAt: new Date().toISOString(),
      ratesStatus: rates.status,
      ratesUpdatedAt: rates.updatedAt ?? null,
    };
  }
  const portfolio = await ownedPortfolio(
    userId,
    idSchema.parse(query.portfolioId),
  );
  if (action === "goal") {
    const [row] = await db
      .select()
      .from(portfolioGoals)
      .where(eq(portfolioGoals.portfolioId, portfolio.id));
    if (!row) return null;
    return serializeGoal(row);
  }
  if (action === "contributions") {
    const rows = await db
      .select()
      .from(contributionRecords)
      .where(eq(contributionRecords.portfolioId, portfolio.id))
      .orderBy(desc(contributionRecords.yearMonth));
    return {
      ...page(
        rows.map(
          ({
            yearMonth,
            amountStocks,
            amountCrypto,
            met,
            isManualOverride,
            dismissed,
          }) => ({
            yearMonth,
            amountStocks,
            amountCrypto,
            met,
            isManualOverride,
            dismissed,
          }),
        ),
        offset,
        limit,
      ),
      currency: "EUR",
    };
  }
  if (action === "history") {
    const to = query.to ?? new Date().toISOString().slice(0, 10);
    const from =
      query.from ??
      new Date(Date.parse(to) - 364 * 86400000).toISOString().slice(0, 10);
    const history = await getHistoryData(portfolio.id);
    const indexes = history.dates.flatMap((d, i) =>
      d >= from && d <= to ? [i] : [],
    );
    const snapshots = indexes.map((i) => history.portfolio[i]);
    return {
      dates: indexes.map((i) => history.dates[i]),
      portfolio: snapshots,
      stocks: Object.fromEntries(
        Object.entries(history.stocks).map(([key, rows]) => [
          key,
          indexes.map((i) => rows[i] ?? null),
        ]),
      ),
      names: history.names,
      currency: "EUR",
      from,
      to,
      notices: snapshots.some((row) => row.calculationVersion !== 2)
        ? [
            "Certains points utilisent un ancien calcul ; leur devise historique n’est pas garantie.",
          ]
        : [],
    };
  }
  const stocks = await db
    .select()
    .from(portfolioStocks)
    .where(eq(portfolioStocks.portfolioId, portfolio.id))
    .orderBy(asc(portfolioStocks.id));
  if (action === "holdings")
    return page(stocks.map(serializeHolding), offset, limit);
  if (action === "dividends")
    return getPortfolioDividendDashboard(
      stocks.map((stock) => ({ ...stock, name: stock.code })),
    );
  const [enriched, rates] = await Promise.all([
    stocks.length ? fetchAndEnrichStocks(stocks, query.dayStartAt) : [],
    ratesStore.refresh(),
  ]);
  const holdings = stocks.map(serializeHolding);
  const valuation = {
    currency: query.currency,
    generatedAt: new Date().toISOString(),
    ratesStatus: rates.status,
    ratesUpdatedAt: rates.updatedAt ?? null,
  };
  const allocation = buildAllocationSummary(
    holdings,
    enriched,
    createCurrencyState(rates, query.currency),
  );
  if (action === "allocation") return { ...valuation, allocation };
  return {
    ...valuation,
    portfolio: serializePortfolio(portfolio),
    holdings,
    stocks: enriched,
    allocation,
  };
}
