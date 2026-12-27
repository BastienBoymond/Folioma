import { useLocale } from "../i18n/context";
import { acquisitionGuides, GUIDE_REVIEWED_AT, type AcquisitionGuideId } from "../data/acquisition-guides";
import { Accordion } from "../components/ui/Accordion";
import { CtaLink } from "../components/ui/CtaLink";
import { GuideLinks } from "../components/ui/GuideLinks";
import { PREMIUM_URL } from "../config";
import "./pages.css";

export function AcquisitionPage({ guideId }: { guideId: AcquisitionGuideId }) {
  const { locale } = useLocale();
  const en = locale === "en";
  const guide = acquisitionGuides[locale][guideId];
  const premium = guideId === "assistants";
  const cta = premium ? (en ? "Discover Premium — €4.99/month" : "Découvrir Premium — 4,99 €/mois") : (en ? "Get started free" : "Commencer gratuitement");
  const date = new Intl.DateTimeFormat(en ? "en-GB" : "fr-FR", { dateStyle: "long", timeZone: "UTC" }).format(new Date(GUIDE_REVIEWED_AT));
  return (
    <article className="page acquisition">
      <div className="container container--md">
        <header className="page__header">
          <span className="pill">{en ? "Folioma practical guide" : "Guide pratique Folioma"}</span>
          <h1>{guide.title}</h1>
          <p>{guide.summary}</p>
          <p className="acquisition__updated">{en ? "Reviewed on " : "Mis à jour le "}<time dateTime={GUIDE_REVIEWED_AT}>{date}</time></p>
          <CtaLink className="btn btn--primary btn--lg" cta={premium ? "pricing_premium" : "page_cta"} href={premium ? PREMIUM_URL : undefined}>{cta}</CtaLink>
        </header>
        <div className="prose">
          {guide.sections.map((section) => <section key={section.title}>
            <h2>{section.title}</h2>
            {section.paragraphs.map((text) => <p key={text}>{text}</p>)}
            {section.steps && <ol>{section.steps.map((text) => <li key={text}>{text}</li>)}</ol>}
          </section>)}
          {premium && <section>
            <h2>{en ? "Official setup instructions" : "Procédures officielles de connexion"}</h2>
            <p>{en ? "For the current settings and account requirements, consult " : "Pour les réglages et conditions de compte à jour, consultez "}
              <a href="https://developers.openai.com/api/docs/guides/custom-mcp-server">ChatGPT</a>{en ? " and " : " et "}
              <a href="https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp">Claude</a>.
            </p>
          </section>}
          <h2>{en ? "Frequently asked questions" : "Questions fréquentes"}</h2>
          <Accordion items={guide.faq} idPrefix={`guide-${guideId}`} />
        </div>
        <div className="page-cta">
          <div className="page-cta__inner">
            <h2>{en ? "Your portfolio, a clearer view" : "Votre portefeuille, plus lisible"}</h2>
            <p>{premium ? (en ? "Premium connects your tools. You can start tracking one portfolio for free." : "Premium connecte vos outils. Vous pouvez commencer gratuitement avec un portefeuille.") : (en ? "One free portfolio, with no credit card and no time limit." : "Un portefeuille gratuit, sans carte bancaire ni limite de durée.")}</p>
            <CtaLink className="btn btn--primary" cta={premium ? "pricing_premium" : "page_cta"} href={premium ? PREMIUM_URL : undefined}>{cta}</CtaLink>
            {premium && <CtaLink className="btn btn--secondary" cta="page_cta">{en ? "Create a free account" : "Créer un compte gratuit"}</CtaLink>}
          </div>
        </div>
        <GuideLinks current={guideId} />
      </div>
    </article>
  );
}
