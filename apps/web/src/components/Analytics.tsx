"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import {
  analyticsEnabled,
  metaEnabled,
  initializeWebAnalytics,
  trackAnalytics,
} from "@/lib/analytics";
import { countPageView, trackPublicPixel } from "../../../shared/analytics-browser";
import { AnalyticsConsentPanel } from "../../../shared/AnalyticsConsent";

export function Analytics() {
  const path = usePathname();
  useEffect(() => {
    initializeWebAnalytics();
    // The dashboard counts its initial view and tab changes in one place.
    if (path !== "/dashboard") void countPageView(path);
    const track = () => {
      void trackAnalytics("page_view", path);
      trackPublicPixel(path);
    };
    track();
    window.addEventListener("folioma:consent", track);
    return () => window.removeEventListener("folioma:consent", track);
  }, [path]);
  if (path === "/account") return null;
  return (
    <AnalyticsConsentPanel
      enabled={analyticsEnabled}
      marketingEnabled={metaEnabled}
      triggerVariant="hidden"
    />
  );
}
