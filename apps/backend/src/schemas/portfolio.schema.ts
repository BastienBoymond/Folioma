import { z } from "zod";
import { SUPPORTED_CURRENCIES } from "@folioma/core";

export const costCurrencySchema = z.enum([...SUPPORTED_CURRENCIES, "GBX"]);

export const createPortfolioSchema = z.object({
  name: z.string().trim().min(1).max(100),
});

export const renamePortfolioSchema = z.object({
  name: z.string().trim().min(1).max(100),
});

export const addStockSchema = z.object({
  code: z.string().trim().min(1).max(50),
  shares: z.number().finite().positive().max(Number.MAX_SAFE_INTEGER),
  costBasis: z.number().finite().nonnegative().max(Number.MAX_SAFE_INTEGER),
  costBasisCurrency: costCurrencySchema.optional(),
  assetType: z.enum(["stock", "crypto"]).optional(),
});

export const updateStockSchema = z
  .object({
    shares: z.number().finite().positive().max(Number.MAX_SAFE_INTEGER).optional(),
    costBasis: z.number().finite().nonnegative().max(Number.MAX_SAFE_INTEGER).optional(),
    costBasisCurrency: costCurrencySchema.optional(),
  })
  .refine((data) => data.shares !== undefined || data.costBasis !== undefined || data.costBasisCurrency !== undefined, {
    message: "Au moins shares ou costBasis requis",
  });
