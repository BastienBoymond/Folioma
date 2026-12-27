import { z } from "zod";
import { SUPPORTED_CURRENCIES } from "@folioma/core";

export const manualAssetKindSchema = z.enum(["livret_a", "ldds", "lep", "pel", "savings", "cash", "life_insurance", "retirement", "property", "other"]);
export const manualAssetInputSchema = z.object({
  name: z.string().trim().min(1).max(100),
  kind: manualAssetKindSchema,
  value: z.number().finite().min(0).max(Number.MAX_SAFE_INTEGER),
  currency: z.enum(SUPPORTED_CURRENCIES),
});
export const manualAssetSyncSchema = manualAssetInputSchema.extend({
  id: z.string().uuid(), updatedAt: z.string().datetime(),
});
export const manualAssetPatchSchema = manualAssetInputSchema.partial().refine(value => Object.keys(value).length > 0, "Indiquez les modifications à enregistrer.");
