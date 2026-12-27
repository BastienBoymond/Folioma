import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { users } from "../db/schema.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { hasPremiumAccess } from "../services/premium-access.service.js";
import { etfCompositionService } from "../services/etf-composition.service.js";

const input = z.object({ isins: z.array(z.string().trim().toUpperCase().regex(/^[A-Z]{2}[A-Z0-9]{9}\d$/)).max(50), includeEstimates: z.boolean().optional().default(false) }).strict();
async function isPaid(userId: string) {
  const [user] = await db.select({ tier: users.tier }).from(users).where(eq(users.id, Number(userId))).limit(1);
  return hasPremiumAccess(user?.tier);
}

export function createEtfCompositionRoutes(service = etfCompositionService, checkPaid = isPaid) {
  const router = Router();
  router.use(requireAuth);
  router.use(rateLimit({ windowMs: 60_000, limit: 60, keyGenerator: req => req.user!.userId, standardHeaders: true, legacyHeaders: false,
    message: { error: "Trop de demandes d’analyse. Réessayez dans une minute." } }));
  router.post("/", async (req, res, next) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      if (!await checkPaid(req.user!.userId)) { res.status(403).json({ error: "Cette analyse nécessite un abonnement Premium." }); return; }
      const parsed = input.safeParse(req.body);
      if (!parsed.success) { res.status(400).json({ error: "Fournissez une liste de 50 ISIN au maximum." }); return; }
      res.json({ compositions: await service.get(parsed.data.isins, { includeEstimates: parsed.data.includeEstimates }) });
    } catch (error) { next(error); }
  });
  return router;
}
