import { quoteKey } from "@folioma/market-data";
import { getRates } from "./market-data.service.js";
import { eq, and, inArray, sql } from "drizzle-orm";
import { enrichStock } from "@folioma/core";
import type { StockQuote, UserStock, EnrichedStock } from "@folioma/shared-types";
import { db } from "../db/index.js";
import {
  stockPrices,
  portfolioSnapshots,
  portfolioStockSnapshots,
  type IStockSnapshot,
  type IPortfolioSnapshot,
} from "../db/schema.js";
import { buildSnapshotData } from "./enrichment.service.js";

// ── Write: append a daily snapshot to normalized tables ───────────

export async function computeAllSnapshots(quotes: Map<string, StockQuote>): Promise<void> {
  const fx = await getRates();
  if (fx.status !== "fresh") { console.warn("[Snapshots] Skipped: stale exchange rates"); return; }
  const dateISO = new Date().toISOString().slice(0, 10);

  const allPortfolios = await db.query.portfolios.findMany({
    with: { stocks: true },
  });

  for (const pf of allPortfolios) {
    if (pf.stocks.length === 0) continue;

    const stockCodes: Record<string, string> = {};
    const enriched = pf.stocks
      .map((stock) => {
        const quote = quotes.get(quoteKey(stock.code, stock.assetType));
        if (!quote) return null;
        stockCodes[stock.id] = stock.code;
        const userStock: UserStock = {
          id: stock.id,
          code: stock.code,
          shares: stock.shares,
          costBasis: stock.costBasis,
          costBasisCurrency: stock.costBasisCurrency,
          assetType: stock.assetType as "stock" | "crypto" | undefined,
        };
        return enrichStock(userStock, quote, undefined, fx.rates);
      })
      .filter((e): e is EnrichedStock => e !== null);

    if (enriched.length !== pf.stocks.length || enriched.some((stock) => stock.quoteStatus !== "fresh" || !Number.isFinite(stock.totalValueEur) || !Number.isFinite(stock.totalCostEur))) {
      console.warn(`[Snapshots] Skipped incomplete portfolio ${pf.id}`);
      continue;
    }

    const { stockSnapshots, stockNames, portfolioSnap } = buildSnapshotData(enriched, fx.rates);

    await appendSnapshotToDB(pf.id, dateISO, stockSnapshots, portfolioSnap, stockNames, stockCodes);
  }
}

