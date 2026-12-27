export const MARKETING_ROUTES = [
  { page: "home", fr: "/fr", en: "/en" },
  { page: "features", fr: "/fr/fonctionnalites", en: "/en/features" },
  { page: "faq", fr: "/fr/faq", en: "/en/faq" },
  { page: "guide", fr: "/fr/guide", en: "/en/guide" },
  { page: "privacy", fr: "/fr/confidentialite", en: "/en/privacy" },
  { page: "pea", fr: "/fr/suivi-portefeuille-pea-etf", en: "/en/pea-etf-portfolio-tracker" },
  { page: "import", fr: "/fr/import-portefeuille-pdf-csv", en: "/en/import-portfolio-pdf-csv" },
  { page: "assistants", fr: "/fr/portefeuille-chatgpt-claude", en: "/en/chatgpt-claude-portfolio" },
] as const;

export type MarketingPage = (typeof MARKETING_ROUTES)[number]["page"];
export const PUBLIC_SITE_PATHS = MARKETING_ROUTES.flatMap(({ fr, en }) => [fr, en]);

export function marketingRoute(path: string) {
  return MARKETING_ROUTES.find((route) => route.fr === path || route.en === path);
}
