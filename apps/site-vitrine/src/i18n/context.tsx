import { MARKETING_ROUTES, marketingRoute, type MarketingPage } from "@folioma/core";
import { createContext, useContext } from "react";
import type { Locale, Translations } from "./types";
import { fr } from "./fr";
import { en } from "./en";

const translations: Record<Locale, Translations> = { fr, en };

const LocaleContext = createContext<{
  locale: Locale;
  t: Translations;
  switchLocalePath: (target: Locale) => string;
}>({
  locale: "fr",
  t: fr,
  switchLocalePath: () => "/fr",
});

export function LocaleProvider({
  locale,
  path,
  children,
}: {
  locale: Locale;
  path: string;
  children: React.ReactNode;
}) {
  const t = translations[locale];

  function switchLocalePath(target: Locale): string {
    return marketingRoute(path)?.[target] ?? `/${target}`;
  }

  return (
    <LocaleContext.Provider value={{ locale, t, switchLocalePath }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useT(): Translations {
  return useContext(LocaleContext).t;
}

export function useLocale() {
  const { locale, switchLocalePath } = useContext(LocaleContext);
  return { locale, switchLocalePath };
}

export function getLocaleFromPath(path: string): Locale {
  const seg = path.split("/")[1];
  if (seg === "en") return "en";
  return "fr";
}

/** Map a page key to its locale-specific slug */
export function localePath(locale: Locale, page: MarketingPage): string {
  return MARKETING_ROUTES.find((route) => route.page === page)![locale];
}
