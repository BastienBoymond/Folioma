import { useEffect, useRef } from "react";
import { m, animate, useInView, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { EASE_OUT } from "./variants";

interface Props {
  value: number;
  format: (value: number) => string;
  duration?: number;
  delay?: number;
  className?: string;
}

export function CountUp({ value, format, duration = 1.2, delay = 0, className }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-10% 0px" });
  const reduced = useReducedMotion();
  const motionValue = useMotionValue(value);
  const text = useTransform(motionValue, (v) => format(v));

  useEffect(() => {
    if (!inView) return;
    if (reduced) {
      motionValue.set(value);
      return;
    }
    const controls = animate(motionValue, value, { duration, delay, ease: EASE_OUT });
    return () => controls.stop();
  }, [inView, value, reduced, duration, delay, motionValue]);

  return (
    <m.span ref={ref} className={className}>
      {text}
    </m.span>
  );
}
