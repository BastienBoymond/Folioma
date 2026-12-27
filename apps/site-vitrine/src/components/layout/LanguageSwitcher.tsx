import { useLocale } from "../../i18n/context";
import type { Locale } from "../../i18n/types";

export function LanguageSwitcher({ navigate, className = "" }: { navigate: (to: string) => void; className?: string }) {
  const { locale, switchLocalePath } = useLocale();
  return <div className={`lang-switcher ${className}`} role="group" aria-label="Langue / Language">
    {(["fr", "en"] as Locale[]).map((target) => <a key={target}
      className={`lang-switcher__btn ${locale === target ? "lang-switcher__btn--active" : ""}`}
      href={switchLocalePath(target)} hrefLang={target} lang={target}
      aria-label={target === "fr" ? "Français" : "English"} aria-current={locale === target ? "page" : undefined}
      onClick={(event) => {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault(); navigate(switchLocalePath(target));
      }}>{target.toUpperCase()}</a>)}
  </div>;
}
