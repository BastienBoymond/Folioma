import type { Translations } from "./types";

export const en: Translations = {
  nav: {
    features: "Features",
    demo: "Demo",
    pricing: "Pricing",
    faq: "FAQ",
    guide: "Guide",
    cta: "Get started free",
    login: "Log in",
    menuOpen: "Open menu",
    menuClose: "Close menu",
    menuLabel: "Navigation",
  },
  hero: {
    badge: "Portfolio tracker · Stocks, ETFs, crypto",
    title: "Your whole portfolio, ",
    titleAccent: "at a glance",
    subtitle:
      "Stocks, ETFs, crypto and savings in one interactive treemap. Performance, dividends, allocation: it’s all there, for free.",
    ctaPrimary: "Get started free",
    ctaSecondary: "See the demo",
    trust: ["Free", "No credit card", "Hosted in France"],
    chips: ["Daily change", "Since purchase", "Upcoming dividends"],
    mockupAria:
      "Animated preview of a portfolio treemap: each rectangle is a position, its size is its value and its colour its daily performance.",
    mockupTotal: "Total value",
    mockupToday: "Today",
    legendUp: "Up",
    legendDown: "Down",
  },
  ticker: {
    label: "Already supported",
    srLabel: "Supported: ",
    items: [
      { name: "LVMH", code: "MC.PA", kind: "stock" },
      { name: "Air Liquide", code: "AI.PA", kind: "stock" },
      { name: "TotalEnergies", code: "TTE.PA", kind: "stock" },
      { name: "Apple", code: "AAPL", kind: "stock" },
      { name: "Microsoft", code: "MSFT", kind: "stock" },
      { name: "NVIDIA", code: "NVDA", kind: "stock" },
      { name: "Amundi MSCI World", code: "CW8", kind: "etf" },
      { name: "iShares Core S&P 500", code: "CSPX", kind: "etf" },
      { name: "Bitcoin", code: "BTC", kind: "crypto" },
      { name: "Ethereum", code: "ETH", kind: "crypto" },
      { name: "Solana", code: "SOL", kind: "crypto" },
      { name: "Gold (ETC)", kind: "etf" },
      { name: "Savings accounts", kind: "savings" },
      { name: "Life insurance", kind: "savings" },
      { name: "PEA", kind: "savings" },
      { name: "Brokerage account", kind: "savings" },
    ],
  },
  howItWorks: {
    kicker: "How it works",
    title: "Ready in three minutes",
    steps: [
      { title: "Create your account", desc: "30 seconds, by email or with Google. No credit card required." },
      {
        title: "Add your positions",
        desc: "Search by name, ISIN or ticker, or import your broker’s PDF statement (Trade Republic, Boursorama, EasyBourse, Degiro) or a CSV.",
      },
      { title: "Read your portfolio", desc: "Treemap, history, dividends, allocation: everything updates with the day’s prices." },
    ],
  },
  bento: {
    kicker: "Features",
    title: "All your tracking, in one place",
    subtitle: "Built for investors who want to understand their portfolio, not just endure it.",
    cards: {
      treemap: {
        title: "Treemap",
        desc: "Every position is a rectangle: its size is its weight, its colour its performance today or since purchase.",
      },
      history: {
        title: "History",
        desc: "Your portfolio day after day, compared with the MSCI World, CAC 40, S&P 500 or Bitcoin.",
      },
      dividends: {
        title: "Dividends",
        desc: "Past and upcoming dividends, bonus shares, yearly forecasts over 6 years.",
      },
      allocation: {
        title: "Allocation",
        desc: "Categories, sectors, countries, currencies and the weight of your top 5 holdings.",
      },
      wealth: {
        title: "Wealth",
        desc: "Savings accounts, life insurance, real estate… your off-market assets in the same view.",
      },
      simulation: {
        title: "Simulation",
        desc: "Compound interest, monthly contributions, a goal: your capital up to 30 years out.",
      },
    },
    chips: ["PDF / CSV import", "Read-only sharing", "20 display currencies", "Crypto yield (Binance Earn)"],
    premium: {
      title: "A space for each of your goals",
      desc: "Brokerage, retirement, crypto: organise your portfolios and catch up on what matters. €4.99/month, cancel anytime.",
      bullets: [
        "A portfolio for each account or goal",
        "AI summaries of news about your holdings",
        "Your assistants and tools connected via API/MCP",
        "Supported ETFs: analysis based on available data",
      ],
      cta: "See pricing",
    },
    viz: {
      portfolio: "Portfolio",
      benchmark: "MSCI World",
      upcoming: "Upcoming",
      past: "Paid",
      stocks: "Stocks",
      etf: "ETFs",
      crypto: "Crypto",
      gold: "Gold",
      savings: "Savings",
      realEstate: "Real estate",
      goal: "Goal",
      monthly: "€300/month",
      rate: "7%/year",
      total: "Value",
      yearlyDividends: "Dividends 2026",
      netWorth: "Net worth",
      ranges: ["1M", "3M", "1Y", "Max"],
    },
  },
  demo: {
    kicker: "Demo",
    title: "Try it, no account needed",
    subtitle: "A sample portfolio, the real features: hover, filter, change the period.",
    tabs: { treemap: "Treemap", history: "History" },
    daily: "Daily change",
    gainloss: "Gain / loss",
    filters: { all: "All", stock: "Stocks", crypto: "Crypto" },
    tooltipPrice: "Price:",
    tooltipDay: "Day:",
    tooltipPL: "P&L:",
    tooltipValue: "Value:",
    tapHint: "Tap a cell to see details",
    hint: "Sample data. Your portfolio will look like this from your first position.",
    cta: "Get started free",
    treemapLabel: "Demo treemap",
    chartLabel: "Demo history chart",
  },
  history: {
    title: "Portfolio history",
    subtitle: "Track the value of your positions day by day",
    portfolio: "Portfolio",
  },
  pricing: {
    kicker: "Pricing",
    title: "A portfolio for every goal",
    subtitle: "Start free with one portfolio. Premium adds unlimited portfolios, news summaries and connections to your tools.",
    freeBadge: "To get started",
    free: {
      name: "Free",
      price: "€0",
      period: "forever",
      tagline: "To track one portfolio, properly.",
      features: [
        "1 portfolio",
        "Treemap by position, category or sector",
        "History and benchmark indices",
        "Dividends, allocation, wealth",
        "Savings simulation",
        "PDF / CSV import",
        "Read-only sharing",
        "20 display currencies",
        "Web app, mobile and desktop",
      ],
      cta: "Get started free",
    },
    premium: {
      name: "Premium",
      price: "€4.99",
      period: "/month",
      badge: "No commitment",
      tagline: "Your brokerage, retirement and crypto accounts, each in its own space.",
      features: [
        "Everything in Free, plus:",
        "A portfolio for every account or goal, with no limit",
        "The key points from news about your holdings, summarised by AI",
        "Your portfolios accessible to your tools via API/MCP",
        "Also included: supported ETF analysis, with potentially partial coverage",
      ],
      cta: "Explore Premium",
      note: "Cancel anytime. You will confirm your subscription after signing in.",
    },
  },
  faqHome: {
    kicker: "FAQ",
    title: "Frequently asked questions",
    subtitle: "The short answers. The rest is in the full FAQ.",
    items: [
      {
        q: "Is Folioma really free?",
        a: "Yes. The free account has no time limit and needs no credit card: 1 portfolio, treemap, history, dividends, allocation, wealth, simulation, import and sharing. Premium (€4.99/month, cancel anytime) adds unlimited portfolios, AI news summaries and API/MCP connections. Companies analysis for supported ETFs is also included; coverage depends on the available data.",
      },
      {
        q: "Where is my data stored? Is it safe?",
        a: "Your data is hosted in France (o2switch), sent over HTTPS, and your password is stored hashed. Folioma never connects to your broker account: you enter or import your positions. Only asset codes are sent to price sources (Boursorama, Binance). If you authorise an API/MCP connection, the connected assistant or tool can access your synchronised data within the permissions you choose.",
      },
      {
        q: "Which assets and markets are supported?",
        a: "Stocks and ETFs listed on Euronext (Paris, Brussels, Amsterdam) and on US markets (NYSE, NASDAQ…) via Boursorama, cryptocurrencies via Binance (BTC, ETH, SOL…), gold (ETC), plus your off-market assets entered manually: savings accounts, life insurance, pension, real estate, cash.",
      },
      {
        q: "How do I import my portfolio?",
        a: "Export your broker’s PDF statement (Trade Republic, Boursorama, EasyBourse or Degiro) or a CSV with an ISIN column, then drop it into Folioma: positions are recognised and added in seconds. You can also enter everything by hand, by name, ISIN or ticker.",
      },
      {
        q: "Does Folioma work on mobile?",
        a: "Yes. The web app is designed for phones as much as desktops: add it to your home screen to open it in one tap. A dedicated mobile app is in the works.",
      },
    ],
    more: "See all questions",
  },
  finalCta: {
    title: "Finally see ",
    titleAccent: "where you stand.",
    subtitle: "Create your free account, add or import your positions: your treemap is ready in minutes.",
    cta: "Get started free",
    trust: "Free · No credit card · Hosted in France",
  },
  sticky: {
    cta: "Get started free",
    note: "Free · No card",
  },
  featuresSection: {
    title: "Features",
    multiPlatform: "On every screen",
    multiPlatformDesc: "A web app designed for phones as much as desktops; a dedicated mobile app is in the works.",
    treemap: "Interactive treemap",
    treemapDesc: "Your portfolio’s breakdown and performance at a glance, by position, category or sector.",
    multiPortfolio: "Portfolios",
    multiPortfolioDesc: "One portfolio on the free plan, unlimited with Premium: PEA, brokerage, crypto…",
    actionsCrypto: "Stocks, ETFs, crypto, gold",
    actionsCryptoDesc: "Euronext and US markets via Boursorama, cryptocurrencies via Binance, gold (ETC).",
    repartition: "Allocation",
    repartitionDesc: "Categories, sectors, countries, currencies and concentration. With Premium, company analysis for supported ETFs, based on available data.",
    rendementCrypto: "Crypto yield",
    rendementCryptoDesc: "Compare Binance Earn flexible and staking rates and estimate your income.",
    dividendes: "Dividends",
    dividendesDesc: "Calendar of past and upcoming dividends, bonus shares, yearly forecasts.",
    historique: "History",
    historiqueDesc: "Portfolio value day after day, compared with the MSCI World, CAC 40, S&P 500 or Bitcoin.",
    patrimoine: "Wealth",
    patrimoineDesc: "Savings accounts, life insurance, pension, real estate: your off-market assets in the same view.",
    simulation: "Simulation",
    simulationDesc: "Compound interest, monthly contributions and goals, up to 30 years.",
    importPartage: "Import and sharing",
    importPartageDesc: "PDF or CSV import from your broker; share a read-only view with a temporary link.",
  },
  featuresPage: {
    metaTitle: "Features — Folioma",
    metaDescription:
      "All Folioma features: interactive treemap, history and benchmarks, dividends, allocation, wealth, simulation, PDF/CSV import, sharing.",
    title: "All Folioma features",
    subtitle: "A complete tool to track your stock, crypto and savings portfolio in one place.",
    multiPlatformLong:
      "Folioma runs in your browser, on desktop and phone, at app.folioma.com. Add it to your home screen to open it in one tap. A dedicated mobile app is in the works. With an account, your data syncs across all your devices.",
    treemapLong:
      "The treemap gives an instant overview of your portfolio. Each position is a rectangle proportional to its value, coloured by its performance today or since purchase. Group by position, category or sector, show logos, hover a cell to see price, change and gain or loss, then click to drill down.",
    multiPortfolioLong:
      "The free account includes one portfolio, created automatically at signup. With Premium, create as many as you need (PEA, brokerage, crypto, kids…) and switch between them in one click.",
    actionsCryptoLong:
      "Folioma supports stocks and ETFs listed on Euronext (Paris, Brussels, Amsterdam) and on US markets (NYSE, NASDAQ…) via Boursorama, major cryptocurrencies via Binance (BTC, ETH, SOL, ADA, XRP…) and gold (ETC). Search by name, ISIN or ticker. Prices are refreshed throughout the day.",
    repartitionLong:
      "The Allocation view shows your asset categories, sectors, countries and listing currencies, plus the weight of your top 5 holdings. With Premium, open Companies to add your direct holdings to the published weights of supported ETFs (Amundi PEA Monde, Amundi MSCI World, WPEA, Amundi PEA S&P 500, iShares Core MSCI World, iShares Core S&P 500). Spot overlaps and inspect each contribution, its source and date. Compositions may be partial: coverage and the unanalysed share stay visible.",
    rendementCryptoLong:
      "For each cryptocurrency in your portfolio, Folioma fetches Binance Earn rates and compares the available options: flexible savings and fixed-term staking. Pick a strategy per asset and estimate your potential income per day, month or year.",
    dividendesLong:
      "The dividend calendar groups past and upcoming distributions from your stocks, month by month: cash dividends, bonus shares and spin-offs. Each entry shows the ex-date, payment date, amount per share and the projected total based on your holdings. Forecasts and up to 6 years of history help you estimate your income.",
    historiqueLong:
      "Every night, Folioma records your portfolio’s value. See its evolution over 1 month, 3 months, 6 months, 1 year or since inception, position by position, and compare it with the MSCI World, CAC 40, S&P 500 or Bitcoin.",
    patrimoineLong:
      "Add your off-market assets manually: savings accounts (Livret A, LDDS, LEP, PEL), cash, life insurance, pension, real estate. Your full wealth appears in the allocation alongside your securities.",
    simulationLong:
      "Project your capital up to 30 years out: compound interest, monthly contributions, a goal to reach. Save your scenario and adjust it over time.",
    importPartageLong:
      "Import your broker’s PDF statement (Trade Republic, Boursorama, EasyBourse, Degiro) or a CSV with an ISIN column. Share a read-only view of your portfolio with a link valid 7, 30 or 90 days, or permanent, revocable at any time. Display everything in your choice of 20 currencies.",
    ctaTitle: "Ready to see your portfolio differently?",
    ctaSubtitle: "Free account, no credit card. Your positions show up as a treemap in minutes.",
    cta: "Get started free",
  },
  faq: {
    metaTitle: "Frequently asked questions — Folioma",
    metaDescription:
      "Frequently asked questions about Folioma: free vs Premium, data security, supported stocks, ETFs and cryptos, import, mobile.",
    title: "Frequently asked questions",
    subtitle: "Everything you need to know about Folioma, the treemap portfolio tracker.",
    items: [
      {
        q: "How do I visualise my stock portfolio with Folioma?",
        a: "Create a free account at app.folioma.com, then add your positions (stocks, ETFs, cryptos) with the number of shares and your cost basis, or import your broker statement. Folioma instantly generates an interactive treemap of your portfolio’s composition and performance.",
      },
      {
        q: "Is Folioma free?",
        a: "Yes, the free account has no time limit and no credit card: 1 portfolio, treemap, history and benchmarks, dividends, allocation, wealth, simulation, import and sharing. Premium, at €4.99 per month with no commitment, adds unlimited portfolios, AI news summaries and API/MCP connections. Companies analysis for supported ETFs is also included; coverage depends on the available data.",
      },
      {
        q: "Which stocks, ETFs and cryptos are supported?",
        a: "Stocks and ETFs listed on Euronext (Paris, Brussels, Amsterdam) and on US markets (NYSE, NASDAQ…) via Boursorama, major cryptocurrencies (BTC, ETH, SOL, ADA, XRP, DOGE…) via the Binance API, and gold (ETC). Prices are refreshed throughout the day.",
      },
      {
        q: "Is my data safe?",
        a: "Your data is hosted in France (o2switch), sent over HTTPS, and your password is stored hashed. Folioma never connects to your broker account. folioma.com and the app measure their audience with their own tools, without an advertising pixel, and detailed tracking is only enabled with your consent. Portfolio data is always excluded.",
      },
      {
        q: "What is a treemap and why use one?",
        a: "A treemap shows data as nested rectangles. For a portfolio, each rectangle is a position: its size is proportional to its value and its colour shows its performance. You can see at a glance which holdings weigh the most and which perform best.",
      },
      {
        q: "How do I import my portfolio?",
        a: "From the Portfolio tab, click Import and drop your broker’s PDF statement (Trade Republic, Boursorama, EasyBourse, Degiro) or a CSV with an ISIN column. Check the recognised positions, then confirm.",
      },
      {
        q: "Can I create several portfolios?",
        a: "The free account includes one portfolio. With Premium, create as many as you like from the portfolio name at the top of the screen, then “New portfolio”, and switch between them in one click.",
      },
      {
        q: "Can I share my portfolio?",
        a: "Yes, with a public read-only link valid 7, 30 or 90 days or permanent, which you can revoke at any time. Amounts can be shown in the currency of your choice.",
      },
      {
        q: "Does Folioma work on mobile?",
        a: "Yes. The web app is designed for phones as much as desktops: add it to your home screen to open it in one tap. A dedicated mobile app is in the works.",
      },
      {
        q: "What does the Premium company analysis show for ETFs?",
        a: "It adds your direct stocks to the published exposure of supported ETFs in the selected portfolio. Details show the sources, their dates and the unanalysed share. Synthetic ETFs use the companies of their index, never the physical basket held. Coverage and identity matching may be partial; not every overlap is necessarily detected.",
      },
    ],
    ctaTitle: "Another question? Try it, it’s free.",
    cta: "Get started free",
  },
  guide: {
    metaTitle: "Guide — How to use Folioma",
    metaDescription:
      "Learn to use Folioma step by step: account creation, first portfolio, adding or importing stocks, ETFs and cryptos, reading the treemap, tracking performance.",
    title: "Quick start guide",
    subtitle: "Set up Folioma and start visualising your portfolio in minutes.",
    steps: [
      {
        title: "Create your account",
        content: "Go to app.folioma.com and create a free account, by email or with Google. No credit card is required.",
      },
      {
        title: "Your first portfolio",
        content:
          "A portfolio named “Mon portefeuille” is created automatically. Rename it if you like (for example “PEA” or “Crypto”). With Premium, you can create more.",
      },
      {
        title: "Add your assets",
        content:
          "Click “Add an asset” and search by name, ISIN or ticker, then enter the number of shares and your average cost. Faster: “Import” accepts your broker’s PDF statement or a CSV.",
      },
      {
        title: "Read the treemap",
        content:
          "Each rectangle is a position: the larger it is, the more it weighs in your portfolio. Colour shows performance (green up, red down), today or since purchase. Hover or tap a cell for details.",
      },
      {
        title: "Track your performance",
        content:
          "The History tab shows your portfolio over 1 month, 3 months, 6 months, 1 year or since inception, compared with the MSCI World, CAC 40, S&P 500 or Bitcoin. The Dividends and Allocation tabs complete the picture.",
      },
    ],
    ctaTitle: "Ready to get started?",
    ctaSubtitle: "Create your free account and add your first asset in a few clicks.",
    cta: "Get started free",
  },
  privacy: {
    metaTitle: "Privacy Policy — Folioma",
    metaDescription: "Folioma privacy policy: data collection, security, cookies, and account deletion.",
    back: "← Back",
    title: "Privacy Policy",
    updated: "Last updated: December 3, 2026",
    content: `<h2>1. Introduction</h2>
<p>Folioma includes the folioma.com marketing website, a web app and a mobile app that let you visualize your stock and crypto portfolio as an interactive treemap. This policy describes how your data is collected, used, and shared.</p>

<h2>2. Data collected</h2>

<h3>2.1 Offline mode (no account)</h3>
<p>When you use the mobile app without creating an account, all your data stays stored locally on your device. No data is sent to our servers. The data involved is:</p>
<ul>
<li>Your portfolios (names, positions, quantities, cost basis)</li>
<li>Daily snapshot history</li>
<li>Your display preferences</li>
</ul>

<h3>2.2 Connected mode (with account)</h3>
<p>If you create an account, the following data is collected and stored on our servers:</p>
<ul>
<li><strong>Email address</strong> — used for authentication</li>
<li><strong>Password</strong> — stored as a hash, never in plain text</li>
<li><strong>Portfolio data</strong> — positions, history, and synced snapshots</li>
<li><strong>Authentication tokens (JWT)</strong> — stored locally to maintain your session</li>
</ul>

<h3>2.3 Audience measurement and traffic sources</h3>
<p>Folioma counts page views on the marketing site and web app without cookies or visitor identifiers, including before you make a choice and after refusal. Only daily totals by site and generic page are kept for 90 days. This counter stores no IP address, account or session identifier, browser fingerprint, or URL parameters; it does not reconstruct individual journeys or share these statistics with third parties. Reloading counts as another page view.</p>
<p>With your audience measurement consent, Folioma measures pages and tabs viewed, clicks to the app, registrations and returning users. Browser and session identifiers connect visits across folioma.com and app.folioma.com. Attribution also stores the public landing page without its query parameters or fragment. It retains the last non-direct source for seven days and freezes it at registration. Navigation events are kept for 90 days on our server in France; the dashboard shows aggregate statistics only. These events exclude form content and portfolio data.</p>
<p>Totals of accounts created and subscription payments come from our service records, independently of your audience measurement choice.</p>

<h2>3. Third-party services</h2>
<p>Folioma queries the following third-party services to fetch real-time prices. No personal data is shared with them:</p>
<ul>
<li><strong>Boursorama</strong> (boursorama.com) — French stock market prices</li>
<li><strong>Binance</strong> (data-api.binance.vision) — cryptocurrency prices</li>
</ul>
<p>These requests only contain the asset codes you track (ISIN codes or crypto symbols). No personal information is shared with these services.</p>
<p>Audience measurement on the marketing website and web app is handled by Folioma on its own servers.</p>

<h2>4. Hosting and storage</h2>
<p>Connected users' data is hosted on an o2switch server (France). The database uses PostgreSQL. Communications are encrypted via HTTPS.</p>

<h2>5. Data sharing</h2>
<p>Audience statistics remain on Folioma’s servers. The tracking described here does not load an advertising pixel or send conversions to Meta. Sources and campaigns are identified from parameters in visited links when available. Form contents and portfolio composition and values are excluded from this tracking. Navigation tracking does not cover the mobile app.</p>

<h2>6. Cookies and preferences</h2>
<p>Detailed navigation analysis using cookies is optional and disabled until you consent. You can refuse it and change or withdraw consent at any time through “Privacy”, available on the marketing site and in the web app’s Account page. Your preference is shared across folioma.com and app.folioma.com and retained for six months. Visits expire after 30 minutes of inactivity and attribution after seven days. Withdrawal stops detailed analysis and removes the browser’s visit and attribution identifiers. The anonymous page-view counter continues without cookies.</p>

<h2>7. Data deletion</h2>
<ul>
<li><strong>Offline mode:</strong> uninstall the mobile app to delete all local data.</li>
<li><strong>Connected mode:</strong> contact us by email to request deletion of your account and all associated data.</li>
</ul>

<h2>8. Contact</h2>
<p>For any privacy-related questions, contact us at: <a href="mailto:contact@folioma.com">contact@folioma.com</a></p>`,
  },
  footer: {
    tagline: "The portfolio tracker you can read at a glance.",
    product: "Product",
    resources: "Resources",
    account: "Account",
    features: "Features",
    demo: "Demo",
    pricing: "Pricing",
    guide: "Guide",
    faq: "FAQ",
    privacy: "Privacy Policy",
    contact: "Contact",
    register: "Create an account",
    login: "Log in",
    copy: "© {year} Folioma. All rights reserved.",
    madeIn: "Hosted in France",
  },
  meta: {
    homeTitle: "Folioma — Portfolio tracker for stocks, ETFs and crypto",
    homeDescription:
      "See your portfolio as a treemap: stocks, ETFs, crypto and savings. History, dividends, allocation, PDF import. Free, no credit card required.",
  },
};
