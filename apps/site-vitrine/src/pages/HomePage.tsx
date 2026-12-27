import { useEffect, useRef } from "react";
import { useInView } from "motion/react";
import { GuideLinks } from "../components/ui/GuideLinks";
import { Hero } from "../components/sections/Hero";
import { Ticker } from "../components/sections/Ticker";
import { HowItWorks } from "../components/sections/HowItWorks";
import { Bento } from "../components/sections/Bento";
import { DemoSection } from "../components/sections/DemoSection";
import { Pricing } from "../components/sections/Pricing";
import { FaqHome } from "../components/sections/FaqHome";
import { FinalCta } from "../components/sections/FinalCta";
import { StickyCta } from "../components/layout/StickyCta";
import { useScrolledPast } from "../hooks/useScrolledPast";

export function HomePage({ menuOpen }: { menuOpen: boolean }) {
  const heroCtaRef = useRef<HTMLDivElement>(null);
  const finalRef = useRef<HTMLElement>(null);
  const passed = useScrolledPast(heroCtaRef);
  const finalInView = useInView(finalRef, { amount: 0.2 });

  useEffect(() => {
    const timer = window.setTimeout(() => void import("../components/sections/InteractiveDemo"), 1500);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <>
      <Hero ctaRef={heroCtaRef} />
      <Ticker />
      <HowItWorks />
      <Bento />
      <DemoSection />
      <Pricing />
      <FaqHome />
      <div className="container"><GuideLinks /></div>
      <FinalCta ref={finalRef} />
      <StickyCta show={passed && !finalInView && !menuOpen} />
    </>
  );
}
