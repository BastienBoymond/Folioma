import { Router } from "express";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requirePortfolioOwnership } from "../middleware/ownership.middleware.js";
import { db } from "../db/index.js";
import { contributionRecords, portfolioGoals } from "../db/schema.js";
import { z } from "zod";
import { allocateId, lockDomainWrites, ownedPortfolio } from "../services/domain-write.service.js";
import { getUserId } from "../utils/request.js";
const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const amountsSchema = z.object({ amountStocks: z.number().finite().nonnegative(), amountCrypto: z.number().finite().nonnegative() }).strict();

export const contributionsRoutes = Router();
contributionsRoutes.use(requireAuth);

// Get all contribution records for a portfolio
contributionsRoutes.get("/:id", requirePortfolioOwnership(), async (req, res, next) => {
  try {
    const records = await db
      .select()
      .from(contributionRecords)
      .where(eq(contributionRecords.portfolioId, req.portfolioId!));

    res.json(records);
  } catch (err) {
    next(err);
  }
});

// Manual overrides and automatic contributions use the same transaction lock.
contributionsRoutes.put("/:id/:yearMonth", requirePortfolioOwnership(), async (req, res, next) => {
  try {
    const yearMonth = monthSchema.parse(req.params.yearMonth);
    const { amountStocks, amountCrypto } = amountsSchema.parse(req.body);
    const result = await db.transaction(async tx => {
      await lockDomainWrites(tx);
      await ownedPortfolio(getUserId(req), req.portfolioId!, tx);
      const [goal] = await tx.select().from(portfolioGoals).where(eq(portfolioGoals.portfolioId, req.portfolioId!));
      const met = goal ? amountStocks + amountCrypto >= goal.monthlyContributionStocks + goal.monthlyContributionCrypto : false;
      const [existing] = await tx.select().from(contributionRecords).where(and(eq(contributionRecords.portfolioId, req.portfolioId!), eq(contributionRecords.yearMonth, yearMonth)));
      if (existing) {
        const [body] = await tx.update(contributionRecords).set({ amountStocks, amountCrypto, met, isManualOverride: true, dismissed: false, updatedAt: new Date() }).where(eq(contributionRecords.id, existing.id)).returning();
        return { status: 200, body };
      }
      const [body] = await tx.insert(contributionRecords).values({ id: await allocateId(tx, "contribution_records"), portfolioId: req.portfolioId!, yearMonth, amountStocks, amountCrypto, met, isManualOverride: true }).returning();
      return { status: 201, body };
    });
    res.status(result.status).json(result.body);
  } catch (error) { next(error); }
});

contributionsRoutes.delete("/:id/:yearMonth", requirePortfolioOwnership(), async (req, res, next) => {
  try {
    const yearMonth = monthSchema.parse(req.params.yearMonth);
    await db.transaction(async tx => {
      await lockDomainWrites(tx);
      await ownedPortfolio(getUserId(req), req.portfolioId!, tx);
      const [existing] = await tx.select().from(contributionRecords).where(and(eq(contributionRecords.portfolioId, req.portfolioId!), eq(contributionRecords.yearMonth, yearMonth)));
      if (existing) await tx.delete(contributionRecords).where(eq(contributionRecords.id, existing.id));
      else await tx.insert(contributionRecords).values({ id: await allocateId(tx, "contribution_records"), portfolioId: req.portfolioId!, yearMonth, amountStocks: 0, amountCrypto: 0, met: false, isManualOverride: false, dismissed: true });
    });
    res.status(204).end();
  } catch (error) { next(error); }
});
