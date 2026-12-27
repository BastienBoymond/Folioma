import { mutateDomain } from "../services/domain-write.service.js";
import { getUserId } from "../utils/request.js";
import { Router } from "express";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requirePortfolioOwnership } from "../middleware/ownership.middleware.js";
import { db } from "../db/index.js";
import { portfolioGoals } from "../db/schema.js";
import { ERR } from "../constants/errors.js";

export const goalsRoutes = Router();
goalsRoutes.use(requireAuth);

// Get goal for a portfolio
goalsRoutes.get("/:id", requirePortfolioOwnership(), async (req, res, next) => {
  try {
    const [goal] = await db
      .select()
      .from(portfolioGoals)
      .where(eq(portfolioGoals.portfolioId, req.portfolioId!))
      .limit(1);

    if (!goal) {
      res.status(404).json({ error: ERR.GOAL_NOT_FOUND });
      return;
    }
    res.json(goal);
  } catch (err) {
    next(err);
  }
});

goalsRoutes.put("/:id", async (req, res, next) => {
  try { const result = await mutateDomain(getUserId(req), "set_goal", { portfolioId: req.params.id, goal: req.body }); res.status(result.status).json(result.body); }
  catch (error) { next(error); }
});
goalsRoutes.delete("/:id", async (req, res, next) => {
  try { const result = await mutateDomain(getUserId(req), "delete_goal", { portfolioId: req.params.id }); res.status(result.status).json(result.body); }
  catch (error) { next(error); }
});
