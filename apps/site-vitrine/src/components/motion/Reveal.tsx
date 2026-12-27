import { m, type HTMLMotionProps } from "motion/react";
import { EASE_OUT, viewportOnce } from "./variants";

interface Props extends HTMLMotionProps<"div"> {
  delay?: number;
  y?: number;
}

export function Reveal({ delay = 0, y = 24, children, ...rest }: Props) {
  return (
    <m.div
      data-reveal
      initial={false}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={viewportOnce}
      transition={{ duration: 0.6, ease: EASE_OUT, delay }}
      {...rest}
    >
      {children}
    </m.div>
  );
}
