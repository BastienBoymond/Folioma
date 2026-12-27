import type { AnchorHTMLAttributes, ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { SIGNUP_URL, type CtaLabel } from "../../config";

interface Props extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  cta: CtaLabel;
  href?: string;
  arrow?: boolean;
  children: ReactNode;
}

export function CtaLink({ cta, href = SIGNUP_URL, arrow = true, children, className = "", ...rest }: Props) {
  return (
    <a href={href} data-cta={cta} className={className} {...rest}>
      {children}
      {arrow && <ArrowRight size={18} className="btn__arrow" aria-hidden="true" />}
    </a>
  );
}
