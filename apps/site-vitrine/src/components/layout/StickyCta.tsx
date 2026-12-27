import { useEffect, useRef, useState } from "react";
import { analyticsConsent, hasPendingConsent } from "../../../../shared/analytics-browser";
import { useT } from "../../i18n/context";
import { CtaLink } from "../ui/CtaLink";
import "./StickyCta.css";

const analyticsEnabled = import.meta.env.VITE_ANALYTICS_ENABLED === "true";

export function StickyCta({ show }: { show: boolean }) {
  const t = useT();
  const [consentOpen, setConsentOpen] = useState(() => analyticsEnabled && (!analyticsConsent() || hasPendingConsent()));

  const [footerVisible, setFooterVisible] = useState(false);

  useEffect(() => {
    const close = () => setConsentOpen(false);
    window.addEventListener("folioma:consent", close);
    return () => window.removeEventListener("folioma:consent", close);
  }, []);

  useEffect(() => {
    const footer = document.querySelector("footer");
    if (!footer) return;
    const observer = new IntersectionObserver(([entry]) => setFooterVisible(entry.isIntersecting), { threshold: 0.05 });
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);

  const visible = show && !consentOpen && !footerVisible;
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current) ref.current.inert = !visible;
  }, [visible]);

  return (
    <div ref={ref} className={`sticky-cta ${visible ? "sticky-cta--on" : ""}`} aria-hidden={!visible}>
      <span className="sticky-cta__note">{t.sticky.note}</span>
      <CtaLink cta="sticky" className="btn btn--primary sticky-cta__btn">
        {t.sticky.cta}
      </CtaLink>
    </div>
  );
}
