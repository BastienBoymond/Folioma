import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "ghost" | "destructive" | "destructive-soft";
type Size = "md" | "sm";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

const VARIANT: Record<Variant, string> = {
  primary:          "bg-accent hover:bg-accent/90 text-white disabled:opacity-50",
  ghost:            "text-text-muted hover:text-text hover:bg-border/30",
  destructive:      "bg-down hover:bg-down/90 text-white disabled:opacity-50",
  "destructive-soft": "bg-down/10 hover:bg-down/20 text-down",
};

const SIZE: Record<Size, string> = {
  md: "px-4 py-2 text-sm",
  sm: "px-3 py-1.5 text-xs",
};

export function Button({ variant = "primary", size = "md", className, ...props }: ButtonProps) {
  return (
    <button
      className={["rounded-lg font-medium transition", VARIANT[variant], SIZE[size], className]
        .filter(Boolean)
        .join(" ")}
      {...props}
    />
  );
}
