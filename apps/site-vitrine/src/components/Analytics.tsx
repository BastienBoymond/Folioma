import { useEffect } from "react";
import { ANALYTICS_CTA_LABELS } from "@folioma/core";
import type { AnalyticsCtaLabel } from "@folioma/shared-types";
import {
  initializeAnalytics,
  countPageView,
  trackAnalytics,
  trackPublicPixel,
} from "../../../shared/analytics-browser";
import { AnalyticsConsentPanel } from "../../../shared/AnalyticsConsent";
import { APP_URL } from "../config";

const enabled = import.meta.env.VITE_ANALYTICS_ENABLED === "true";
const pixelId = import.meta.env.VITE_META_PIXEL_ID ?? "";
const marketingEnabled = import.meta.env.VITE_META_ENABLED === "true" && pixelId !== "";

function ctaLabel(value: string | undefined): AnalyticsCtaLabel | undefined {
  return value && (ANALYTICS_CTA_LABELS as readonly string[]).includes(value) ? (value as AnalyticsCtaLabel) : undefined;
}

export function Analytics({
  path,
  locale,
  triggerVariant = "floating",
}: {
  path: string;
  locale: "fr" | "en";
  triggerVariant?: "floating" | "inline" | "hidden";
}) {
  useEffect(() => {
    initializeAnalytics({
      enabled,
      marketingEnabled,
      surface: "site",
      apiUrl: import.meta.env.VITE_API_URL ?? "https://api.folioma.com/api",
      pixelId,
    });
    void countPageView(path);
    const track = () => {
      void trackAnalytics("page_view", path);
      trackPublicPixel(path);
    };
    const click = (event: MouseEvent) => {
      const anchor = event.target instanceof Element ? event.target.closest("a") : null;
      if (!anchor?.href || new URL(anchor.href).origin !== APP_URL) return;
      void trackAnalytics("app_clicked", path, undefined, ctaLabel(anchor.dataset.cta));
    };
    track();
    window.addEventListener("folioma:consent", track);
    document.addEventListener("click", click);
    return () => {
      window.removeEventListener("folioma:consent", track);
      document.removeEventListener("click", click);
    };
  }, [path]);
  return (
    <AnalyticsConsentPanel
      enabled={enabled}
      marketingEnabled={marketingEnabled}
      locale={locale}
      triggerVariant={triggerVariant}
    />
  );
}
