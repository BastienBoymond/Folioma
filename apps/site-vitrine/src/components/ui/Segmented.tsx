import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import "./Segmented.css";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  kind?: "radio" | "tabs";
  size?: "sm" | "md";
  ariaLabel: string;
  className?: string;
  idPrefix?: string;
}

export function Segmented<T extends string>({ options, value, onChange, kind = "radio", size = "md", ariaLabel, className = "", idPrefix }: Props<T>) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const place = () => {
      const active = root.querySelector<HTMLButtonElement>("[data-active='true']");
      if (!active) return;
      root.style.setProperty("--x", `${active.offsetLeft}px`);
      root.style.setProperty("--w", `${active.offsetWidth}px`);
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(root);
    return () => observer.disconnect();
  }, [value, options]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = options.findIndex((option) => option.value === value);
    const delta = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = options[(index + delta + options.length) % options.length];
    onChange(next.value);
    ref.current?.querySelector<HTMLButtonElement>(`[data-value='${next.value}']`)?.focus();
  }

  const tabs = kind === "tabs";
  return (
    <div ref={ref} role={tabs ? "tablist" : "radiogroup"} aria-label={ariaLabel} className={`segmented segmented--${size} ${className}`} onKeyDown={onKeyDown}>
      <span className="segmented__thumb" aria-hidden="true" />
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role={tabs ? "tab" : "radio"}
            id={idPrefix ? `${idPrefix}-tab-${option.value}` : undefined}
            aria-controls={tabs && idPrefix ? `${idPrefix}-panel-${option.value}` : undefined}
            aria-selected={tabs ? active : undefined}
            aria-checked={tabs ? undefined : active}
            tabIndex={active ? 0 : -1}
            data-active={active}
            data-value={option.value}
            className="segmented__btn"
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
