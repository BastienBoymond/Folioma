import type { AiReferralSource, CampaignAttribution } from "@folioma/shared-types";
import { PUBLIC_SITE_PATHS } from "./marketing-routes.js";

export const AI_SOURCE_ALIASES: Readonly<Record<string, AiReferralSource>> = {
  chatgpt: "chatgpt", "chatgpt.com": "chatgpt", "chat.openai.com": "chatgpt",
  claude: "claude", "claude.ai": "claude",
  perplexity: "perplexity", "perplexity.ai": "perplexity",
  gemini: "gemini", "gemini.google.com": "gemini",
  copilot: "copilot", "copilot.microsoft.com": "copilot",
};
export function aiReferralSource(source: string): AiReferralSource | null {
  const key = source.trim().toLowerCase().replace(/^www\./, "");
  return Object.hasOwn(AI_SOURCE_ALIASES, key) ? AI_SOURCE_ALIASES[key] : null;
}
export const ANALYTICS_LANDING_PAGES = ["/login", "/register", "/pricing", ...PUBLIC_SITE_PATHS] as const;

export const ATTRIBUTION_WINDOW_MS = 7 * 86400000;
export const ANALYTICS_VIEWS = [
  "home",
  "portfolio",
  "treemap",
  "wealth",
  "history",
  "dividends",
  "allocation",
  "earn",
  "simulation",
  "import",
] as const;
export const ANALYTICS_PAGES = [
  "/login",
  "/register",
  "/pricing",
  "/dashboard",
  "/account",
  "/share",
  ...PUBLIC_SITE_PATHS,
] as const;
// Connection requests are counted only as an anonymous page, never as a journey event.
export const ANONYMOUS_ANALYTICS_PAGES = [...ANALYTICS_PAGES, "/connect"] as const;
export const ANALYTICS_CTA_LABELS = [
  "nav",
  "hero",
  "demo",
  "pricing_free",
  "pricing_premium",
  "final",
  "sticky",
  "drawer",
  "footer",
  "page_cta",
  "login",
] as const;

export function parisDay(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
export function analyticsPage(path: string): string | null {
  return allowedPage(path, ANALYTICS_PAGES);
}
export function anonymousAnalyticsPage(path: string): string | null {
  return allowedPage(path, ANONYMOUS_ANALYTICS_PAGES);
}
function allowedPage(path: string, pages: readonly string[]): string | null {
  const clean = path.split(/[?#]/)[0].replace(/\/$/, "") || "/";
  return pages.includes(clean) ? clean : null;
}
export function currentAttribution(
  value: CampaignAttribution | undefined,
  now = Date.now(),
): CampaignAttribution | undefined {
  if (!value) return undefined;
  const age = now - Date.parse(value.capturedAt);
  return Number.isFinite(age) && age >= 0 && age < ATTRIBUTION_WINDOW_MS
    ? value
    : undefined;
}
export function campaignAttribution(
  url: string,
  referrer: string,
  previous?: CampaignAttribution,
  now = Date.now(),
): CampaignAttribution | undefined {
  const page = new URL(url);
  const p = page.searchParams;
  // Only campaign labels are allowed. Never retain an arbitrary query string or referrer URL.
  const field = (key: string) =>
    p
      .get(key)
      ?.replace(/[\u0000-\u001f\u007f]/g, "")
      .slice(0, 160) || undefined;
  let source = field("utm_source");
  if (!source && p.has("fbclid")) source = "meta";
  if (!source && referrer) {
    try {
      const origin = new URL(referrer);
      const internal =
        origin.hostname === page.hostname ||
        /(^|\.)folioma\.com$/.test(origin.hostname);
      if (!internal) source = origin.hostname;
    } catch {
      /* An invalid referrer carries no attribution. */
    }
  }
  if (!source) return currentAttribution(previous, now);
  const landingPage = allowedPage(page.pathname, ANALYTICS_LANDING_PAGES);
  return {
    source,
    ...(landingPage ? { landingPage } : {}),
    medium: field("utm_medium"),
    campaign: field("utm_campaign"),
    campaignId: field("campaign_id"),
    adset: field("utm_term"),
    adsetId: field("adset_id"),
    ad: field("utm_content"),
    adId: field("ad_id"),
    capturedAt: new Date(now).toISOString(),
  };
}
