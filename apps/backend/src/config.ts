import { z } from "zod";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { config as loadEnvironment } from "dotenv";

// src/config.ts and dist/config.js both resolve the backend's own .env.
const backendEnv = fileURLToPath(new URL("../.env", import.meta.url));
loadEnvironment({
  path: process.env.DOTENV_CONFIG_PATH ?? (existsSync(backendEnv) ? backendEnv : undefined),
});

const envSchema = z.object({
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().default("postgresql://folioma:changeme@localhost:5432/folioma"),
  JWT_SECRET: z.string().min(1),
  JWT_EXPIRES_IN: z.string().default("7d"),
  GOOGLE_CLIENT_IDS: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(",").map((s) => s.trim()) : [])),
  // Off: every account gets every feature and Stripe is never called.
  BILLING_ENABLED: z.enum(["true", "false"]).default("false").transform(v => v === "true"),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  STRIPE_PRICE_ID: z.string().optional(),
  FRONTEND_URL: z.string().default("http://localhost:3100"),
  SITE_URL: z.string().default("http://localhost:3100"),
  CORS_ORIGIN: z.string().default("*"),
  ANTHROPIC_API_KEY: z.string().optional(),
  ANALYTICS_ENABLED: z.enum(["true", "false"]).default("false").transform(v => v === "true"),
  ANALYTICS_ORIGINS: z.string().default("http://localhost:3100"),
  FOLIOMA_META_ENABLED: z.enum(["true", "false"]).default("false").transform(v => v === "true"),
  META_PIXEL_ID: z.string().optional(),
  META_ACCESS_TOKEN: z.string().optional(),
  META_API_VERSION: z.string().regex(/^v[0-9]+\.[0-9]+$/).default("v23.0"),
  META_TEST_EVENT_CODE: z.string().optional(),
  ADMIN_EMAILS: z.string().optional(),
  INTEGRATIONS_ORIGIN: z.string().url().default("http://localhost:3000").transform(value => value.replace(/\/$/, "")).refine(value => new URL(value).origin === value, "INTEGRATIONS_ORIGIN doit être une origine sans chemin."),
  OAUTH_JWKS: z.string().optional(),
  OAUTH_COOKIE_KEYS: z.string().optional(),
}).superRefine((env, ctx) => {
  const required = [
    ...(env.BILLING_ENABLED ? ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"] as const : []),
    ...(env.FOLIOMA_META_ENABLED ? ["META_PIXEL_ID"] as const : []),
  ];
  for (const key of required)
    if (!env[key]) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key], message: `${key} est requis avec cette configuration.` });
});

export const config = envSchema.parse(process.env);
export type Config = z.infer<typeof envSchema>;
