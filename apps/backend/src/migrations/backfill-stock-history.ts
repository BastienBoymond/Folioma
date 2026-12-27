/**
 * Migration: backfill stock history corrupted during the Boursorama outage.
 *
 * While `GetTicksEOD` was returning HTTP 410, the daily crawler failed every stock
 * quote, so for those days `stock_prices` / `portfolio_stock_snapshots` were written
 * for crypto only, and `portfolio_snapshots` totals were understated (crypto-only).
 *
 * This refetches the real historical daily closes from Boursorama, fills the missing
 * stock snapshots, and recomputes the affected portfolio totals.
 *
 * Dry-run (default):  npx tsx apps/backend/src/migrations/backfill-stock-history.ts
 * Apply:              npx tsx apps/backend/src/migrations/backfill-stock-history.ts --apply
 * Window (days back): DAYS=14 npx tsx apps/backend/src/migrations/backfill-stock-history.ts --apply
 *
 * Safe to re-run: only missing stock snapshots are inserted (existing ones are kept),
 * and portfolio totals are recomputed from whatever snapshots exist for the day.
 *
 * Scope note: only dates where the portfolio already has a `portfolio_snapshots` row
 * are repaired (the reported symptom — days that show with crypto but no stock). Days
 * that are entirely missing for a pure-stock portfolio are not re-created.
 */

// Native undici fetch OOMs on shared hosting ("Cannot allocate Wasm
// memory") — mirror the backend (index.ts) and use node-fetch instead. Must run
// before stocks-crawler / boursorama-history make any request.
import nodeFetch from "node-fetch";
Object.assign(globalThis, { fetch: nodeFetch });

import { and, eq, gte } from "drizzle-orm";
import { getQuote } from "stocks-crawler";
import type { StockInfo } from "stocks-crawler";
import { enrichStock } from "@folioma/core";
import type { StockQuote, UserStock } from "@folioma/shared-types";
import { db, nextId } from "../db/index.js";
import {
  stockPrices,
  portfolioSnapshots,
  portfolioStockSnapshots,
} from "../db/schema.js";
import { fetchBoursoramaHistory, type HistoryRow } from "../services/boursorama-history.js";

const APPLY = process.argv.includes("--apply");
const DAYS = parseInt(process.env.DAYS ?? "14", 10);

