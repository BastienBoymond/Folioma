import { m } from "motion/react";
import { useT } from "../i18n/context";
import { PageCta } from "../components/ui/PageCta";
import { Reveal } from "../components/motion/Reveal";
import { item, stagger, viewportOnce, useRevealInitial } from "../components/motion/variants";
import "./pages.css";

export function GuidePage() {
  const t = useT();
  const initial = useRevealInitial();
  const schema = {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: t.guide.title,
    description: t.guide.subtitle,
    step: t.guide.steps.map((step, i) => ({ "@type": "HowToStep", position: i + 1, name: step.title, text: step.content })),
  };

  return (
    <div className="page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
      <div className="container container--md">
        <Reveal className="page__header">
          <h1>{t.guide.title}</h1>
          <p>{t.guide.subtitle}</p>
        </Reveal>
        <m.ol className="guide-steps" variants={stagger} initial={initial} whileInView="show" viewport={viewportOnce}>
          {t.guide.steps.map((step, i) => (
            <m.li key={step.title} className="guide-step card" variants={item}>
              <span className="guide-step__number num" aria-hidden="true">
                {i + 1}
              </span>
              <div>
                <h2>{step.title}</h2>
                <p>{step.content}</p>
              </div>
            </m.li>
          ))}
        </m.ol>
        <PageCta title={t.guide.ctaTitle} subtitle={t.guide.ctaSubtitle} cta={t.guide.cta} />
      </div>
    </div>
  );
}
