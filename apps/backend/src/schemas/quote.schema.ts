import { z } from "zod";
import { dayStart } from "@folioma/market-data";

export const dayStartAtSchema = z.string().datetime({ offset: true }).refine((value) => {
  try { dayStart(value, Date.now()); return true; } catch { return false; }
}, "Début de journée invalide").optional();
