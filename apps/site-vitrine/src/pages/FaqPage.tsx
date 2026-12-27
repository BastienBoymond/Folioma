import { useT } from "../i18n/context";
import { Accordion } from "../components/ui/Accordion";
import { PageCta } from "../components/ui/PageCta";
import { Reveal } from "../components/motion/Reveal";
import "./pages.css";

export function FaqPage() {
  const t = useT();
  const schema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: t.faq.items.map((entry) => ({
      "@type": "Question",
      name: entry.q,
      acceptedAnswer: { "@type": "Answer", text: entry.a },
    })),
  };

  return (
    <div className="page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
      <div className="container container--sm">
        <Reveal className="page__header">
          <h1>{t.faq.title}</h1>
          <p>{t.faq.subtitle}</p>
        </Reveal>
        <Reveal>
          <Accordion items={t.faq.items} idPrefix="faq" />
        </Reveal>
        <PageCta title={t.faq.ctaTitle} cta={t.faq.cta} />
      </div>
    </div>
  );
}
