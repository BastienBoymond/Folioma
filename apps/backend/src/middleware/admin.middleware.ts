import type { RequestHandler } from "express";
import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { users } from "../db/schema.js";
import { isAnalyticsAdmin } from "../services/analytics.service.js";

/** Run after requireAuth; authorization always uses the current database email. */
export const requireAdmin: RequestHandler = async (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  try {
    const userId = Number(req.user?.userId);
    if (!Number.isInteger(userId) || userId <= 0 || userId > 2147483647) {
      res.status(401).json({ error: "Session invalide." });
      return;
    }
    const [user] = await db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!user || !isAnalyticsAdmin(user.email)) {
      res.status(403).json({ error: "Accès réservé aux administrateurs." });
      return;
    }
    next();
  } catch (error) {
    next(error);
  }
};
