import { Router } from "express";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requirePortfolioOwnership } from "../middleware/ownership.middleware.js";
import { db } from "../db/index.js";
import { portfolioStocks, stockPrices } from "../db/schema.js";
import {
  getDividendInfo,
  buildDividendCalendar,
  getPortfolioDividendDashboard,
} from "../services/dividend.service.js";

export const dividendRoutes = Router();

// Calendar and dashboard share authenticated portfolio loading.
dividendRoutes.get(
  ["/calendar/:portfolioId", "/dashboard/:portfolioId"],
  requireAuth,
  requirePortfolioOwnership("portfolioId"),
  async (req, res, next) => {
    try {
      const pid = req.portfolioId!;

      // Get all stocks in portfolio
      const stocks = await db
        .select()
        .from(portfolioStocks)
        .where(eq(portfolioStocks.portfolioId, pid));

      // Get stock names from stockPrices (most recent entry per code)
      const stockNames = new Map<string, string>();
      for (const s of stocks) {
        const priceRow = await db.query.stockPrices.findFirst({
          where: eq(stockPrices.code, s.code),
          orderBy: (t, { desc }) => [desc(t.date)],
        });
        if (priceRow) stockNames.set(s.code, priceRow.name);
      }

      const stocksWithNames = stocks.map((s) => ({
        code: s.code,
        shares: s.shares,
        assetType: s.assetType,
        name: stockNames.get(s.code) ?? s.code,
      }));

      const result = req.path.startsWith("/dashboard/")
        ? await getPortfolioDividendDashboard(stocksWithNames)
        : await buildDividendCalendar(stocksWithNames);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

// GET /api/dividends/:code — Public, no auth needed
dividendRoutes.get("/:code", async (req, res, next) => {
  try {
    const code = req.params.code as string;
    const name = (req.query.name as string) || code;
    const currentPrice = parseFloat(req.query.price as string) || 0;
    const priceCurrency = typeof req.query.priceCurrency === "string" ? req.query.priceCurrency : undefined;
    const info = await getDividendInfo(code, name, currentPrice, priceCurrency);
    res.json(info);
  } catch (err) {
    next(err);
  }
});