function isoDaysAgo(n: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

// Latest close on or before `date` — handles weekends/holidays (no trading row that day).
function closeAsOf(rows: HistoryRow[], date: string): number | null {
  let result: number | null = null;
  for (const r of rows) {
    if (r.date <= date) result = r.close;
    else break;
  }
  return result;
}

function buildHistoricalQuote(
  close: number,
  name: string,
  symbol: string,
  info: StockInfo | undefined,
): StockQuote {
  return {
    name,
    symbol,
    info,
    previousClose: close,
    today: { open: close, high: close, low: close, current: close, volume: 0 },
    change: { value: 0, percent: 0 },
    ticks: [],
  };
}

interface CodeData {
  symbol: string;
  name: string;
  info: StockInfo | undefined;
  rows: HistoryRow[];
}

async function backfill() {
  const cutoff = isoDaysAgo(DAYS);
  console.log("\n=== Stock history backfill ===");
  console.log(`Mode:  ${APPLY ? "APPLY (writing)" : "DRY-RUN (no writes; pass --apply to write)"}`);
  console.log(`Range: ${cutoff} .. today (${DAYS} days)\n`);

  const portfolios = await db.query.portfolios.findMany({ with: { stocks: true } });

  // Resolve symbol + info + ~1 month of daily closes per unique stock code (cached).
  const codeData = new Map<string, CodeData | null>();
  async function loadCode(code: string): Promise<CodeData | null> {
    const cached = codeData.get(code);
    if (cached !== undefined) return cached;
    try {
      const q = await getQuote(code, true);
      const rows = await fetchBoursoramaHistory(q.symbol, "1M", "daily");
      const entry: CodeData = { symbol: q.symbol, name: q.name, info: q.info, rows };
      codeData.set(code, entry);
      console.log(`  [${code}] → ${q.symbol} (${rows.length} daily closes)`);
      return entry;
    } catch (err) {
      console.error(`  [${code}] FAILED:`, err instanceof Error ? err.message : err);
      codeData.set(code, null);
      return null;
    }
  }

  const costByStockId = new Map<string, { shares: number; costBasis: number }>();
  for (const pf of portfolios) {
    for (const s of pf.stocks) costByStockId.set(s.id, { shares: s.shares, costBasis: s.costBasis });
  }

  let stockSnapsAdded = 0;
  const touched = new Set<string>(); // `${portfolioId}:${date}`

  for (const pf of portfolios) {
    const stockHoldings = pf.stocks.filter((s) => (s.assetType ?? "stock") !== "crypto");
    if (stockHoldings.length === 0) continue;

    // Dates where this portfolio already has a (crypto-only / understated) snapshot.
    const snapDates = await db
      .select({ date: portfolioSnapshots.date })
      .from(portfolioSnapshots)
      .where(and(eq(portfolioSnapshots.portfolioId, pf.id), gte(portfolioSnapshots.date, cutoff)));
    const dates = snapDates.map((r) => r.date);
    if (dates.length === 0) continue;

    // Existing stock snapshots in range — only fill gaps.
    const existing = await db
      .select({
        stockId: portfolioStockSnapshots.portfolioStockId,
        date: portfolioStockSnapshots.date,
      })
      .from(portfolioStockSnapshots)
      .where(
        and(
          eq(portfolioStockSnapshots.portfolioId, pf.id),
          gte(portfolioStockSnapshots.date, cutoff),
        ),
      );
    const haveSnap = new Set(existing.map((r) => `${r.stockId}:${r.date}`));

    for (const holding of stockHoldings) {
      const data = await loadCode(holding.code);
      if (!data) continue;

      for (const date of dates) {
        if (haveSnap.has(`${holding.id}:${date}`)) continue; // already good
        const close = closeAsOf(data.rows, date);
        if (close === null) continue; // no price on/before that day (e.g. listed later)

        const userStock: UserStock = {
          id: holding.id,
          code: holding.code,
          shares: holding.shares,
          costBasis: holding.costBasis,
          assetType: (holding.assetType as "stock" | "crypto" | undefined) ?? undefined,
        };
        const enriched = enrichStock(
          userStock,
          buildHistoricalQuote(close, data.name, data.symbol, data.info),
        );

        console.log(
          `    + pf ${pf.id} ${date} ${holding.code}: price=${enriched.currentPrice.toFixed(2)} value=${enriched.totalValue.toFixed(2)}`,
        );

        if (APPLY) {
          const spId = await nextId("stock_prices");
          await db
            .insert(stockPrices)
            .values({
              id: spId,
              code: holding.code,
              date,
              price: enriched.currentPrice,
              name: enriched.name,
              assetType: null,
            })
            .onConflictDoNothing({ target: [stockPrices.code, stockPrices.date] });

          const pssId = await nextId("portfolio_stock_snapshots");
          await db
            .insert(portfolioStockSnapshots)
            .values({
              id: pssId,
              portfolioId: pf.id,
              portfolioStockId: holding.id,
              code: holding.code,
              date,
              value: enriched.totalValue,
              gainPct: enriched.gainLossPercent,
            })
            .onConflictDoNothing({
              target: [portfolioStockSnapshots.portfolioStockId, portfolioStockSnapshots.date],
            });
        }
        stockSnapsAdded++;
        touched.add(`${pf.id}:${date}`);
      }
    }
  }

  // Recompute portfolio totals for every (portfolio, date) we changed.
  let recomputed = 0;
  for (const key of touched) {
    const [pidStr, date] = key.split(":");
    const pid = parseInt(pidStr, 10);
    const rows = await db
      .select()
      .from(portfolioStockSnapshots)
      .where(and(eq(portfolioStockSnapshots.portfolioId, pid), eq(portfolioStockSnapshots.date, date)));

    let totalValue = 0;
    let totalCost = 0;
    for (const r of rows) {
      totalValue += r.value;
      const c = costByStockId.get(r.portfolioStockId);
      if (c) totalCost += c.shares * c.costBasis;
    }
    const gainLossPct = totalCost > 0 ? ((totalValue - totalCost) / totalCost) * 100 : 0;

    console.log(
      `  = recompute pf ${pid} ${date}: totalValue=${totalValue.toFixed(2)} totalCost=${totalCost.toFixed(2)}`,
    );

    if (APPLY) {
      const psId = await nextId("portfolio_snapshots");
      await db
        .insert(portfolioSnapshots)
        .values({ id: psId, portfolioId: pid, date, totalValue, totalCost, gainLossPct })
        .onConflictDoUpdate({
          target: [portfolioSnapshots.portfolioId, portfolioSnapshots.date],
          set: { totalValue, totalCost, gainLossPct },
        });
    }
    recomputed++;
  }

  console.log(`\n=== Summary (${APPLY ? "applied" : "dry-run"}) ===`);
  console.log(`  portfolio_stock_snapshots filled: ${stockSnapsAdded}`);
  console.log(`  portfolio_snapshots recomputed:   ${recomputed}`);
  if (!APPLY) console.log("\nRe-run with --apply to write these changes.");
  process.exit(0);
}

backfill().catch((err) => {
  console.error("Backfill failed:", err);
  process.exit(1);
});
