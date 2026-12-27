export type AnalyticsPeriod = 1 | 7 | 30 | 90;
export type AnalyticsSurface = "site" | "web";
export type AnalyticsEventName =
  | "page_view"
  | "view_changed"
  | "app_clicked"
  | "signup_started";
export type AnalyticsCtaLabel =
  | "nav"
  | "hero"
  | "demo"
  | "pricing_free"
  | "pricing_premium"
  | "final"
  | "sticky"
  | "drawer"
  | "footer"
  | "page_cta"
  | "login";

export interface CampaignAttribution {
  source: string;
  landingPage?: string;
  medium?: string;
  campaign?: string;
  campaignId?: string;
  adset?: string;
  adsetId?: string;
  ad?: string;
  adId?: string;
  capturedAt: string;
}
export interface AnalyticsConsent {
  token: string;
  analytics: boolean;
  marketing: boolean;
  expiresAt: string;
}
export interface AnalyticsConsentInput {
  token?: string;
  analytics: boolean;
  marketing: boolean;
}
export interface AnalyticsContext {
  consentToken: string;
  attribution?: CampaignAttribution;
  fbc?: string;
  fbp?: string;
}
export interface AnalyticsEventInput extends AnalyticsContext {
  eventId: string;
  sessionId: string;
  surface: AnalyticsSurface;
  name: AnalyticsEventName;
  page: string;
  view?: string;
  label?: AnalyticsCtaLabel;
}
export interface AnalyticsPageViewInput {
  surface: AnalyticsSurface;
  page: string;
}
export interface AnalyticsCount {
  label: string;
  count: number;
}
export interface AnalyticsCtaClick {
  label: string;
  clicks: number;
  arrivals: number;
  signups: number;
}
export type AiReferralSource = "chatgpt" | "claude" | "perplexity" | "gemini" | "copilot";
export interface AiAcquisitionRow {
  source: AiReferralSource;
  landingPage: string | null;
  visitors: number;
  signups: number;
  activations: number;
  firstPayments: number;
  matureSignups: number;
  activatedWithin7Days: number;
  paidWithin7Days: number;
}
export interface AnalyticsOverview {
  period: AnalyticsPeriod;
  startDate: string;
  endDate: string;
  trackingStartedAt: string;
  pageViewsStartedAt: string;
  totals: {
    pageViews: number;
    signups: number;
    visitors: number;
    activeUsers: number;
    premiumActive: number;
    newSubscriptions: number;
  };
  revenue: Array<{ currency: string; amount: number }>;
  daily: Array<{
    day: string;
    pageViews: number;
    signups: number;
    visitors: number;
    activeUsers: number;
  }>;
  pages: AnalyticsCount[];
  transitions: AnalyticsCount[];
  ctaClicks: AnalyticsCtaClick[];
  campaigns: Array<{
    source: string;
    campaign: string;
    adset: string;
    ad: string;
    visitors: number;
    signups: number;
    subscriptions: number;
  }>;
  aiAcquisition: AiAcquisitionRow[];
  activationFunnel: {
    visitors: number;
    signups: number;
    activated: number;
    mature: boolean;
  };
  premiumFunnel: { signups: number; paid: number; mature: boolean };
  retention: Array<{ day: 1 | 7; eligible: number; returned: number }>;
  meta: {
    enabled: boolean;
    configured: boolean;
    testMode: boolean;
    pending: number;
    accepted: number;
    failed: number;
    lastAcceptedAt: string | null;
  };
}
