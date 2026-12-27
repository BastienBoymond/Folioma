import { Router } from "express";
import rateLimit from "express-rate-limit";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { contributionPositions, contributionSettingsError } from "@folioma/core";
import type { ContributionPlanContext, ContributionPlanSettings, UserStock, RateState } from "@folioma/shared-types";
import { db } from "../db/index.js";
import { portfolios, portfolioStocks, users } from "../db/schema.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { hasPremiumAccess } from "../services/premium-access.service.js";
import { getUserId } from "../utils/request.js";
import { quotesService, getRates } from "../services/market-data.service.js";

const settingsSchema = z.object({ budget: z.number().finite().positive().max(1e9), fractionalShares: z.boolean(),
  targets: z.array(z.object({ key: z.string().min(1).max(60), percent: z.number().finite().min(0).max(100) }).strict()).min(1).max(500) }).strict();

const dependencies = {
  async paid(userId: number) { const [user] = await db.select({ tier: users.tier }).from(users).where(eq(users.id, userId)); return hasPremiumAccess(user?.tier); },
  async portfolio(userId: number, id: number) {
    const [portfolio] = await db.select({ id: portfolios.id, name: portfolios.name, settings: portfolios.contributionPlan }).from(portfolios).where(and(eq(portfolios.id, id), eq(portfolios.userId, userId)));
    if (!portfolio) return null;
    const rows = await db.select().from(portfolioStocks).where(eq(portfolioStocks.portfolioId, id));
    const holdings: UserStock[] = rows.map(row => ({ ...row, assetType: row.assetType === "crypto" ? "crypto" : "stock" }));
    return { ...portfolio, holdings };
  },
  quotes: quotesService.fetchQuotes,
  rates: getRates,
  async save(userId: number, id: number, settings: ContributionPlanSettings) {
    const updated = await db.update(portfolios).set({ contributionPlan: settings, updatedAt: new Date() }).where(and(eq(portfolios.id, id), eq(portfolios.userId, userId))).returning({ id: portfolios.id });
    return updated.length > 0;
  },
};

export function createContributionPlanRoutes(service = dependencies) {
  const router = Router();
  router.use((_req, res, next) => { res.setHeader("Cache-Control", "private, no-store"); next(); });
  router.use(requireAuth);
  router.use(rateLimit({ windowMs: 60_000, limit: 60, keyGenerator: req => req.user!.userId, standardHeaders: true, legacyHeaders: false,
    message: { error: "Trop de demandes. Réessayez dans une minute." } }));
  router.all("/:id", async (req, res, next) => {
    try {
      if (!["GET", "PUT"].includes(req.method)) { res.setHeader("Allow", "GET, PUT"); res.status(405).json({ error: "Méthode non prise en charge." }); return; }
      const userId = getUserId(req), id = Number(req.params.id);
      if (!await service.paid(userId)) { res.status(403).json({ error: "La préparation des versements nécessite Premium." }); return; }
      if (!/^[1-9]\d*$/.test(String(req.params.id)) || !Number.isSafeInteger(id) || id > 2147483647) { res.status(400).json({ error: "Portefeuille invalide." }); return; }
      const portfolio = await service.portfolio(userId, id);
      if (!portfolio) { res.status(404).json({ error: "Portefeuille introuvable." }); return; }
      if (req.method === "PUT") {
        const parsed = settingsSchema.safeParse(req.body);
        if (!parsed.success) { res.status(400).json({ error: "Paramètres du versement invalides." }); return; }
        const positions = contributionPositions(portfolio.holdings, [], { rates: { EUR: 1 }, status: "unavailable" });
        const error = contributionSettingsError(parsed.data, positions);
        if (error) { res.status(400).json({ error }); return; }
        if (!await service.save(userId, id, parsed.data)) { res.status(404).json({ error: "Portefeuille introuvable." }); return; }
        res.json(parsed.data); return;
      }
      const quotes = await service.quotes(portfolio.holdings);
      const foreign = quotes.some(quote => quote?.currency && quote.currency !== "EUR");
      let rates: RateState = { rates: { EUR: 1 }, status: "fresh" };
      if (foreign) {
        try { const fetched = await service.rates(); rates = { rates: fetched.rates, status: fetched.status ?? "fresh", updatedAt: fetched.updatedAt }; }
        catch { rates = { rates: { EUR: 1 }, status: "unavailable" }; }
      }
      const notices: string[] = [];
      if (rates.status === "stale") notices.push(`Taux de change anciens${rates.updatedAt ? ` : ${rates.updatedAt}` : ""}.`);
      if (rates.status === "unavailable") notices.push("Taux de change indisponibles : le calcul est suspendu.");
      const saved = settingsSchema.safeParse(portfolio.settings);
      if (portfolio.settings && !saved.success) notices.push("Les anciens paramètres n’ont pas pu être relus. Saisissez de nouveaux objectifs.");
      const positions = contributionPositions(portfolio.holdings, quotes, rates);
      if (saved.success && contributionSettingsError(saved.data, positions)) notices.push("La composition du portefeuille a changé. Vérifiez que vos objectifs totalisent 100 %.");
      const body: ContributionPlanContext = { portfolioName: portfolio.name, positions, settings: saved.success ? saved.data : null, notices };
      res.json(body);
    } catch (error) { next(error); }
  });
  return router;
}
