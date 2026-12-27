import { analyticsContextSchema } from "./analytics.schema.js";
import { z } from "zod";

export const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, "Mot de passe: 8 caractères minimum"),
  deviceLabel: z.string().max(50).optional(),
  analytics: analyticsContextSchema.optional(),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  deviceLabel: z.string().max(50).optional(),
  analytics: analyticsContextSchema.optional(),
});

export const googleAuthSchema = z.object({
  idToken: z.string().min(1),
  deviceLabel: z.string().max(50).optional(),
  analytics: analyticsContextSchema.optional(),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});
