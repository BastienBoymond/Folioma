import { useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";

export function useParallax(distance: number, range = 600): MotionValue<number> {
  const reduced = useReducedMotion();
  const { scrollY } = useScroll();
  return useTransform(scrollY, [0, range], [0, reduced ? 0 : distance]);
}
