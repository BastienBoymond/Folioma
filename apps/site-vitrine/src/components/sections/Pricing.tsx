import { m } from "motion/react";
import { Check } from "lucide-react";
import { useT } from "../../i18n/context";
import type { PricingCard } from "../../i18n/types";
import { PREMIUM_URL, type CtaLabel } from "../../config";
import { SectionHeader } from "../ui/SectionHeader";
import { CtaLink } from "../ui/CtaLink";
import { item, stagger, viewportOnce, useRevealInitial } from "../motion/variants";
import "./Pricing.css";

function Card({ plan, badge, cta, premium, note }: { plan: PricingCard; badge: string; cta: CtaLabel; premium?: boolean; note?: string }) {
  return (
    <m.article className={`plan card ${premium ? "plan--premium gborder gborder--accent" : ""}`} variants={item}>
      <span className={`pill ${premium ? "pill--accent" : ""}`}>{badge}</span>
      <h3 className="plan__name">{plan.name}</h3>
      <p className="plan__price">
        <span className={`plan__amount num ${premium ? "grad-text" : ""}`}>{plan.price}</span>
        <span className="plan__period">{plan.period}</span>
      </p>
      <p className="plan__tagline">{plan.tagline}</p>
      <m.ul className="check-list plan__features" variants={stagger}>
        {plan.features.map((feature) => (
          <m.li key={feature} variants={{ hidden: { opacity: 0, x: -6 }, show: { opacity: 1, x: 0 } }}>
            <span className={`check-list__icon ${premium ? "check-list__icon--accent" : ""}`}>
              <Check size={12} aria-hidden="true" />
            </span>
            {feature}
          </m.li>
        ))}
      </m.ul>
      <CtaLink cta={cta} href={premium ? PREMIUM_URL : undefined} className="btn btn--primary btn--block plan__cta">
        {plan.cta}
      </CtaLink>
      {note && <p className="plan__note">{note}</p>}
    </m.article>
  );
}

export function Pricing() {
  const t = useT();
  const initial = useRevealInitial();
  return (
    <section className="section pricing" id="pricing">
      <div className="container container--md">
        <SectionHeader kicker={t.pricing.kicker} title={t.pricing.title} subtitle={t.pricing.subtitle} />
        <m.div className="pricing__grid" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.1 } } }} initial={initial} whileInView="show" viewport={viewportOnce}>
          <Card plan={t.pricing.free} badge={t.pricing.freeBadge} cta="pricing_free" />
          <Card plan={t.pricing.premium} badge={t.pricing.premium.badge} cta="pricing_premium" premium note={t.pricing.premium.note} />
        </m.div>
      </div>
    </section>
  );
}
