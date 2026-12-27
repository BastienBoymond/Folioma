import { initializeAnalytics } from "../../../shared/analytics-browser";
import { browserStorage } from "./storage";
export {
  countPageView,
  getAnalyticsContext,
  trackAnalytics,
  resetAnalyticsSession,
} from "../../../shared/analytics-browser";
export const analyticsEnabled =
  process.env.NEXT_PUBLIC_ANALYTICS_ENABLED === "true";
const metaPixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID ?? "";
export const metaEnabled = process.env.NEXT_PUBLIC_META_ENABLED === "true" && metaPixelId !== "";
export function initializeWebAnalytics(): void {
  initializeAnalytics({
    enabled: analyticsEnabled,
    marketingEnabled: metaEnabled,
    surface: "web",
    apiUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000/api",
    pixelId: metaPixelId,
    accessToken: async () => (await import("./api")).api.getAccessToken(),
    isAdmin: async () => !!(await browserStorage.get())?.user.isAdmin,
  });
}
if (typeof window !== "undefined") initializeWebAnalytics();
