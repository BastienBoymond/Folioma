import { getRates } from "../services/market-data.service.js";
import { Router } from "express";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requirePortfolioOwnership } from "../middleware/ownership.middleware.js";
import { db } from "../db/index.js";
import { portfolioStocks } from "../db/schema.js";
import { appendSnapshotToDB, getHistoryData } from "../services/snapshot.service.js";
import { fetchAndEnrichStocks, buildSnapshotData } from "../services/enrichment.service.js";
import { ERR } from "../constants/errors.js";
import { getUserId } from "../utils/request.js";

export const historyRoutes = Router();
historyRoutes.use(requireAuth);

// Get history for a portfolio
historyRoutes.get("/:portfolioId", requirePortfolioOwnership("portfolioId"), async (req, res, next) => {
  try {
    const pid = req.portfolioId!;
    const data = await getHistoryData(pid);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// Manual snapshot trigger
historyRoutes.post("/:portfolioId/snapshot", requirePortfolioOwnership("portfolioId"), async (req, res, next) => {
  try {
    const pid = req.portfolioId!;

    const stocks = await db
      .select()
      .from(portfolioStocks)
      .where(eq(portfolioStocks.portfolioId, pid));

    if (stocks.length === 0) {
      res.status(400).json({ error: ERR.PORTFOLIO_EMPTY });
      return;
    }

    const enriched = await fetchAndEnrichStocks(stocks);

    if (enriched.length !== stocks.length || enriched.some((stock) => stock.quoteStatus !== "fresh" || !Number.isFinite(stock.totalValueEur) || !Number.isFinite(stock.totalCostEur))) {
      res.status(503).json({ error: "Historique non enregistré : cours ou taux de change indisponibles ou anciens." });
      return;
    }

    const dateISO = new Date().toISOString().slice(0, 10);
    const fx = await getRates();
    if (fx.status !== "fresh") {
      res.status(503).json({ error: "Historique non enregistré : taux de change anciens." });
      return;
    }
    const { stockSnapshots, stockNames, portfolioSnap } = buildSnapshotData(enriched, fx.rates);

    const stockCodes: Record<string, string> = {};
    for (const s of stocks) stockCodes[s.id] = s.code;

    await appendSnapshotToDB(pid, dateISO, stockSnapshots, portfolioSnap, stockNames, stockCodes);

    res.json({ ok: true, date: dateISO });
  } catch (err) {
    next(err);
  }
});
