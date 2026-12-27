import { Router } from "express";
import type { RequestHandler } from "express";
import crypto from "node:crypto";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "../middleware/auth.middleware.js";
import { db } from "../db/index.js";
import { portfolios, portfolioStocks, sharedPortfolios } from "../db/schema.js";
import { ERR } from "../constants/errors.js";
import { getUserId } from "../utils/request.js";
import { requirePortfolioOwnership } from "../middleware/ownership.middleware.js";
import { config } from "../config.js";
import { mutateDomain, type MutationAction } from "../services/domain-write.service.js";

export const portfolioRoutes = Router();
portfolioRoutes.use(requireAuth);
portfolioRoutes.get("/", async (req, res, next) => {
  try { res.json(await db.select({ id: portfolios.id, name: portfolios.name, isActive: portfolios.isActive, createdAt: portfolios.createdAt }).from(portfolios).where(eq(portfolios.userId, getUserId(req)))); }
  catch (error) { next(error); }
});
const mutation = (action: MutationAction, input: (req: Parameters<RequestHandler>[0]) => unknown): RequestHandler => async (req, res, next) => {
  try { const result = await mutateDomain(getUserId(req), action, input(req)); res.status(result.status).json(result.body); }
  catch (error) { next(error); }
};
portfolioRoutes.post("/", mutation("create_portfolio", req => req.body));
portfolioRoutes.patch("/:id", mutation("rename_portfolio", req => ({ ...req.body, portfolioId: req.params.id })));
portfolioRoutes.delete("/:id", mutation("delete_portfolio", req => ({ portfolioId: req.params.id })));
portfolioRoutes.put("/:id/active", mutation("set_active_portfolio", req => ({ portfolioId: req.params.id })));
portfolioRoutes.get("/:id/stocks", requirePortfolioOwnership(), async (req, res, next) => {
  try { res.json(await db.select().from(portfolioStocks).where(eq(portfolioStocks.portfolioId, req.portfolioId!))); }
  catch (error) { next(error); }
});
portfolioRoutes.post("/:id/stocks", mutation("add_holding", req => ({ ...req.body, portfolioId: req.params.id })));
portfolioRoutes.patch("/:id/stocks/:stockId", mutation("update_holding", req => ({ portfolioId: req.params.id, holdingId: req.params.stockId, changes: req.body })));
portfolioRoutes.delete("/:id/stocks/:stockId", mutation("remove_holding", req => ({ portfolioId: req.params.id, holdingId: req.params.stockId })));

// List share links for a portfolio
portfolioRoutes.get("/:id/shares", requirePortfolioOwnership(), async (req, res, next) => {
  try {
    const shares = await db
      .select({
        id: sharedPortfolios.id,
        expiresAt: sharedPortfolios.expiresAt,
        createdAt: sharedPortfolios.createdAt,
      })
      .from(sharedPortfolios)
      .where(eq(sharedPortfolios.portfolioId, req.portfolioId!));

    res.json(shares);
  } catch (err) {
    next(err);
  }
});

// Create a share link
portfolioRoutes.post("/:id/shares", requirePortfolioOwnership(), async (req, res, next) => {
  try {
    const uid = getUserId(req);
    const { expiresAt } = req.body as { expiresAt?: string | null };

    const [share] = await db
      .insert(sharedPortfolios)
      .values({
        id: crypto.randomUUID(),
        portfolioId: req.portfolioId!,
        userId: uid,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
      })
      .returning();

    res.status(201).json({
      token: share.id,
      url: `${config.SITE_URL}/share?token=${share.id}`,
      expiresAt: share.expiresAt,
      createdAt: share.createdAt,
    });
  } catch (err) {
    next(err);
  }
});

// Revoke a share link
portfolioRoutes.delete("/:id/shares/:shareId", requirePortfolioOwnership(), async (req, res, next) => {
  try {
    const [deleted] = await db
      .delete(sharedPortfolios)
      .where(
        and(
          eq(sharedPortfolios.id, req.params.shareId as string),
          eq(sharedPortfolios.portfolioId, req.portfolioId!),
        ),
      )
      .returning({ id: sharedPortfolios.id });

    if (!deleted) {
      res.status(404).json({ error: ERR.SHARE_NOT_FOUND });
      return;
    }

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
