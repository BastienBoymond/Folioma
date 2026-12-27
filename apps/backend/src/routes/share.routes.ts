import { Router } from "express";
import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { portfolios, portfolioStocks, sharedPortfolios } from "../db/schema.js";
import { getHistoryData } from "../services/snapshot.service.js";
import { fetchAndEnrichStocks } from "../services/enrichment.service.js";
import { ERR } from "../constants/errors.js";
import { dayStartAtSchema } from "../schemas/quote.schema.js";

export const shareRoutes = Router();

// Public: get shared portfolio data
shareRoutes.get("/:token", async (req, res, next) => {
  try {
    const { token } = req.params;
    const day = dayStartAtSchema.safeParse(req.query.dayStartAt);
    if (!day.success) { res.status(400).json({ error: "Début de journée invalide" }); return; }

    const [share] = await db
      .select()
      .from(sharedPortfolios)
      .where(eq(sharedPortfolios.id, token))
      .limit(1);

    if (!share) {
      res.status(404).json({ error: ERR.SHARE_NOT_FOUND });
      return;
    }

    if (share.expiresAt && new Date() > share.expiresAt) {
      res.status(410).json({ error: ERR.SHARE_EXPIRED });
      return;
    }

    const [portfolio] = await db
      .select({ name: portfolios.name })
      .from(portfolios)
      .where(eq(portfolios.id, share.portfolioId))
      .limit(1);

    if (!portfolio) {
      res.status(404).json({ error: ERR.SHARE_NOT_FOUND });
      return;
    }

    const stocks = await db
      .select()
      .from(portfolioStocks)
      .where(eq(portfolioStocks.portfolioId, share.portfolioId));

    const enrichedStocks = stocks.length > 0
      ? await fetchAndEnrichStocks(stocks, day.data)
      : [];

    const history = await getHistoryData(share.portfolioId);

    res.json({
      portfolioName: portfolio.name,
      sharedAt: share.createdAt,
      expiresAt: share.expiresAt,
      stocks: enrichedStocks,
      holdings: stocks,
      history,
    });
  } catch (err) {
    next(err);
  }
});