export async function appendSnapshotToDB(
  portfolioId: number,
  dateISO: string,
  stockSnapshots: Record<string, IStockSnapshot>,
  portfolioSnap: IPortfolioSnapshot,
  stockNames: Record<string, string>,
  stockCodes: Record<string, string>,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('folioma_history_write'))`);
    const nextId = async (table: string): Promise<number> => {
      const result = await tx.execute<{ next_id: number }>(sql`SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM ${sql.identifier(table)}`);
      return result.rows[0].next_id;
    };
    // 1. Upsert stock_prices (shared across all users)
    for (const [stockId, snap] of Object.entries(stockSnapshots)) {
      const code = stockCodes[stockId];
      if (!code) continue;
      const spId = await nextId("stock_prices");
      await tx
        .insert(stockPrices)
        .values({
          id: spId,
          code,
          date: dateISO,
          price: snap.p,
          calculationVersion: snap.calculationVersion ?? 1,
          name: stockNames[stockId] ?? code,
          assetType: null,
        })
        .onConflictDoUpdate({
          target: [stockPrices.code, stockPrices.date],
          set: { price: snap.p, name: stockNames[stockId] ?? code, calculationVersion: snap.calculationVersion ?? 1 },
          setWhere: sql`${stockPrices.calculationVersion} <= ${snap.calculationVersion ?? 1}`,
        });
    }

    // 2. Upsert portfolio_stock_snapshots (per holding per day)
    for (const [stockId, snap] of Object.entries(stockSnapshots)) {
      const code = stockCodes[stockId];
      if (!code) continue;
      const pssId = await nextId("portfolio_stock_snapshots");
      await tx
        .insert(portfolioStockSnapshots)
        .values({
          id: pssId,
          portfolioId,
          portfolioStockId: stockId,
          code,
          date: dateISO,
          value: snap.v,
          gainPct: snap.g,
          calculationVersion: snap.calculationVersion ?? 1,
        })
        .onConflictDoUpdate({
          target: [portfolioStockSnapshots.portfolioStockId, portfolioStockSnapshots.date],
          set: { value: snap.v, gainPct: snap.g, calculationVersion: snap.calculationVersion ?? 1 },
          setWhere: sql`${portfolioStockSnapshots.calculationVersion} <= ${snap.calculationVersion ?? 1}`,
        });
    }

    // 3. Upsert portfolio_snapshots (per portfolio per day)
    const psId = await nextId("portfolio_snapshots");
    await tx
      .insert(portfolioSnapshots)
      .values({
        id: psId,
        portfolioId,
        date: dateISO,
        totalValue: portfolioSnap.totalValue,
        totalCost: portfolioSnap.totalCost,
        gainLossPct: portfolioSnap.gainLossPercent,
        calculationVersion: portfolioSnap.calculationVersion ?? 1,
      })
      .onConflictDoUpdate({
        target: [portfolioSnapshots.portfolioId, portfolioSnapshots.date],
        set: {
          totalValue: portfolioSnap.totalValue,
          totalCost: portfolioSnap.totalCost,
          gainLossPct: portfolioSnap.gainLossPercent,
          calculationVersion: portfolioSnap.calculationVersion ?? 1,
        },
        setWhere: sql`${portfolioSnapshots.calculationVersion} <= ${portfolioSnap.calculationVersion ?? 1}`,
      });
  });
}

// ── Read: reconstruct HistoryData from normalized tables ──────────

export interface HistoryData {
  dates: string[];
  stocks: Record<string, ({ p: number; v: number; g: number; calculationVersion?: number } | null)[]>;
  portfolio: { totalValue: number; totalCost: number; gainLossPercent: number; calculationVersion?: number }[];
  names: Record<string, string>;
}

export async function getHistoryData(portfolioId: number): Promise<HistoryData> {
  // Parallel queries for stock snapshots and portfolio snapshots
  const [pssRows, psRows] = await Promise.all([
    db
      .select()
      .from(portfolioStockSnapshots)
      .where(eq(portfolioStockSnapshots.portfolioId, portfolioId))
      .orderBy(portfolioStockSnapshots.date),
    db
      .select()
      .from(portfolioSnapshots)
      .where(eq(portfolioSnapshots.portfolioId, portfolioId))
      .orderBy(portfolioSnapshots.date),
  ]);

  if (pssRows.length === 0 && psRows.length === 0) {
    return { dates: [], stocks: {}, portfolio: [], names: {} };
  }

  // Collect all unique dates and sort
  const dateSet = new Set<string>();
  for (const row of pssRows) dateSet.add(row.date);
  for (const row of psRows) dateSet.add(row.date);
  const dates = Array.from(dateSet).sort();

  const dateIndex = new Map<string, number>();
  dates.forEach((d, i) => dateIndex.set(d, i));

  // Collect unique codes to fetch prices
  const codeSet = new Set<string>();
  for (const row of pssRows) codeSet.add(row.code);
  const codes = Array.from(codeSet);

  // Fetch stock prices for all relevant (code, date) combinations
  let priceLookup = new Map<string, { price: number; name: string }>();
  if (codes.length > 0 && dates.length > 0) {
    const spRows = await db
      .select()
      .from(stockPrices)
      .where(and(inArray(stockPrices.code, codes), inArray(stockPrices.date, dates)));

    for (const row of spRows) {
      priceLookup.set(`${row.code}:${row.date}`, { price: row.price, name: row.name });
    }
  }

  // Build stocks map and names
  const stocks: Record<string, ({ p: number; v: number; g: number; calculationVersion?: number } | null)[]> = {};
  const names: Record<string, string> = {};

  // Group pssRows by portfolioStockId
  const byStockId = new Map<string, typeof pssRows>();
  for (const row of pssRows) {
    let arr = byStockId.get(row.portfolioStockId);
    if (!arr) {
      arr = [];
      byStockId.set(row.portfolioStockId, arr);
    }
    arr.push(row);
  }

  for (const [stockId, rows] of byStockId) {
    const arr: ({ p: number; v: number; g: number; calculationVersion?: number } | null)[] = new Array(dates.length).fill(null);
    const code = rows[0].code;

    for (const row of rows) {
      const idx = dateIndex.get(row.date)!;
      const priceInfo = priceLookup.get(`${code}:${row.date}`);
      arr[idx] = {
        p: priceInfo?.price ?? 0,
        v: row.value,
        g: row.gainPct,
        calculationVersion: row.calculationVersion,
      };
      if (priceInfo?.name) names[stockId] = priceInfo.name;
    }

    stocks[stockId] = arr;
  }

  // Build portfolio array
  const portfolio: ({ totalValue: number; totalCost: number; gainLossPercent: number; calculationVersion?: number } | null)[] =
    new Array(dates.length).fill(null);
  for (const row of psRows) {
    const idx = dateIndex.get(row.date)!;
    portfolio[idx] = {
      totalValue: row.totalValue,
      totalCost: row.totalCost,
      gainLossPercent: row.gainLossPct,
      calculationVersion: row.calculationVersion,
    };
  }

  return { dates, stocks, portfolio: portfolio as HistoryData["portfolio"], names };
}
