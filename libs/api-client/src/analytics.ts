import type {
  AnalyticsConsent,
  AnalyticsConsentInput,
  AnalyticsEventInput,
  AnalyticsPageViewInput,
} from "@folioma/shared-types";

export function createAnalyticsClient(
  baseUrl: string,
  accessToken?: () => Promise<string | undefined>,
) {
  return {
    async countPageView(input: AnalyticsPageViewInput): Promise<void> {
      const response = await fetch(`${baseUrl}/analytics/page-views`, {
        method: "POST",
        keepalive: true,
        credentials: "omit",
        referrerPolicy: "no-referrer",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!response.ok) throw new Error("Comptage indisponible.");
    },
    async saveConsent(input: AnalyticsConsentInput): Promise<AnalyticsConsent> {
      const response = await fetch(`${baseUrl}/analytics/consent`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!response.ok)
        throw new Error("Impossible d’enregistrer vos préférences. Réessayez.");
      return response.json() as Promise<AnalyticsConsent>;
    },
    async collect(event: AnalyticsEventInput): Promise<void> {
      const token = await accessToken?.();
      const response = await fetch(`${baseUrl}/analytics/events`, {
        method: "POST",
        keepalive: true,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(event),
      });
      if (!response.ok) throw new Error("Collecte indisponible.");
    },
  };
}
