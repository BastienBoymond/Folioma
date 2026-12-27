import { costCurrencySchema } from "./portfolio.schema.js";
import { z } from "zod";
import { manualAssetSyncSchema } from "./wealth.schema.js";

const stockSchema = z.object({
  id: z.string(),
  code: z.string(),
  shares: z.number().finite().nonnegative(),
  costBasis: z.number().finite().nonnegative(),
  costBasisCurrency: costCurrencySchema.optional(),
  assetType: z.enum(["stock", "crypto"]).optional(),
});

const stockSnapshotSchema = z.object({
  calculationVersion: z.number().int().min(1).max(2).optional(),
  p: z.number(),
  v: z.number(),
  g: z.number(),
});

const portfolioSnapshotSchema = z.object({
  calculationVersion: z.number().int().min(1).max(2).optional(),
  totalValue: z.number(),
  totalCost: z.number(),
  gainLossPercent: z.number(),
});

const historyDataSchema = z.object({
  dates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  stocks: z.record(z.array(stockSnapshotSchema.nullable())),
  portfolio: z.array(portfolioSnapshotSchema),
  names: z.record(z.string()),
}).refine((history) => new Set(history.dates).size === history.dates.length && history.portfolio.length === history.dates.length && Object.values(history.stocks).every((entries) => entries.length === history.dates.length), "Historique incomplet");

export const syncUploadSchema = z.object({
  manualAssets: z.array(manualAssetSyncSchema).refine(assets => new Set(assets.map(asset => asset.id)).size === assets.length, "Identifiants d’actifs en double").optional(),
  portfolios: z.array(
    z.object({
      name: z.string(),
      isActive: z.boolean(),
      stocks: z.array(stockSchema),
    }),
  ),
  history: z.record(historyDataSchema).optional(),
}).refine(({ portfolios }) => {
  const ids = portfolios.flatMap((portfolio) => portfolio.stocks.map((stock) => stock.id).filter(Boolean));
  return new Set(ids).size === ids.length && new Set(portfolios.map((portfolio) => portfolio.name)).size === portfolios.length;
}, "Identifiants ou noms de portefeuilles en double");
