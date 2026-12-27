export type Locale = "fr" | "en";

export interface Step {
  title: string;
  desc: string;
}

export interface FaqItem {
  q: string;
  a: string;
}

export interface PricingCard {
  name: string;
  price: string;
  period: string;
  tagline: string;
  features: string[];
  cta: string;
}

export type TickerKind = "stock" | "etf" | "crypto" | "savings";

export interface TickerItem {
  name: string;
  code?: string;
  kind: TickerKind;
}

export type BentoCardId = "treemap" | "history" | "dividends" | "allocation" | "wealth" | "simulation";

export interface Translations {
  nav: {
    features: string;
    demo: string;
    pricing: string;
    faq: string;
    guide: string;
    cta: string;
    login: string;
    menuOpen: string;
    menuClose: string;
    menuLabel: string;
  };
  hero: {
    badge: string;
    title: string;
    titleAccent: string;
    subtitle: string;
    ctaPrimary: string;
    ctaSecondary: string;
    trust: [string, string, string];
    chips: [string, string, string];
    mockupAria: string;
    mockupTotal: string;
    mockupToday: string;
    legendUp: string;
    legendDown: string;
  };
  ticker: {
    label: string;
    srLabel: string;
    items: TickerItem[];
  };
  howItWorks: {
    kicker: string;
    title: string;
    steps: [Step, Step, Step];
  };
  bento: {
    kicker: string;
    title: string;
    subtitle: string;
    cards: Record<BentoCardId, Step>;
    chips: [string, string, string, string];
    premium: {
      title: string;
      desc: string;
      bullets: string[];
      cta: string;
    };
    viz: {
      portfolio: string;
      benchmark: string;
      upcoming: string;
      past: string;
      stocks: string;
      etf: string;
      crypto: string;
      gold: string;
      savings: string;
      realEstate: string;
      goal: string;
      monthly: string;
      rate: string;
      total: string;
      yearlyDividends: string;
      netWorth: string;
      ranges: [string, string, string, string];
    };
  };
  demo: {
    kicker: string;
    title: string;
    subtitle: string;
    tabs: { treemap: string; history: string };
    daily: string;
    gainloss: string;
    filters: { all: string; stock: string; crypto: string };
    tooltipPrice: string;
    tooltipDay: string;
    tooltipPL: string;
    tooltipValue: string;
    tapHint: string;
    hint: string;
    cta: string;
    treemapLabel: string;
    chartLabel: string;
  };
  history: {
    title: string;
    subtitle: string;
    portfolio: string;
  };
  pricing: {
    kicker: string;
    title: string;
    subtitle: string;
    free: PricingCard;
    premium: PricingCard & { note: string; badge: string };
    freeBadge: string;
  };
  faqHome: {
    kicker: string;
    title: string;
    subtitle: string;
    items: FaqItem[];
    more: string;
  };
  finalCta: {
    title: string;
    titleAccent: string;
    subtitle: string;
    cta: string;
    trust: string;
  };
  sticky: {
    cta: string;
    note: string;
  };
  featuresSection: {
    title: string;
    multiPlatform: string;
    multiPlatformDesc: string;
    treemap: string;
    treemapDesc: string;
    multiPortfolio: string;
    multiPortfolioDesc: string;
    actionsCrypto: string;
    actionsCryptoDesc: string;
    repartition: string;
    repartitionDesc: string;
    rendementCrypto: string;
    rendementCryptoDesc: string;
    dividendes: string;
    dividendesDesc: string;
    historique: string;
    historiqueDesc: string;
    patrimoine: string;
    patrimoineDesc: string;
    simulation: string;
    simulationDesc: string;
    importPartage: string;
    importPartageDesc: string;
  };
  featuresPage: {
    metaTitle: string;
    metaDescription: string;
    title: string;
    subtitle: string;
    multiPlatformLong: string;
    treemapLong: string;
    multiPortfolioLong: string;
    actionsCryptoLong: string;
    repartitionLong: string;
    rendementCryptoLong: string;
    dividendesLong: string;
    historiqueLong: string;
    patrimoineLong: string;
    simulationLong: string;
    importPartageLong: string;
    ctaTitle: string;
    ctaSubtitle: string;
    cta: string;
  };
  faq: {
    metaTitle: string;
    metaDescription: string;
    title: string;
    subtitle: string;
    items: FaqItem[];
    ctaTitle: string;
    cta: string;
  };
  guide: {
    metaTitle: string;
    metaDescription: string;
    title: string;
    subtitle: string;
    steps: { title: string; content: string }[];
    ctaTitle: string;
    ctaSubtitle: string;
    cta: string;
  };
  privacy: {
    metaTitle: string;
    metaDescription: string;
    back: string;
    title: string;
    updated: string;
    content: string;
  };
  footer: {
    tagline: string;
    product: string;
    resources: string;
    account: string;
    features: string;
    demo: string;
    pricing: string;
    guide: string;
    faq: string;
    privacy: string;
    contact: string;
    register: string;
    login: string;
    copy: string;
    madeIn: string;
  };
  meta: {
    homeTitle: string;
    homeDescription: string;
  };
}
