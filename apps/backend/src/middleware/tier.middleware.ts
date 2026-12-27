import type { Request, Response, NextFunction } from "express";
import { hasPremiumAccess } from "../services/premium-access.service.js";

export function requirePaid(req: Request, res: Response, next: NextFunction): void {
  if (!hasPremiumAccess(req.user?.tier)) {
    res.status(403).json({ error: "Abonnement premium requis" });
    return;
  }
  next();
}
