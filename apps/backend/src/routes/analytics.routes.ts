import { Router, type RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { config } from "../config.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requireAdmin } from "../middleware/admin.middleware.js";
import {
  analyticsEventSchema,
  analyticsPageViewSchema,
  consentSchema,
} from "../schemas/analytics.schema.js";
import {
  collectAnalytics,
  countAnalyticsPageView,
  saveConsent,
  updateAnalyticsIdentity,
} from "../services/analytics.service.js";
import { analyticsOverview } from "../services/analytics-report.service.js";

const enabled: RequestHandler = (_req, res, next) => {
  if (!config.ANALYTICS_ENABLED) {
    res.status(503).json({ error: "Le suivi n’est pas encore activé." });
    return;
  }
  next();
};
export const analyticsRoutes = Router();
analyticsRoutes.use(enabled);
analyticsRoutes.use(
  rateLimit({
    windowMs: 60000,
    limit: 180,
    standardHeaders: true,
    legacyHeaders: false,
  }),
);
analyticsRoutes.use((req, res, next) => {
  const origin = req.get("origin");
  if (
    !origin ||
    !config.ANALYTICS_ORIGINS.split(",")
      .map((v) => v.trim())
      .includes(origin)
  ) {
    res.status(403).json({ error: "Origine non autorisée." });
    return;
  }
  next();
});
analyticsRoutes.post("/page-views", async (req, res, next) => {
  try {
    await countAnalyticsPageView(analyticsPageViewSchema.parse(req.body));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
analyticsRoutes.post("/consent", async (req, res, next) => {
  try {
    res.json(await saveConsent(consentSchema.parse(req.body)));
  } catch (err) {
    next(err);
  }
});
analyticsRoutes.post("/events", async (req, res, next) => {
  try {
    const event = analyticsEventSchema.parse(req.body);
    let userId: number | undefined;
    const header = req.get("authorization");
    if (header) {
      try {
        const value = jwt.verify(
          header.replace(/^Bearer /, ""),
          config.JWT_SECRET,
          { algorithms: ["HS256"] },
        );
        if (
          typeof value !== "string" &&
          typeof value.userId === "string" &&
          /^[1-9][0-9]*$/.test(value.userId)
        )
          userId = Number(value.userId);
        else throw new Error("invalid");
      } catch {
        res.status(401).json({ error: "Session invalide." });
        return;
      }
    }
    await collectAnalytics(event, userId);
    if (userId)
      await updateAnalyticsIdentity(userId, event, req.get("user-agent"));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export const adminAnalyticsRoutes = Router();
adminAnalyticsRoutes.use(requireAuth);
adminAnalyticsRoutes.use(requireAdmin);
adminAnalyticsRoutes.use(enabled);
adminAnalyticsRoutes.get("/", async (req, res, next) => {
  try {
    const period = z
      .enum(["1", "7", "30", "90"])
      .default("30")
      .parse(req.query.days);
    res.json(await analyticsOverview(Number(period) as 1 | 7 | 30 | 90));
  } catch (err) {
    next(err);
  }
});
