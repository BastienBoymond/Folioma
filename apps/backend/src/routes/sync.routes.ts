import { recordActivation } from "../services/analytics.service.js";
import { allocateId, lockDomainWrites } from "../services/domain-write.service.js";
import { costCurrencySchema } from "../schemas/portfolio.schema.js";
import type { z } from "zod";
import { Router } from "express";
import crypto from "node:crypto";
import { eq, sql, and, inArray } from "drizzle-orm";
import { requireAuth } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { syncUploadSchema } from "../schemas/sync.schema.js";
import { db } from "../db/index.js";
import { portfolios, portfolioStocks, stockPrices, portfolioSnapshots, portfolioStockSnapshots } from "../db/schema.js";
import { ERR } from "../constants/errors.js";
import { getUserId } from "../utils/request.js";
import { getHistoryData } from "../services/snapshot.service.js";
import { manualAssets } from "../db/schema.js";
import { getManualAssets, lockAssetWrites, writeManualAsset } from "../services/wealth.service.js";

export const syncRoutes = Router();
syncRoutes.use(requireAuth);

// Upload local data to server
syncRoutes.post("/upload", validate(syncUploadSchema), async (req, res, next) => {
  try {
    const createdCount = await db.transaction(async (tx) => {
      await lockDomainWrites(tx);
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('folioma_history_write'))`);
      const nextId = async (table: string): Promise<number> => {
        const result = await tx.execute<{ next_id: number }>(sql`SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM ${sql.identifier(table)}`);
        return result.rows[0].next_id;
      };
      const uid = getUserId(req);
      const strategy = (req.query.strategy as string) ?? "replace";

      const payload = req.body as z.infer<typeof syncUploadSchema>;
      const existingPortfolios = await tx.query.portfolios.findMany({ where: eq(portfolios.userId, uid), with: { stocks: true } });
      const incoming = payload.portfolios;
      if (req.user!.tier === "free" && (strategy === "replace" ? 0 : existingPortfolios.length) + incoming.length > 1) {
        res.status(403).json({ error: ERR.PREMIUM_REQUIRED });
        return;
      }
      const priorStocks = new Map(existingPortfolios.flatMap((pf) => pf.stocks.map((stock) => [stock.id, stock] as const)));
      for (const pf of payload.portfolios) for (const stock of pf.stocks) {
        const samePortfolio = existingPortfolios.find((existing) => existing.name === pf.name);
        const matches = samePortfolio?.stocks.filter((existing) => existing.code === stock.code && (existing.assetType ?? "stock") === (stock.assetType ?? "stock")) ?? [];
        const prior = priorStocks.get(stock.id) ?? (matches.length === 1 ? matches[0] : undefined);
        if (prior && prior.code === stock.code && stock.costBasisCurrency === undefined) {
          if (prior.costBasisCurrency !== "EUR" && stock.costBasis !== prior.costBasis) {
            res.status(409).json({ error: "Précisez la devise des prix de revient avant la synchronisation." });
            return;
          }
          stock.costBasisCurrency = costCurrencySchema.parse(prior.costBasisCurrency);
        }
      }
      if (strategy === "replace" && existingPortfolios.length) {
        const corrected = await tx.select().from(portfolioSnapshots).where(and(inArray(portfolioSnapshots.portfolioId, existingPortfolios.map((pf) => pf.id)), eq(portfolioSnapshots.calculationVersion, 2)));
        const correctedStocks = await tx.select().from(portfolioStockSnapshots).where(and(inArray(portfolioStockSnapshots.portfolioId, existingPortfolios.map((pf) => pf.id)), eq(portfolioStockSnapshots.calculationVersion, 2)));
        for (const row of corrected) {
          const name = existingPortfolios.find((pf) => pf.id === row.portfolioId)!.name;
          const index = payload.portfolios.findIndex((pf) => pf.name === name);
          const incomingHistory = payload.history?.[name] ?? payload.history?.[String(index)];
          const day = incomingHistory?.dates.indexOf(row.date) ?? -1;
          if (!incomingHistory || day < 0 || incomingHistory.portfolio[day]?.calculationVersion !== 2 || correctedStocks.filter((stock) => stock.portfolioId === row.portfolioId && stock.date === row.date).some((stock) => incomingHistory.stocks[stock.portfolioStockId]?.[day]?.calculationVersion !== 2 || !incoming[index]?.stocks.some((holding) => holding.id === stock.portfolioStockId))) {
            res.status(409).json({ error: "Cette synchronisation remplacerait un historique corrigé. Mettez à jour l’application et récupérez les données du serveur." });
            return;
          }
        }
      }

      if (strategy === "replace") {
        // Cascade delete handles stocks + snapshots
        await tx.delete(portfolios).where(eq(portfolios.userId, uid));
      }

      // Create portfolios
      const portfolioMapByName = new Map<string, number>(); // name -> new postgres id
      for (let i = 0; i < incoming.length; i++) {
        const pf = incoming[i];
        const pfId = await allocateId(tx, "portfolios");
        const [created] = await tx
          .insert(portfolios)
          .values({
            id: pfId,
            userId: uid,
            name: pf.name,
            isActive: pf.isActive,
          })
          .returning({ id: portfolios.id });

        portfolioMapByName.set(pf.name, created.id);

        // Insert stocks for this portfolio
        if (pf.stocks.length > 0) {
          await tx.insert(portfolioStocks).values(
            pf.stocks.map((s) => ({
              id: s.id || crypto.randomUUID(),
              portfolioId: created.id,
              code: s.code,
              shares: s.shares,
              costBasis: s.costBasis,
              costBasisCurrency: s.costBasisCurrency ?? "EUR",
              assetType: s.assetType,
            })),
          );
        }
      }

      // Import history if provided (decompose HistoryData into normalized rows)
      if (payload.history) {
        const historyData = payload.history!;
        for (const [key, h] of Object.entries(historyData)) {
          const pgId = portfolioMapByName.get(key) ?? portfolioMapByName.get(incoming[parseInt(key)]?.name);
          if (!pgId) continue;

          const hist = h;

          // Build stockId -> code mapping from the stocks we just inserted
          const pfStocks = await tx
            .select()
            .from(portfolioStocks)
            .where(eq(portfolioStocks.portfolioId, pgId));
          const idToCode = new Map(pfStocks.map((s) => [s.id, s.code]));

          for (let i = 0; i < hist.dates.length; i++) {
            const date = hist.dates[i];

            // Upsert stock-level data
            for (const [stockId, snapshots] of Object.entries(hist.stocks)) {
              const snap = snapshots[i];
              if (!snap) continue;
              const code = idToCode.get(stockId);
              if (!code) continue;

              // Upsert stock_prices
              const spId = await nextId("stock_prices");
              await tx
                .insert(stockPrices)
                .values({
                  id: spId,
                  code,
                  date,
                  price: snap.p,
                  calculationVersion: snap.calculationVersion ?? 1,
                  name: hist.names[stockId] ?? code,
                })
                .onConflictDoUpdate({
                  target: [stockPrices.code, stockPrices.date],
                  set: { price: snap.p, name: hist.names[stockId] ?? code, calculationVersion: snap.calculationVersion ?? 1 },
                  setWhere: sql`${stockPrices.calculationVersion} <= ${snap.calculationVersion ?? 1}`,
                });

              // Insert portfolio_stock_snapshots
              const pssId = await nextId("portfolio_stock_snapshots");
              await tx
                .insert(portfolioStockSnapshots)
                .values({
                  id: pssId,
                  portfolioId: pgId,
                  portfolioStockId: stockId,
                  code,
                  date,
                  value: snap.v,
                  gainPct: snap.g,
                  calculationVersion: snap.calculationVersion ?? 1,
                })
                .onConflictDoUpdate({
                  target: [portfolioStockSnapshots.portfolioStockId, portfolioStockSnapshots.date],
                  set: { value: snap.v, gainPct: snap.g, calculationVersion: snap.calculationVersion ?? 1 },
                });
            }

            // Upsert portfolio_snapshots
            const pfSnap = hist.portfolio[i];
            if (pfSnap) {
              const psId = await nextId("portfolio_snapshots");
              await tx
                .insert(portfolioSnapshots)
                .values({
                  id: psId,
                  portfolioId: pgId,
                  date,
                  totalValue: pfSnap.totalValue,
                  totalCost: pfSnap.totalCost,
                  gainLossPct: pfSnap.gainLossPercent,
                    calculationVersion: pfSnap.calculationVersion ?? 1,
                })
                .onConflictDoUpdate({
                  target: [portfolioSnapshots.portfolioId, portfolioSnapshots.date],
                  set: {
                    totalValue: pfSnap.totalValue,
                    totalCost: pfSnap.totalCost,
                    gainLossPct: pfSnap.gainLossPercent,
                    calculationVersion: pfSnap.calculationVersion ?? 1,
                  },
                });
            }
          }
        }
      }

      if (payload.manualAssets !== undefined) {
        await lockAssetWrites(tx);
        if (strategy === "replace") await tx.delete(manualAssets).where(eq(manualAssets.userId, uid));
        for (const asset of payload.manualAssets) await writeManualAsset(tx, uid, asset);
      }
      if (incoming.some(p => p.stocks.length > 0)) await recordActivation(tx, getUserId(req));
      return incoming.length;
    });
    if (createdCount !== undefined) res.json({ ok: true, portfoliosCreated: createdCount });
  } catch (err) {
    next(err);
  }
});

// Download all user data
syncRoutes.get("/download", async (req, res, next) => {
  try {
    const uid = getUserId(req);

    const userPortfolios = await db.query.portfolios.findMany({
      where: eq(portfolios.userId, uid),
      with: { stocks: true },
    });

    // Reconstruct history for each portfolio
    const history: Record<string, Awaited<ReturnType<typeof getHistoryData>>> = {};
    for (const pf of userPortfolios) {
      history[pf.id.toString()] = await getHistoryData(pf.id);
    }

    const result = {
      manualAssets: await getManualAssets(uid),
      portfolios: userPortfolios.map((pf) => ({
        id: pf.id,
        name: pf.name,
        isActive: pf.isActive,
        stocks: pf.stocks,
      })),
      history,
    };

    res.json(result);
  } catch (err) {
    next(err);
  }
});
