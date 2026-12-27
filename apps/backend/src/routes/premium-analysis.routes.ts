import { Router } from "express";
import rateLimit from "express-rate-limit";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { PremiumAnalysisContext, UserStock } from "@folioma/shared-types";
import { db } from "../db/index.js";
import { portfolios, users } from "../db/schema.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { hasPremiumAccess } from "../services/premium-access.service.js";
import { getUserId } from "../utils/request.js";
import { quotesService, getRates } from "../services/market-data.service.js";
import { etfFeeService } from "../services/etf-fee.service.js";

export const premiumAnalysisDependencies = {
  async paid(userId: number) { const [user] = await db.select({ tier: users.tier }).from(users).where(eq(users.id, userId)); return hasPremiumAccess(user?.tier); },
  async portfolios(userId: number) {
    const owned = await db.query.portfolios.findMany({ where: eq(portfolios.userId, userId), with: { stocks: true } });
    return owned.map(portfolio => ({ id: String(portfolio.id), name: portfolio.name,
      holdings: portfolio.stocks.map((stock): UserStock => ({ id: stock.id, code: stock.code, shares: stock.shares, costBasis: stock.costBasis, costBasisCurrency: stock.costBasisCurrency, assetType: stock.assetType === "crypto" ? "crypto" : "stock" })) }));
  },
  quotes: quotesService.fetchQuotes, rates: getRates, fees: etfFeeService.get,
};
const feeInput = z.object({ isins: z.array(z.string().trim().toUpperCase().regex(/^[A-Z]{2}[A-Z0-9]{9}\d$/)).max(50) }).strict();

export function createPremiumAnalysisRoutes(service = premiumAnalysisDependencies) {
  const router = Router();
  router.use((_req, res, next) => { res.setHeader("Cache-Control", "private, no-store"); next(); });
  router.use(requireAuth);
  router.use(rateLimit({ windowMs: 60000, limit: 60, keyGenerator: req => req.user!.userId, standardHeaders: true, legacyHeaders: false, message: { error: "Trop de demandes. Réessayez dans une minute." } }));
  router.use(async (req, res, next) => {
    try { if (!await service.paid(getUserId(req))) { res.status(403).json({ error: "Ces outils nécessitent un abonnement Premium." }); return; } next(); }
    catch (error) { next(error); }
  });
  router.get("/", async (req, res, next) => {
    try {
      const owned = await service.portfolios(getUserId(req));
      const holdings = owned.flatMap(portfolio => portfolio.holdings);
      const quotes = holdings.length ? await service.quotes(holdings) : [];
      let rates: PremiumAnalysisContext["rates"] = { rates: { EUR: 1 }, status: "fresh" };
      if (quotes.some(quote => quote?.currency && quote.currency !== "EUR")) {
        try { const fetched = await service.rates(); rates = { rates: fetched.rates, status: fetched.status ?? "fresh", updatedAt: fetched.updatedAt }; }
        catch { rates = { rates: { EUR: 1 }, status: "unavailable" }; }
      }
      let offset = 0;
      const data: PremiumAnalysisContext = { rates, portfolios: owned.map(portfolio => {
        const result = { ...portfolio, quotes: portfolio.holdings.map((_holding, index) => quotes[offset + index] ?? null) };
        offset += portfolio.holdings.length; return result;
      }) };
      res.json(data);
    } catch (error) { next(error); }
  });
  router.post("/fees", async (req, res, next) => {
    try {
      const input = feeInput.safeParse(req.body);
      if (!input.success) { res.status(400).json({ error: "Fournissez une liste de 50 ISIN au maximum." }); return; }
      res.json({ fees: await service.fees(input.data.isins) });
    } catch (error) { next(error); }
  });
  return router;
}
