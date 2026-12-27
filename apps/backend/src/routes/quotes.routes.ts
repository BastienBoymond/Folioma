import { Router } from "express";
import { z } from "zod";
import { quotesService } from "../services/market-data.service.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { dayStartAtSchema } from "../schemas/quote.schema.js";

const fetchQuotesSchema = z.object({
  dayStartAt: dayStartAtSchema,
  stocks: z.array(
    z.object({
      code: z.string().min(1),
      assetType: z.enum(["stock", "crypto"]).nullish(),
    }),
  ),
});

export const quotesRoutes = Router();
quotesRoutes.use(requireAuth);

quotesRoutes.post("/", validate(fetchQuotesSchema), async (req, res, next) => {
  try {
    const result = await quotesService.fetchQuotes(req.body.stocks, req.body.dayStartAt);

    console.log(`[Quotes] ${result.filter(Boolean).length}/${result.length} quotes fetched`);
    res.json({ quotes: result });
  } catch (err) {
    next(err);
  }
});
