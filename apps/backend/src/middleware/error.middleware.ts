import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";

export function errorMiddleware(
  err: Error & { status?: number },
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof ZodError) { res.status(400).json({ error: "Paramètres invalides.", issues: err.issues.map(issue => ({ path: issue.path, message: issue.message })) }); return; }
  console.error("[API] request_failed", { status: err.status ?? 500, path: _req.route?.path ?? "unknown" });
  const status = err.status ?? 500;
  const message = err.status ? err.message : "Erreur interne du serveur";
  res.status(status).json({ error: message });
}
