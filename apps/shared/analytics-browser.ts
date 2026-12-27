import {
  analyticsPage,
  anonymousAnalyticsPage,
  campaignAttribution,
  currentAttribution,
} from "@folioma/core";
import { createAnalyticsClient } from "@folioma/api-client";
import type {
  AnalyticsConsent,
  AnalyticsContext,
  AnalyticsCtaLabel,
  AnalyticsEventName,
  AnalyticsSurface,
  CampaignAttribution,
} from "@folioma/shared-types";

type Options = {
  enabled: boolean;
  marketingEnabled: boolean;
  apiUrl: string;
  surface: AnalyticsSurface;
  pixelId: string;
  accessToken?: () => Promise<string | undefined>;
  isAdmin?: () => Promise<boolean>;
};
type Pixel = ((...args: unknown[]) => void) & {
  queue: unknown[][];
  loaded: boolean;
  version: string;
  callMethod?: (...args: unknown[]) => void;
  push?: Pixel;
};
declare global {
  interface Window {
    fbq?: Pixel;
    _fbq?: Pixel;
  }
}
let options: Options | undefined;
let client: ReturnType<typeof createAnalyticsClient> | undefined;
let lastPage: string | undefined;
let lastView: string | undefined;
let lastPixelPage: string | undefined;
let lastCountedPage: string | undefined;
let landingUrl = "";
let landingReferrer = "";
let initialized = false;
let pendingChoice = false;
const CONSENT = "folioma_consent";
const ATTRIBUTION = "folioma_attribution";
const SESSION = "folioma_visit";
const PENDING = "folioma_consent_pending";

function cookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const raw = document.cookie
    .split("; ")
    .find((v) => v.startsWith(name + "="))
    ?.slice(name.length + 1);
  try {
    return raw ? decodeURIComponent(raw) : undefined;
  } catch {
    return undefined;
  }
}
function read<T>(name: string): T | undefined {
  try {
    const raw = cookie(name);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}
function write(name: string, value: unknown, seconds: number): void {
  const domain = /(^|\.)folioma\.com$/.test(location.hostname)
    ? "; Domain=folioma.com"
    : "";
  document.cookie = `${name}=${encodeURIComponent(JSON.stringify(value))}; Path=/; Max-Age=${Math.max(0, Math.floor(seconds))}; SameSite=Lax${domain}${location.protocol === "https:" ? "; Secure" : ""}`;
}
function remove(name: string): void {
  write(name, "", 0);
  document.cookie = `${name}=; Path=/; Max-Age=0`;
  if (/(^|\.)folioma\.com$/.test(location.hostname))
    document.cookie = `${name}=; Domain=.folioma.com; Path=/; Max-Age=0`;
}
export function hasPendingConsent(): boolean {
  return !!cookie(PENDING);
}
export function analyticsConsent(): AnalyticsConsent | undefined {
  const value = read<AnalyticsConsent>(CONSENT);
  return value &&
    typeof value.token === "string" &&
    typeof value.analytics === "boolean" &&
    typeof value.marketing === "boolean" &&
    Date.parse(value.expiresAt) > Date.now()
    ? value
    : undefined;
}
function rememberCampaign(): void {
  if (!analyticsConsent()?.analytics || !landingUrl) return;
  const prior = read<CampaignAttribution>(ATTRIBUTION);
  const next = campaignAttribution(landingUrl, landingReferrer, prior);
  if (!next) {
    remove(ATTRIBUTION);
    return;
  }
  // Keep the cross-subdomain cookie within browser limits even with non-ASCII campaign names.
  const compact =
    encodeURIComponent(JSON.stringify(next)).length > 3300
      ? {
          source: next.source,
          landingPage: next.landingPage,
          campaignId: next.campaignId,
          adsetId: next.adsetId,
          adId: next.adId,
          capturedAt: next.capturedAt,
        }
      : next;
  write(
    ATTRIBUTION,
    compact,
    Math.max(
      0,
      (Date.parse(next.capturedAt) + 7 * 86400000 - Date.now()) / 1000,
    ),
  );
}
function rememberMetaClick(): void {
  if (
    !options?.marketingEnabled ||
    !analyticsConsent()?.marketing ||
    !landingUrl
  )
    return;
  const click = new URL(landingUrl).searchParams.get("fbclid");
  if (click && /^[A-Za-z0-9_\-.]{1,450}$/.test(click)) {
    const value = `fb.1.${Date.now()}.${click}`;
    const domain = /(^|\.)folioma\.com$/.test(location.hostname)
      ? "; Domain=folioma.com"
      : "";
    document.cookie = `_fbc=${value}; Path=/; Max-Age=7776000; SameSite=Lax${domain}${location.protocol === "https:" ? "; Secure" : ""}`;
  }
}
export function getAnalyticsContext(): AnalyticsContext | undefined {
  if (!options?.enabled || pendingChoice) return undefined;
  const consent = analyticsConsent();
  if (!consent) return undefined;
  const fbc =
    options.marketingEnabled && consent.marketing ? cookie("_fbc") : undefined;
  const fbp =
    options.marketingEnabled && consent.marketing ? cookie("_fbp") : undefined;
  return {
    consentToken: consent.token,
    ...(consent.analytics
      ? {
          attribution: currentAttribution(
            read<CampaignAttribution>(ATTRIBUTION),
          ),
        }
      : {}),
    ...(fbc && /^fb\.\d+\.\d+\.[A-Za-z0-9_\-.]{1,450}$/.test(fbc)
      ? { fbc }
      : {}),
    ...(fbp && /^fb\.\d+\.\d+\.\d+$/.test(fbp) ? { fbp } : {}),
  };
}
export function initializeAnalytics(value: Options): void {
  if (typeof window === "undefined") return;
  options = value;
  client = createAnalyticsClient(value.apiUrl, value.accessToken);
  if (!landingUrl) {
    landingUrl = location.href;
    landingReferrer = document.referrer;
  }
  if (!value.enabled || initialized) return;
  initialized = true;
  if (!value.marketingEnabled) {
    window.fbq?.("consent", "revoke");
    remove("_fbp");
    remove("_fbc");
  }
  const pending = read<{ analytics: boolean; marketing: boolean }>(PENDING);
  if (pending) {
    pendingChoice = true;
    void setAnalyticsConsent(pending.analytics, pending.marketing).catch(
      () => {},
    );
  } else {
    rememberCampaign();
    rememberMetaClick();
  }
}
export async function setAnalyticsConsent(
  analytics: boolean,
  marketing: boolean,
): Promise<void> {
  if (!client || !options?.enabled) return;
  marketing = options.marketingEnabled && marketing;
  const previous = analyticsConsent();
  // Revoke locally immediately, even if the server is temporarily unreachable.
  pendingChoice = true;
  write(PENDING, { analytics, marketing }, 183 * 86400);
  if (!marketing) {
    window.fbq?.("consent", "revoke");
    remove("_fbp");
    remove("_fbc");
    lastPixelPage = undefined;
  }
  if (!analytics) {
    remove(ATTRIBUTION);
    remove(SESSION);
  }
  if (previous)
    write(
      CONSENT,
      { ...previous, analytics: false, marketing: false },
      (Date.parse(previous.expiresAt) - Date.now()) / 1000,
    );
  try {
    const saved = await client.saveConsent({
      token: previous?.token,
      analytics,
      marketing,
    });
    write(CONSENT, saved, (Date.parse(saved.expiresAt) - Date.now()) / 1000);
    pendingChoice = false;
    remove(PENDING);
    rememberCampaign();
    rememberMetaClick();
    lastPage = undefined;
    lastView = undefined;
    window.dispatchEvent(new Event("folioma:consent"));
  } catch (error) {
    window.dispatchEvent(new Event("folioma:consent-error"));
    throw error;
  }
}
function session(): string {
  let value = read<{ id: string; touched: number }>(SESSION);
  if (
    !value ||
    typeof value.id !== "string" ||
    Date.now() - value.touched > 1800000
  )
    value = { id: crypto.randomUUID(), touched: Date.now() };
  value.touched = Date.now();
  write(SESSION, value, 1800);
  return value.id;
}
export async function countPageView(path: string, view?: string): Promise<void> {
  if (!options?.enabled || !client) return;
  const page = anonymousAnalyticsPage(path);
  if (!page) {
    lastCountedPage = undefined;
    return;
  }
  // Dashboard tabs share a URL. The tab is only used in memory to count screen changes.
  const key = `${options.surface}:${page}:${view ?? ""}`;
  if (lastCountedPage === key) return;
  lastCountedPage = key;
  try {
    await client.countPageView({ surface: options.surface, page });
  } catch {
    /* Counting must never interrupt navigation or replay uncertain requests. */
  }
}

export async function trackAnalytics(
  name: AnalyticsEventName,
  path: string,
  view?: string,
  label?: AnalyticsCtaLabel,
): Promise<void> {
  const page = analyticsPage(path);
  const consent = analyticsConsent();
  const context = getAnalyticsContext();
  if (
    !options?.enabled ||
    !client ||
    !page ||
    !context ||
    !consent?.analytics ||
    (await options.isAdmin?.())
  )
    return;
  const key = `${consent.token}:${page}:${view ?? ""}`;
  if (name === "page_view") {
    if (lastPage === key) return;
    lastPage = key;
    lastView = undefined;
  }
  if (name === "view_changed") {
    if (lastView === key) return;
    lastView = key;
  }
  try {
    await client.collect({
      ...context,
      eventId: crypto.randomUUID(),
      sessionId: session(),
      surface: options.surface,
      name,
      page,
      ...(view ? { view } : {}),
      ...(label ? { label } : {}),
    });
  } catch {
    /* Analytics must never interrupt navigation. */
  }
}
export function trackPublicPixel(path: string): void {
  if (
    !options?.enabled ||
    !options.marketingEnabled ||
    pendingChoice ||
    !analyticsConsent()?.marketing
  )
    return;
  const page = analyticsPage(path);
  if (
    !page ||
    (options.surface === "web" &&
      !["/login", "/register", "/pricing"].includes(page))
  ) {
    lastPixelPage = undefined;
    return;
  }
  // Authentication redirects and arbitrary query parameters must never reach Meta.
  if (
    [...new URL(location.href).searchParams.keys()].some(
      (key) =>
        !/^(utm_(source|medium|campaign|term|content)|campaign_id|adset_id|ad_id|fbclid)$/.test(
          key,
        ),
    )
  )
    return;
  if (lastPixelPage === page) return;
  if (!window.fbq) {
    const pixel: Pixel = Object.assign(
      (...args: unknown[]) => {
        if (pixel.callMethod) pixel.callMethod(...args);
        else pixel.queue.push(args);
      },
      { queue: [] as unknown[][], loaded: true, version: "2.0" },
    );
    pixel.push = pixel;
    window.fbq = pixel;
    window._fbq = pixel;
    pixel("set", "autoConfig", false, options.pixelId);
    pixel("init", options.pixelId);
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://connect.facebook.net/en_US/fbevents.js";
    script.id = "folioma-meta-pixel";
    document.head.appendChild(script);
  }
  window.fbq("consent", "grant");
  window.fbq("track", "PageView");
  lastPixelPage = page;
}
export function resetAnalyticsSession(): void {
  remove(SESSION);
  lastPage = undefined;
  lastView = undefined;
}
// TODO(platform): mobile instrumentation is explicitly deferred; native clients keep optional auth context unset.
