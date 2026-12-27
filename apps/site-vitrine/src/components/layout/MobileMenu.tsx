import { useEffect, useRef, type KeyboardEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, m } from "motion/react";
import { X } from "lucide-react";
import { useT } from "../../i18n/context";
import { LOGIN_URL } from "../../config";
import { CtaLink } from "../ui/CtaLink";
import { LanguageSwitcher } from "./LanguageSwitcher";
import type { NavLink } from "./Navbar";
import "./MobileMenu.css";

interface Props {
  open: boolean;
  onClose: () => void;
  navigate: (to: string) => void;
  links: NavLink[];
}

const FOCUSABLE = "a[href], button:not([disabled]), [tabindex]:not([tabindex='-1'])";

export function MobileMenu({ open, onClose, navigate, links }: Props) {
  const t = useT();
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>("button")?.focus());
    const media = window.matchMedia("(min-width: 1024px)");
    const onMedia = (event: MediaQueryListEvent) => {
      if (event.matches) onClose();
    };
    media.addEventListener("change", onMedia);
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = previous;
      media.removeEventListener("change", onMedia);
      trigger.current?.focus();
    };
  }, [open, onClose]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab" || !panel.current) return;
    const items = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function go(event: MouseEvent<HTMLAnchorElement>, link: NavLink) {
    onClose();
    if (!link.internal) return;
    event.preventDefault();
    navigate(link.href);
  }

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <m.div
          className="mobile-menu"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={onClose}
        >
          <m.div
            ref={panel}
            id="mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label={t.nav.menuLabel}
            className="mobile-menu__panel"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.35, ease: [0.32, 0.72, 0, 1] }}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={onKeyDown}
          >
            <div className="mobile-menu__head">
              <span className="mobile-menu__brand">
                <img src="/logo-icon.png" width={26} height={26} alt="" />
                Folioma
              </span>
              <button type="button" className="mobile-menu__close" aria-label={t.nav.menuClose} onClick={onClose}>
                <X size={22} />
              </button>
            </div>
            <ul className="mobile-menu__links">
              {links.map((link, index) => (
                <m.li
                  key={link.href}
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.08 + index * 0.05, duration: 0.3 }}
                >
                  <a href={link.href} onClick={(event) => go(event, link)}>
                    {link.label}
                  </a>
                </m.li>
              ))}
            </ul>
            <div className="mobile-menu__foot">
              <LanguageSwitcher navigate={(to) => { onClose(); navigate(to); }} className="mobile-menu__lang" />
              <CtaLink cta="drawer" className="btn btn--primary btn--lg btn--block">
                {t.nav.cta}
              </CtaLink>
              <a href={LOGIN_URL} data-cta="login" className="btn btn--secondary btn--block">
                {t.nav.login}
              </a>
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
