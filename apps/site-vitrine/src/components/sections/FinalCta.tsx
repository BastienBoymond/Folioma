import { forwardRef } from "react";
import { m } from "motion/react";
import { useT } from "../../i18n/context";
import { CtaLink } from "../ui/CtaLink";
import { stagger, item, viewportOnce, useRevealInitial } from "../motion/variants";
import "./FinalCta.css";

export const FinalCta = forwardRef<HTMLElement>(function FinalCta(_, ref) {
  const t = useT();
  const initial = useRevealInitial();
  return (
    <section ref={ref} className="final">
      <div className="aurora aurora--cta" aria-hidden="true" />
      <div className="dots" aria-hidden="true" />
      <img src="/logo.png" width={353} height={321} alt="" loading="lazy" className="final__mark" aria-hidden="true" />
      <m.div className="container final__inner" variants={stagger} initial={initial} whileInView="show" viewport={viewportOnce}>
        <m.h2 variants={item}>
          {t.finalCta.title}
          <span className="grad-text">{t.finalCta.titleAccent}</span>
        </m.h2>
        <m.p className="final__lead" variants={item}>
          {t.finalCta.subtitle}
        </m.p>
        <m.div variants={{ hidden: { opacity: 0, scale: 0.96 }, show: { opacity: 1, scale: 1, transition: { type: "spring", stiffness: 220, damping: 20 } } }}>
          <CtaLink cta="final" className="btn btn--primary btn--xl">
            {t.finalCta.cta}
          </CtaLink>
        </m.div>
        <m.p className="final__trust" variants={item}>
          {t.finalCta.trust}
        </m.p>
      </m.div>
    </section>
  );
});
