import { useEffect, useState, type MouseEvent } from "react";
import { Menu, X } from "lucide-react";
import { useT, useLocale, localePath } from "../../i18n/context";
import { LOGIN_URL } from "../../config";
import { CtaLink } from "../ui/CtaLink";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { MobileMenu } from "./MobileMenu";
import "./Navbar.css";

export interface NavLink {
  label: string;
  href: string;
  internal: boolean;
}

interface Props {
  navigate: (to: string) => void;
  isHome: boolean;
  menuOpen: boolean;
  onMenuToggle: (open: boolean) => void;
}

export function Navbar({ navigate, isHome, menuOpen, onMenuToggle }: Props) {
  const t = useT();
  const { locale } = useLocale();
  const [scrolled, setScrolled] = useState(false);
  const home = localePath(locale, "home");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const anchor = (id: string) => (isHome ? `#${id}` : `${home}#${id}`);
  const links: NavLink[] = [
    { label: t.nav.features, href: anchor("features"), internal: !isHome },
    { label: t.nav.demo, href: anchor("demo"), internal: !isHome },
    { label: t.nav.pricing, href: anchor("pricing"), internal: !isHome },
    { label: t.nav.faq, href: anchor("faq"), internal: !isHome },
    { label: t.nav.guide, href: localePath(locale, "guide"), internal: true },
  ];

  function go(event: MouseEvent<HTMLAnchorElement>, href: string, internal: boolean) {
    if (!internal) return;
    event.preventDefault();
    navigate(href);
  }

  return (
    <>
      <header className={`navbar ${scrolled ? "navbar--scrolled" : ""}`}>
        <nav className="navbar__inner container" aria-label={t.nav.menuLabel}>
          <a href={home} className="navbar__logo" onClick={(event) => go(event, home, true)} aria-label="Folioma">
            <img src="/logo-icon.png" width={28} height={28} alt="" />
            <span>Folioma</span>
          </a>
          <ul className="navbar__links">
            {links.map((link) => (
              <li key={link.href}>
                <a href={link.href} onClick={(event) => go(event, link.href, link.internal)}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="navbar__actions">
            <LanguageSwitcher navigate={navigate} className="navbar__lang" />
            <a href={LOGIN_URL} data-cta="login" className="btn btn--ghost btn--sm navbar__login">
              {t.nav.login}
            </a>
            <CtaLink cta="nav" className="btn btn--primary btn--sm navbar__cta" arrow={false}>
              {t.nav.cta}
            </CtaLink>
            <button
              type="button"
              className="navbar__burger"
              aria-label={t.nav.menuOpen}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              onClick={() => onMenuToggle(!menuOpen)}
            >
              {menuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </nav>
      </header>
      <MobileMenu open={menuOpen} onClose={() => onMenuToggle(false)} navigate={navigate} links={links} />
    </>
  );
}
