import { Reveal } from "../motion/Reveal";

interface Props {
  kicker: string;
  title: string;
  subtitle?: string;
  align?: "center" | "left";
}

export function SectionHeader({ kicker, title, subtitle, align = "center" }: Props) {
  return (
    <Reveal className={`section-header ${align === "left" ? "section-header--left" : ""}`}>
      <p className="eyebrow">{kicker}</p>
      <h2>{title}</h2>
      {subtitle && <p>{subtitle}</p>}
    </Reveal>
  );
}
