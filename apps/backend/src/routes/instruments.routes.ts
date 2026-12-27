import { Router } from "express";
import rateLimit from "express-rate-limit";
import { requireAuth } from "../middleware/auth.middleware.js";
import { instrumentQuerySchema, instrumentSearch } from "../services/instrument-search.service.js";

export function createInstrumentsRoutes(service = instrumentSearch) {
  const router = Router();
  router.use(requireAuth);
  router.use(rateLimit({ windowMs: 60_000, limit: 60, keyGenerator: req => req.user!.userId, standardHeaders: true, legacyHeaders: false, message: { error: "Trop de recherches. Réessayez dans une minute." } }));
  router.get("/search", async (req, res) => {
    const parsed = instrumentQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Saisissez entre 2 et 100 caractères et choisissez Actions et ETF ou Crypto." });
      return;
    }
    try {
      res.json({ results: await service.search(parsed.data.query, parsed.data.assetType) });
    } catch (error: unknown) {
      console.warn("[Instruments] Search unavailable", error instanceof Error ? error.message : "provider");
      res.status(503).json({ error: "La recherche est momentanément indisponible. Vous pouvez saisir un code manuellement." });
    }
  });
  return router;
}

export const instrumentsRoutes = createInstrumentsRoutes();
