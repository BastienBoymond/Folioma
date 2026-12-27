import { useEffect, useState, type PointerEvent, type RefObject } from "react";
import { m, useReducedMotion, useSpring, useTransform } from "motion/react";
import { ArrowRight, CalendarDays, CreditCard, Play, ShieldCheck, Smartphone, TrendingUp, Sun } from "lucide-react";
import { useT, useLocale } from "../../i18n/context";
import { demoStats } from "../../data/fake-stats";
import { formatCurrency, formatPercent } from "../../lib/format";
import { CtaLink } from "../ui/CtaLink";
import { HeroMockup } from "../viz/HeroMockup";
import { useParallax } from "../motion/useParallax";
import { EASE_OUT_EXPO } from "../motion/variants";
import "./Hero.css";

const trustIcons = [ShieldCheck, CreditCard, Smartphone];
const chipIcons = [Sun, TrendingUp, CalendarDays];

export function Hero({ ctaRef }: { ctaRef: RefObject<HTMLDivElement> }) {
  const t = useT();
  const { locale } = useLocale();
  const reduced = useReducedMotion();
  const [tilt, setTilt] = useState(false);
  const rx = useSpring(0, { stiffness: 150, damping: 20 });
  const ry = useSpring(0, { stiffness: 150, damping: 20 });
  const chipX = useTransform(ry, (v) => v * -2);
  const yA = useParallax(-20);
  const yB = useParallax(14);
  const yC = useParallax(-8);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px) and (hover: hover) and (pointer: fine)");
    const update = () => setTilt(media.matches && !reduced);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [reduced]);

  useEffect(() => {
    rx.set(tilt ? 2 : 0);
    ry.set(tilt ? -3 : 0);
  }, [tilt, rx, ry]);

  function onMove(event: PointerEvent<HTMLDivElement>) {
    if (!tilt) return;
    const box = event.currentTarget.getBoundingClientRect();
    const nx = ((event.clientX - box.left) / box.width) * 2 - 1;
    const ny = ((event.clientY - box.top) / box.height) * 2 - 1;
    ry.set(nx * 3);
    rx.set(-ny * 3);
  }

  function onLeave() {
    rx.set(tilt ? 2 : 0);
    ry.set(tilt ? -3 : 0);
  }

  const chips = [
    { label: t.hero.chips[0], value: formatPercent(locale, demoStats.dayPercent), up: demoStats.dayPercent >= 0, y: yA },
    { label: t.hero.chips[1], value: formatPercent(locale, demoStats.gainLossPercent), up: demoStats.gainLossPercent >= 0, y: yB },
    { label: t.hero.chips[2], value: formatCurrency(locale, demoStats.upcomingDividends), up: true, y: yC },
  ];

  const rise = (delay: number) => ({
    initial: false as const,
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.6, ease: EASE_OUT_EXPO, delay },
  });

  return (
    <section className="hero vignette">
      <div className="aurora" aria-hidden="true" />
      <div className="dots" aria-hidden="true" />
      <div className="container hero__inner">
        <div className="hero__copy">
          <m.p className="hero__badge" {...rise(0)}>
            <span className="hero__pulse" aria-hidden="true" />
            {t.hero.badge}
          </m.p>
          <m.h1 className="hero__title" {...rise(0.08)}>
            {t.hero.title}
            <span className="grad-text">{t.hero.titleAccent}</span>
          </m.h1>
          <m.p className="hero__lead" {...rise(0.16)}>
            {t.hero.subtitle}
          </m.p>
          <m.div className="hero__cta" {...rise(0.24)}>
            <CtaLink cta="hero" className="btn btn--primary btn--lg">
              {t.hero.ctaPrimary}
            </CtaLink>
            <a href="#demo" className="btn btn--secondary btn--lg">
              <Play size={16} aria-hidden="true" />
              {t.hero.ctaSecondary}
            </a>
          </m.div>
          <div ref={ctaRef} className="hero__sentinel" aria-hidden="true" />
          <m.ul className="hero__trust" {...rise(0.32)}>
            {t.hero.trust.map((label, i) => {
              const Icon = trustIcons[i];
              return (
                <li key={label}>
                  <Icon size={14} aria-hidden="true" />
                  {label}
                </li>
              );
            })}
          </m.ul>
        </div>
        <div className="hero__visual" onPointerMove={onMove} onPointerLeave={onLeave}>
          <m.div
            className="hero__frame"
            style={{ rotateX: rx, rotateY: ry, transformStyle: "preserve-3d" }}
            initial={false}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.8, ease: EASE_OUT_EXPO, delay: 0.15 }}
          >
            <HeroMockup locale={locale} />
          </m.div>
          <ul className="hero__chips">
            {chips.map((chip, i) => {
              const Icon = chipIcons[i];
              return (
                <m.li
                  key={chip.label}
                  className="hero__chip"
                  style={{ y: chip.y, x: chipX }}
                  initial={false}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, ease: EASE_OUT_EXPO, delay: 1.5 + i * 0.12 }}
                >
                  <span className="hero__chip-icon">
                    <Icon size={12} aria-hidden="true" />
                  </span>
                  <span className="hero__chip-text">
                    <span className="hero__chip-label">{chip.label}</span>
                    <span className={`hero__chip-value num ${chip.up ? "is-up" : "is-down"}`}>{chip.value}</span>
                  </span>
                </m.li>
              );
            })}
          </ul>
        </div>
      </div>
      <a href="#demo" className="hero__scroll" aria-hidden="true" tabIndex={-1}>
        <ArrowRight size={16} />
      </a>
    </section>
  );
}
