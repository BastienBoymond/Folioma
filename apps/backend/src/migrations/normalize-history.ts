/**
 * Migration: Convert JSONB histories → normalized tables
 *
 * Run with: npx tsx apps/backend/src/migrations/normalize-history.ts
 *
 * This reads every row from the old `histories` table and decomposes
 * it into stock_prices, portfolio_stock_snapshots, and portfolio_snapshots.
 *
 * Safe to re-run (all inserts use ON CONFLICT DO UPDATE).
 */

import { eq } from "drizzle-orm";
import { db, nextId } from "../db/index.js";
import {
  histories,
  portfolioStocks,
  stockPrices,
  portfolioSnapshots,
  portfolioStockSnapshots,
  type IStockSnapshot,
  type IPortfolioSnapshot,
} from "../db/schema.js";

async function migrate() {
  console.log("Starting history normalization migration...");

  const allHistories = await db.select().from(histories);
  console.log(`Found ${allHistories.length} history records to migrate`);

  let migratedPrices = 0;
  let migratedStockSnaps = 0;
  let migratedPortfolioSnaps = 0;
  let skippedOrphans = 0;

  for (const h of allHistories) {
    const dates = h.dates as string[];
    const stocks = h.stocks as Record<string, (IStockSnapshot | null)[]>;
    const pfSnapshots = h.portfolioSnapshots as IPortfolioSnapshot[];
    const names = h.names as Record<string, string>;

    if (!dates || dates.length === 0) continue;

    // Build stockId -> code mapping from current portfolio_stocks
    const pfStocks = await db
      .select()
      .from(portfolioStocks)
      .where(eq(portfolioStocks.portfolioId, h.portfolioId));
    const idToCode = new Map(pfStocks.map((s) => [s.id, s.code]));

    console.log(`  Portfolio ${h.portfolioId}: ${dates.length} dates, ${Object.keys(stocks).length} stocks`);

    for (let i = 0; i < dates.length; i++) {
      const date = dates[i];

      // Migrate stock-level snapshots
      for (const [stockId, snapshots] of Object.entries(stocks)) {
        const snap = snapshots[i];
        if (!snap) continue;

        const code = idToCode.get(stockId);
        if (!code) {
          skippedOrphans++;
          continue;
        }

        // Upsert stock_prices
        const spId = await nextId("stock_prices");
        await db
          .insert(stockPrices)
          .values({
            id: spId,
            code,
            date,
            price: snap.p,
            name: names[stockId] ?? code,
          })
          .onConflictDoUpdate({
            target: [stockPrices.code, stockPrices.date],
            set: { price: snap.p, name: names[stockId] ?? code },
          });
        migratedPrices++;

        // Insert portfolio_stock_snapshots
        const pssId = await nextId("portfolio_stock_snapshots");
        await db
          .insert(portfolioStockSnapshots)
          .values({
            id: pssId,
            portfolioId: h.portfolioId,
            portfolioStockId: stockId,
            code,
            date,
            value: snap.v,
            gainPct: snap.g,
          })
          .onConflictDoUpdate({
            target: [portfolioStockSnapshots.portfolioStockId, portfolioStockSnapshots.date],
            set: { value: snap.v, gainPct: snap.g },
          });
        migratedStockSnaps++;
      }

      // Migrate portfolio-level snapshot
      const pfSnap = pfSnapshots[i];
      if (pfSnap) {
        const psId = await nextId("portfolio_snapshots");
        await db
          .insert(portfolioSnapshots)
          .values({
            id: psId,
            portfolioId: h.portfolioId,
            date,
            totalValue: pfSnap.totalValue,
            totalCost: pfSnap.totalCost,
            gainLossPct: pfSnap.gainLossPercent,
          })
          .onConflictDoUpdate({
            target: [portfolioSnapshots.portfolioId, portfolioSnapshots.date],
            set: {
              totalValue: pfSnap.totalValue,
              totalCost: pfSnap.totalCost,
              gainLossPct: pfSnap.gainLossPercent,
            },
          });
        migratedPortfolioSnaps++;
      }
    }
  }

  console.log("\nMigration complete!");
  console.log(`  stock_prices rows upserted:             ${migratedPrices}`);
  console.log(`  portfolio_stock_snapshots rows upserted: ${migratedStockSnaps}`);
  console.log(`  portfolio_snapshots rows upserted:       ${migratedPortfolioSnaps}`);
  console.log(`  orphaned stock entries skipped:          ${skippedOrphans}`);

  process.exit(0);
}

migrate().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
