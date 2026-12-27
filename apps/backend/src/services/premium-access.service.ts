import { config } from "../config.js";

export function hasPremiumAccess(tier: string | null | undefined): boolean {
  return !config.BILLING_ENABLED || tier === "paid";
}

export function effectiveTier(tier: string | null | undefined): "free" | "paid" {
  return hasPremiumAccess(tier) ? "paid" : "free";
}
