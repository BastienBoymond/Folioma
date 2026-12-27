import { Suspense, lazy } from "react";
import { useT } from "../../i18n/context";
import { SectionHeader } from "../ui/SectionHeader";
import { CtaLink } from "../ui/CtaLink";
import { Reveal } from "../motion/Reveal";
import "./Demo.css";

const InteractiveDemo = lazy(() => import("./InteractiveDemo").then((module) => ({ default: module.InteractiveDemo })));

export function DemoSection() {
  const t = useT();
  return (
    <section className="section demo" id="demo">
      <div className="container container--md">
        <SectionHeader kicker={t.demo.kicker} title={t.demo.title} subtitle={t.demo.subtitle} />
        <Reveal className="demo__frame gborder">
          <Suspense fallback={<div className="demo__placeholder" aria-busy="true" />}>
            <InteractiveDemo />
          </Suspense>
        </Reveal>
        <Reveal className="demo__footer" delay={0.1}>
          <p className="demo__hint">{t.demo.hint}</p>
          <CtaLink cta="demo" className="btn btn--primary btn--lg">
            {t.demo.cta}
          </CtaLink>
        </Reveal>
      </div>
    </section>
  );
}
