import { Router } from "express";
import { z } from "zod";
import { validate } from "../middleware/validate.middleware.js";
import { getSectorsForIsins } from "../services/sector.service.js";

// Public like exchange-rates: mobile enriches locally while logged out, and
// that is exactly the path that needs sector labels.
export const sectorRoutes = Router();

const sectorsSchema = z.object({
  isins: z.array(z.string().min(1)).max(100),
});

sectorRoutes.post("/", validate(sectorsSchema), async (req, res, next) => {
  try {
    res.json({ sectors: await getSectorsForIsins(req.body.isins) });
  } catch (err) {
    next(err);
  }
});
