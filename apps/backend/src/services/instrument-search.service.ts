import { createInstrumentSearchService } from "@folioma/market-data";
import { z } from "zod";

export const instrumentQuerySchema = z.object({
  query: z.string().trim().min(2).max(100),
  assetType: z.enum(["stock", "crypto"]),
});
export const instrumentSearch = createInstrumentSearchService({
  timeoutMs: 5000,
});
