import { marketingRoute } from "@folioma/core";
import { fr } from "./i18n/fr";
import { en } from "./i18n/en";
import { acquisitionGuides, GUIDE_REVIEWED_AT } from "./data/acquisition-guides";

export const SITE_URL = "https://folioma.com";
export function pageMetadata(path: string) {
  const route = marketingRoute(path);
  const locale = route?.en === path ? "en" : "fr";
  const t = locale === "en" ? en : fr;
  const page = route?.page;
  const guide = page === "pea" || page === "import" || page === "assistants" ? acquisitionGuides[locale][page] : undefined;
  const titles = {
    home: [t.meta.homeTitle, t.meta.homeDescription],
    privacy: [t.privacy.metaTitle, t.privacy.metaDescription],
    faq: [t.faq.metaTitle, t.faq.metaDescription],
    features: [t.featuresPage.metaTitle, t.featuresPage.metaDescription],
    guide: [t.guide.metaTitle, t.guide.metaDescription],
  };
  const [title, description] = guide ? [`${guide.title} — Folioma`, guide.description]
    : page && page in titles ? titles[page as keyof typeof titles]
    : ["Page introuvable — Folioma", "Retrouvez les guides et fonctionnalités de Folioma."];
  const url = `${SITE_URL}${route ? path : "/404"}`;
  const graph: Record<string, unknown>[] = [{
    "@type": guide ? "Article" : "WebPage", "@id": `${url}#page`, url, name: title,
    description, inLanguage: locale,
    ...(guide ? { headline: guide.title, dateModified: GUIDE_REVIEWED_AT, author: { "@type": "Organization", name: "Folioma", url: SITE_URL } } : {}),
  }];
  if (page === "home") graph.push({
    "@type": "SoftwareApplication", name: "Folioma", url, applicationCategory: "FinanceApplication", operatingSystem: "Web", description, inLanguage: locale,
    offers: [{ "@type": "Offer", name: locale === "fr" ? "Gratuit" : "Free", price: "0", priceCurrency: "EUR" },
      { "@type": "Offer", name: "Premium", price: "4.99", priceCurrency: "EUR", priceSpecification: { "@type": "UnitPriceSpecification", price: "4.99", priceCurrency: "EUR", unitCode: "MON", billingIncrement: 1 } }],
  });
  if (guide) graph.push({ "@type": "FAQPage", mainEntity: guide.faq.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });
  if (route && page !== "home") graph.push({ "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: "Folioma", item: `${SITE_URL}/${locale}` },
    { "@type": "ListItem", position: 2, name: title, item: url },
  ] });
  return { title, description, locale, url, route, schema: { "@context": "https://schema.org", "@graph": graph } };
}

export function escapedJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
export function pageHead(path: string): string {
  const meta = pageMetadata(path);
  const title = escapeHtml(meta.title);
  const description = escapeHtml(meta.description);
  return `<title>${title}</title>
<meta name="description" content="${description}" />
<meta name="robots" content="${meta.route ? "index, follow" : "noindex, follow"}" />
${meta.route ? `<link rel="canonical" href="${meta.url}" />
<link rel="alternate" hreflang="fr" href="${SITE_URL}${meta.route.fr}" />
<link rel="alternate" hreflang="en" href="${SITE_URL}${meta.route.en}" />
<link rel="alternate" hreflang="x-default" href="${SITE_URL}${meta.route.fr}" />` : ""}
<meta property="og:type" content="${["pea", "import", "assistants"].includes(meta.route?.page ?? "") ? "article" : "website"}" />
<meta property="og:url" content="${meta.url}" />
<meta property="og:title" content="${title}" />
<meta property="og:description" content="${description}" />
<meta property="og:image" content="${SITE_URL}/og.jpg" />
<meta property="og:locale" content="${meta.locale === "fr" ? "fr_FR" : "en_US"}" />
<meta property="og:locale:alternate" content="${meta.locale === "fr" ? "en_US" : "fr_FR"}" />
<meta property="og:site_name" content="Folioma" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${title}" />
<meta name="twitter:description" content="${description}" />
<meta name="twitter:image" content="${SITE_URL}/og.jpg" />
<script id="page-schema" type="application/ld+json">${escapedJson(meta.schema)}</script>`;
}
