import { acquisitionGuides, ACQUISITION_GUIDE_IDS } from "../../data/acquisition-guides";
import type { MarketingPage } from "@folioma/core";
import type { MouseEvent, ReactNode } from "react";
import { useT, useLocale, localePath } from "../../i18n/context";
import { LOGIN_URL } from "../../config";
import { CtaLink } from "../ui/CtaLink";
import { LanguageSwitcher } from "./LanguageSwitcher";
import "./Footer.css";

interface Props {
  navigate: (to: string) => void;
  isHome: boolean;
  children?: ReactNode;
}

export function Footer({ navigate, isHome, children }: Props) {
  const year = import.meta.env.VITE_BUILD_YEAR;
  const t = useT();
  const { locale } = useLocale();
  const home = localePath(locale, "home");

  function go(event: MouseEvent<HTMLAnchorElement>, to: string) {
    event.preventDefault();
    navigate(to);
  }

  const page = (key: MarketingPage, label: string) => {
    const to = localePath(locale, key);
    return (
      <a key={key} href={to} onClick={(event) => go(event, to)}>
        {label}
      </a>
    );
  };
  const section = (id: string, label: string) => {
    const to = isHome ? `#${id}` : `${home}#${id}`;
    return (
      <a href={to} onClick={isHome ? undefined : (event) => go(event, to)}>
        {label}
      </a>
    );
  };

  return (
    <footer className="footer">
      <div className="container footer__grid">
        <div className="footer__brand">
          <a href={home} className="footer__logo" onClick={(event) => go(event, home)}>
            <img src="/logo-icon.png" width={28} height={28} alt="" />
            <span>Folioma</span>
          </a>
          <p>{t.footer.tagline}</p>
          <LanguageSwitcher navigate={navigate} />
        </div>
        <nav className="footer__links" aria-label={t.footer.product}>
          <h2>{t.footer.product}</h2>
          {page("features", t.footer.features)}
          {section("demo", t.footer.demo)}
          {section("pricing", t.footer.pricing)}
        </nav>
        <nav className="footer__links" aria-label={t.footer.resources}>
          <h2>{t.footer.resources}</h2>
          {page("guide", t.footer.guide)}
          {ACQUISITION_GUIDE_IDS.map((id) => page(id, acquisitionGuides[locale][id].title))}
          {page("faq", t.footer.faq)}
          {page("privacy", t.footer.privacy)}
          <a href="mailto:contact@folioma.com">{t.footer.contact}</a>
        </nav>
        <nav className="footer__links" aria-label={t.footer.account}>
          <h2>{t.footer.account}</h2>
          <CtaLink cta="footer" arrow={false}>
            {t.footer.register}
          </CtaLink>
          <a href={LOGIN_URL} data-cta="login">
            {t.footer.login}
          </a>
        </nav>
      </div>
      <div className="container footer__bottom">
        <p className="footer__copy">
          {t.footer.copy.replace("{year}", String(year))} · {t.footer.madeIn}
        </p>
        <div className="footer__consent">{children}</div>
      </div>
    </footer>
  );
}
