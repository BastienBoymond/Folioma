import { z } from "zod";
import { ANALYTICS_CTA_LABELS, ANALYTICS_PAGES, ANALYTICS_VIEWS, ANONYMOUS_ANALYTICS_PAGES, ANALYTICS_LANDING_PAGES } from "@folioma/core";

const label = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .regex(/^[^\u0000-\u001f\u007f]*$/);
export const analyticsPageViewSchema = z.object({
  surface: z.enum(["site", "web"]),
  page: z.enum(ANONYMOUS_ANALYTICS_PAGES),
}).strict();
export const attributionSchema = z
  .object({
    source: label,
    landingPage: z.enum(ANALYTICS_LANDING_PAGES).optional(),
    medium: label.optional(),
    campaign: label.optional(),
    campaignId: label.optional(),
    adset: label.optional(),
    adsetId: label.optional(),
    ad: label.optional(),
    adId: label.optional(),
    capturedAt: z.string().datetime(),
  })
  .strict();
export const analyticsContextSchema = z
  .object({
    consentToken: z.string().max(1024),
    attribution: attributionSchema.optional(),
    fbc: z
      .string()
      .max(512)
      .regex(/^fb\.[0-9]+\.[0-9]+\.[A-Za-z0-9_\-.]+$/)
      .optional(),
    fbp: z
      .string()
      .max(128)
      .regex(/^fb\.[0-9]+\.[0-9]+\.[0-9]+$/)
      .optional(),
  })
  .strict();
export const consentSchema = z
  .object({
    token: z.string().max(1024).optional(),
    analytics: z.boolean(),
    marketing: z.boolean(),
  })
  .strict();
export const analyticsEventSchema = analyticsContextSchema
  .extend({
    eventId: z.string().uuid(),
    sessionId: z.string().uuid(),
    surface: z.enum(["site", "web"]),
    name: z.enum([
      "page_view",
      "view_changed",
      "app_clicked",
      "signup_started",
    ]),
    page: z.enum(ANALYTICS_PAGES),
    view: z.enum(ANALYTICS_VIEWS).optional(),
    label: z.enum(ANALYTICS_CTA_LABELS).optional(),
  })
  .strict()
  .refine(
    (v) => v.name !== "view_changed" || (v.page === "/dashboard" && !!v.view),
    "Onglet invalide.",
  )
  .refine(
    (v) => v.name === "app_clicked" || v.label === undefined,
    "Libellé invalide.",
  );
