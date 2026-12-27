import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requireAdmin } from "../middleware/admin.middleware.js";
import {
  getAdminUser,
  listAdminUsers,
} from "../services/admin-users.service.js";

const querySchema = z.object({
  q: z.string().trim().max(255).default(""),
  tier: z.enum(["all", "free", "paid"]).default("all"),
  assets: z.enum(["all", "with", "without"]).default("all"),
  page: z.coerce.number().int().min(1).max(1000000).default(1),
});
const idSchema = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(z.number().int().max(2147483647));

export const adminUsersRoutes = Router();
adminUsersRoutes.use((_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});
adminUsersRoutes.use(requireAuth, requireAdmin);
adminUsersRoutes.get("/", async (req, res, next) => {
  try {
    res.json(await listAdminUsers(querySchema.parse(req.query)));
  } catch (error) {
    next(error);
  }
});
adminUsersRoutes.get("/:id", async (req, res, next) => {
  try {
    const detail = await getAdminUser(idSchema.parse(req.params.id));
    if (!detail) {
      res.status(404).json({ error: "Utilisateur introuvable." });
      return;
    }
    res.json(detail);
  } catch (error) {
    next(error);
  }
});
