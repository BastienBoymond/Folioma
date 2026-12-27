import { useEffect, useMemo, useState } from "react";
import { MotionConfig } from "motion/react";
import { Lock } from "lucide-react";
import { useT, useLocale } from "../i18n/context";
import { demoPortfolio } from "../data/fake-portfolio";
import { TreemapSvg, layoutTreemap } from "../components/viz/TreemapSvg";
import "./OgPage.css";

const FRAME = { w: 600, h: 372 };

export function OgPage() {
  const t = useT();
  const { locale } = useLocale();
  const [ready, setReady] = useState(false);
  const stocks = useMemo(() => demoPortfolio(), []);
  const rects = useMemo(() => layoutTreemap(stocks, FRAME.w, FRAME.h), [stocks]);

  useEffect(() => {
    document.fonts.ready.then(() => setReady(true));
  }, []);

  return (
    <MotionConfig reducedMotion="always">
      <div className="og" data-og-ready={ready ? "true" : undefined}>
        <div className="aurora" aria-hidden="true" />
        <div className="dots" aria-hidden="true" />
        <div className="og__copy">
          <div className="og__brand">
            <img src="/logo-icon.png" width={56} height={56} alt="" />
            <span>Folioma</span>
          </div>
          <p className="og__pill">{t.hero.badge}</p>
          <h1>
            {t.hero.title}
            <span className="grad-text">{t.hero.titleAccent}</span>
          </h1>
          <p className="og__lead">{t.finalCta.trust}</p>
        </div>
        <div className="og__frame">
          <div className="og__chrome">
            <span className="og__dots">
              <i />
              <i />
              <i />
            </span>
            <span className="og__url">
              <Lock size={10} />
              app.folioma.com
            </span>
          </div>
          <div className="og__canvas">
            <TreemapSvg rects={rects} width={FRAME.w} height={FRAME.h} mode="daily" locale={locale} animateIn={false} />
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}
