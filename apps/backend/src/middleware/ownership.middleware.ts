import type { Request, Response, NextFunction } from "express";
import { eq, and } from "drizzle-orm";
import { db } from "../db/index.js";
import { portfolios } from "../db/schema.js";
import { ERR } from "../constants/errors.js";
import { getUserId } from "../utils/request.js";

declare global {
  namespace Express {
    interface Request {
      portfolioId?: number;
    }
  }
}

export function requirePortfolioOwnership(paramName = "id") {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const uid = getUserId(req);
    const pid = parseInt(req.params[paramName] as string);

    const [portfolio] = await db
      .select({ id: portfolios.id })
      .from(portfolios)
      .where(and(eq(portfolios.id, pid), eq(portfolios.userId, uid)))
      .limit(1);

    if (!portfolio) {
      res.status(404).json({ error: ERR.PORTFOLIO_NOT_FOUND });
      return;
    }

    req.portfolioId = portfolio.id;
    next();
  };
}
