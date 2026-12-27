import { Reveal } from "../motion/Reveal";
import { CtaLink } from "./CtaLink";

interface Props {
  title: string;
  subtitle?: string;
  cta: string;
}

export function PageCta({ title, subtitle, cta }: Props) {
  return (
    <Reveal className="page-cta gborder">
      <div className="aurora aurora--cta" aria-hidden="true" />
      <div className="page-cta__inner">
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
        <CtaLink cta="page_cta" className="btn btn--primary btn--lg">
          {cta}
        </CtaLink>
      </div>
    </Reveal>
  );
}
