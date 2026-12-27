import { ArrowRight } from "lucide-react";
import { useT, useLocale, localePath } from "../../i18n/context";
import { useNavigate } from "../../navigation";
import { SectionHeader } from "../ui/SectionHeader";
import { Accordion } from "../ui/Accordion";
import { Reveal } from "../motion/Reveal";
import "./FaqHome.css";

export function FaqHome() {
  const t = useT();
  const { locale } = useLocale();
  const navigate = useNavigate();
  const faqPath = localePath(locale, "faq");

  return (
    <section className="section faq-home" id="faq">
      <div className="container container--sm">
        <SectionHeader kicker={t.faqHome.kicker} title={t.faqHome.title} subtitle={t.faqHome.subtitle} />
        <Reveal>
          <Accordion items={t.faqHome.items} idPrefix="faq-home" />
          <p className="faq-home__more">
            <a
              href={faqPath}
              className="link-arrow"
              onClick={(event) => {
                event.preventDefault();
                navigate(faqPath);
              }}
            >
              {t.faqHome.more}
              <ArrowRight size={16} aria-hidden="true" />
            </a>
          </p>
        </Reveal>
      </div>
    </section>
  );
}
