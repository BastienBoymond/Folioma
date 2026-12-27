import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";
import type {
  AdminUserDetail,
  AdminUsersPage,
  AdminUsersQuery,
} from "@folioma/shared-types";
import { db } from "../db/index.js";
import { users, portfolios, portfolioStocks } from "../db/schema.js";
import { getManualAssets } from "./wealth.service.js";

const accountFields = {
  id: users.id,
  email: users.email,
  tier: users.tier,
  createdAt: users.createdAt,
};
// Explicit qualification survives Drizzle's single-table selection rewriting.
const portfolioCount = sql<number>`(select count(*)::int from portfolios p where p.user_id = users.id)`;
const holdingCount = sql<number>`(select count(*)::int from portfolio_stocks s inner join portfolios p
  on s.portfolio_id = p.id where p.user_id = users.id)`;
const manualAssetCount = sql<number>`(select count(*)::int from manual_assets a where a.user_id = users.id)`;
const hasAssets = sql`(exists (select 1 from portfolios p inner join portfolio_stocks s
  on s.portfolio_id = p.id where p.user_id = users.id)
  or exists (select 1 from manual_assets a where a.user_id = users.id))`;

export async function listAdminUsers(
  query: Required<AdminUsersQuery>,
): Promise<AdminUsersPage> {
  const { q, tier, assets, page } = query;
  const pageSize = 25;
  const id =
    /^[1-9]\d*$/.test(q) && Number(q) <= 2147483647 ? Number(q) : undefined;
  const search = q
    ? or(
        ilike(users.email, `%${q.replace(/[\\%_]/g, "\\$&")}%`),
        id ? eq(users.id, id) : undefined,
      )
    : undefined;
  const where = and(
    search,
    tier === "all" ? undefined : eq(users.tier, tier),
    assets === "all"
      ? undefined
      : assets === "with"
        ? hasAssets
        : sql`not ${hasAssets}`,
  );
  const [rows, [count]] = await Promise.all([
    db
      .select({
        ...accountFields,
        portfolioCount,
        holdingCount,
        manualAssetCount,
      })
      .from(users)
      .where(where)
      .orderBy(desc(users.createdAt), desc(users.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(users)
      .where(where),
  ]);
  return {
    items: rows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
    })),
    total: count.total,
    page,
    pageSize,
  };
}

export async function getAdminUser(
  userId: number,
): Promise<AdminUserDetail | null> {
  const [user] = await db
    .select(accountFields)
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user) return null;
  const [owned, assets] = await Promise.all([
    db.query.portfolios.findMany({
      where: eq(portfolios.userId, userId),
      orderBy: [desc(portfolios.isActive), asc(portfolios.id)],
      with: {
        stocks: {
          orderBy: [asc(portfolioStocks.code), asc(portfolioStocks.id)],
        },
      },
    }),
    getManualAssets(userId),
  ]);
  return {
    user: {
      ...user,
      createdAt: user.createdAt.toISOString(),
      portfolioCount: owned.length,
      holdingCount: owned.reduce(
        (count, portfolio) => count + portfolio.stocks.length,
        0,
      ),
      manualAssetCount: assets.length,
    },
    portfolios: owned.map((portfolio) => ({
      id: String(portfolio.id),
      name: portfolio.name,
      isActive: portfolio.isActive,
      stocks: portfolio.stocks.map((stock) => ({
        id: stock.id,
        code: stock.code,
        shares: stock.shares,
        costBasis: stock.costBasis,
        costBasisCurrency: stock.costBasisCurrency,
        assetType: stock.assetType === "crypto" ? "crypto" : "stock",
      })),
    })),
    manualAssets: assets,
  };
}
