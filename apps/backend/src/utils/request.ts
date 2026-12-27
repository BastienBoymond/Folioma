import type { Request } from "express";

export function getUserId(req: Request): number {
  return parseInt(req.user!.userId);
}
