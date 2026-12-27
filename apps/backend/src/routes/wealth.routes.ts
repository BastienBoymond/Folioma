import { mutateDomain } from "../services/domain-write.service.js";
import { Router } from "express";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middleware/auth.middleware.js";
import { getUserId } from "../utils/request.js";
import { db } from "../db/index.js";
import { portfolios } from "../db/schema.js";
import { getManualAssets } from "../services/wealth.service.js";
import type { WealthData } from "@folioma/shared-types";

export const wealthRoutes = Router();
wealthRoutes.use(requireAuth);
wealthRoutes.get("/", async (req, res, next) => {
  try {
    const userId = getUserId(req);
    const [owned, assets] = await Promise.all([
      db.query.portfolios.findMany({ where: eq(portfolios.userId, userId), with: { stocks: true } }), getManualAssets(userId),
    ]);
    const data: WealthData = { manualAssets: assets, portfolios: owned.map(portfolio => ({
      id: String(portfolio.id), name: portfolio.name,
      stocks: portfolio.stocks.map(stock => ({ id: stock.id, code: stock.code, shares: stock.shares,
        costBasis: stock.costBasis, costBasisCurrency: stock.costBasisCurrency, assetType: stock.assetType === "crypto" ? "crypto" : "stock" })),
    })) };
    res.json(data);
  } catch (error) { next(error); }
});
wealthRoutes.post("/assets", async (req, res, next) => {
  try { const result = await mutateDomain(getUserId(req), "create_manual_asset", req.body); res.status(result.status).json(result.body); }
  catch (error) { next(error); }
});
wealthRoutes.patch("/assets/:id", async (req, res, next) => {
  try { const result = await mutateDomain(getUserId(req), "update_manual_asset", { assetId: req.params.id, changes: req.body }); res.status(result.status).json(result.body); }
  catch (error) { next(error); }
});
wealthRoutes.delete("/assets/:id", async (req, res, next) => {
  try { const result = await mutateDomain(getUserId(req), "delete_manual_asset", { assetId: req.params.id }); res.status(result.status).json(result.body); }
  catch (error) { next(error); }
});
