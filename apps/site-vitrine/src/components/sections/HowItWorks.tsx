import { m } from "motion/react";
import { FileUp, LayoutDashboard, UserPlus } from "lucide-react";
import { useT } from "../../i18n/context";
import { SectionHeader } from "../ui/SectionHeader";
import { item, stagger, viewportOnce, useRevealInitial, EASE_OUT_EXPO } from "../motion/variants";
import "./HowItWorks.css";

const icons = [UserPlus, FileUp, LayoutDashboard];

export function HowItWorks() {
  const t = useT();
  const initial = useRevealInitial();
  return (
    <section className="section steps" id="steps">
      <div className="container">
        <SectionHeader kicker={t.howItWorks.kicker} title={t.howItWorks.title} />
        <div className="steps__wrap">
          <m.div className="steps__rail" aria-hidden="true" initial={initial} whileInView="show" viewport={viewportOnce}>
            <m.span
              className="steps__line"
              variants={{ hidden: { scaleX: 0 }, show: { scaleX: 1, transition: { duration: 1.2, ease: EASE_OUT_EXPO } } }}
            />
            {t.howItWorks.steps.map((step, i) => (
              <m.span
                key={step.title}
                className="steps__badge"
                variants={{ hidden: { opacity: 0.35, scale: 0.9 }, show: { opacity: 1, scale: 1, transition: { delay: 0.15 + i * 0.45, duration: 0.3 } } }}
              >
                {i + 1}
              </m.span>
            ))}
          </m.div>
          <m.ol className="steps__grid" variants={stagger} initial={initial} whileInView="show" viewport={viewportOnce}>
            {t.howItWorks.steps.map((step, i) => {
              const Icon = icons[i];
              return (
                <m.li key={step.title} className="step card" variants={item} data-step={`0${i + 1}`}>
                  <span className="step__badge" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span className="step__icon">
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <h3>{step.title}</h3>
                  <p>{step.desc}</p>
                </m.li>
              );
            })}
          </m.ol>
        </div>
      </div>
    </section>
  );
}
