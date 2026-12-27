import { useEffect, useState, type RefObject } from "react";

/** True once the element's bottom edge has scrolled above the viewport. */
export function useScrolledPast(ref: RefObject<HTMLElement | null>): boolean {
  const [passed, setPassed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => {
      setPassed(!entry.isIntersecting && entry.boundingClientRect.bottom < 0);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);

  return passed;
}
