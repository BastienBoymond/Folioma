import { forwardRef, type InputHTMLAttributes, type SelectHTMLAttributes } from "react";

const INPUT_BASE =
  "w-full bg-bg border border-border rounded-lg px-3 py-2.5 text-sm text-text placeholder-text-muted/50 outline-none focus:border-accent transition disabled:opacity-50";

const SELECT_BASE =
  "bg-bg border border-border rounded-lg px-2.5 py-1.5 text-sm text-text outline-none focus:border-accent cursor-pointer";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return (
      <input
        ref={ref}
        className={[INPUT_BASE, className].filter(Boolean).join(" ")}
        {...props}
      />
    );
  }
);

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={[SELECT_BASE, className].filter(Boolean).join(" ")}
      {...props}
    />
  );
}
