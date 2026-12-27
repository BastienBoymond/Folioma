import type { Translations } from "./types";

export const fr: Translations = {
  nav: {
    features: "Fonctionnalités",
    demo: "Démo",
    pricing: "Tarifs",
    faq: "FAQ",
    guide: "Guide",
    cta: "Commencer gratuitement",
    login: "Se connecter",
    menuOpen: "Ouvrir le menu",
    menuClose: "Fermer le menu",
    menuLabel: "Navigation",
  },
  hero: {
    badge: "Suivi de portefeuille · PEA, CTO, crypto",
    title: "Tout votre portefeuille, ",
    titleAccent: "d’un seul regard",
    subtitle:
      "Actions, ETF, crypto et épargne réunis dans une treemap interactive. Performance, dividendes, répartition : tout est là, gratuitement.",
    ctaPrimary: "Commencer gratuitement",
    ctaSecondary: "Voir la démo",
    trust: ["Gratuit", "Sans carte bancaire", "Hébergé en France"],
    chips: ["Variation du jour", "Depuis l’achat", "Dividendes à venir"],
    mockupAria:
      "Aperçu animé d’une treemap de portefeuille : chaque rectangle est une position, sa taille représente sa valeur et sa couleur sa performance du jour.",
    mockupTotal: "Valeur totale",
    mockupToday: "Aujourd’hui",
    legendUp: "Hausse",
    legendDown: "Baisse",
  },
  ticker: {
    label: "Déjà pris en charge",
    srLabel: "Pris en charge : ",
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
      { name: "Or (ETC)", kind: "etf" },
      { name: "Livret A", kind: "savings" },
      { name: "Assurance-vie", kind: "savings" },
      { name: "PEA", kind: "savings" },
      { name: "Compte-titres", kind: "savings" },
    ],
  },
  howItWorks: {
    kicker: "Comment ça marche",
    title: "Prêt en trois minutes",
    steps: [
      {
        title: "Créez votre compte",
        desc: "30 secondes, par e-mail ou avec Google. Aucune carte bancaire demandée.",
      },
      {
        title: "Ajoutez vos positions",
        desc: "Recherchez par nom, ISIN ou symbole, ou importez le relevé PDF de votre courtier (Trade Republic, Boursorama, EasyBourse, Degiro) ou un CSV.",
      },
      {
        title: "Lisez votre portefeuille",
        desc: "Treemap, historique, dividendes, répartition : tout se met à jour avec les cours du jour.",
      },
    ],
  },
  bento: {
    kicker: "Fonctionnalités",
    title: "Tout votre suivi, au même endroit",
    subtitle: "Conçu pour les investisseurs qui veulent comprendre leur portefeuille, pas le subir.",
    cards: {
      treemap: {
        title: "Treemap",
        desc: "Chaque position est un rectangle : sa taille, c’est son poids ; sa couleur, sa performance du jour ou depuis l’achat.",
      },
      history: {
        title: "Historique",
        desc: "Votre portefeuille jour après jour, comparé au MSCI World, au CAC 40, au S&P 500 ou au Bitcoin.",
      },
      dividends: {
        title: "Dividendes",
        desc: "Dividendes passés et à venir, actions gratuites, prévisions annuelles sur 6 ans.",
      },
      allocation: {
        title: "Répartition",
        desc: "Catégories, secteurs, pays, devises et poids de vos 5 premières lignes.",
      },
      wealth: {
        title: "Patrimoine",
        desc: "Livret A, assurance-vie, immobilier… vos actifs hors bourse dans la même vue.",
      },
      simulation: {
        title: "Simulation",
        desc: "Intérêts composés, versements mensuels, objectif : votre capital jusqu’à 30 ans.",
      },
    },
    chips: ["Import PDF / CSV", "Partage en lecture seule", "20 devises d’affichage", "Rendement crypto (Binance Earn)"],
    premium: {
      title: "Un espace pour chacun de vos projets",
      desc: "PEA, compte-titres, crypto : organisez vos suivis et retrouvez l’essentiel. 4,99 €/mois, sans engagement.",
      bullets: [
        "Un portefeuille pour chaque compte ou projet",
        "Les actualités de vos titres résumées par l’IA",
        "Vos assistants et outils connectés via API/MCP",
        "ETF compatibles : analyse selon les données disponibles",
      ],
      cta: "Voir les tarifs",
    },
    viz: {
      portfolio: "Portefeuille",
      benchmark: "MSCI World",
      upcoming: "À venir",
      past: "Versés",
      stocks: "Actions",
      etf: "ETF",
      crypto: "Crypto",
      gold: "Or",
      savings: "Livret A · LDDS",
      realEstate: "Immobilier",
      goal: "Objectif",
      monthly: "300 €/mois",
      rate: "7 %/an",
      total: "Valeur",
      yearlyDividends: "Dividendes 2026",
      netWorth: "Patrimoine",
      ranges: ["1M", "3M", "1A", "Max"],
    },
  },
  demo: {
    kicker: "Démo",
    title: "Essayez, sans compte",
    subtitle: "Un portefeuille fictif, les vraies fonctionnalités : survolez, filtrez, changez de période.",
    tabs: { treemap: "Treemap", history: "Historique" },
    daily: "Variation du jour",
    gainloss: "Plus / moins-value",
    filters: { all: "Tous", stock: "Actions", crypto: "Crypto" },
    tooltipPrice: "Cours :",
    tooltipDay: "Jour :",
    tooltipPL: "P&L :",
    tooltipValue: "Valeur :",
    tapHint: "Touchez une cellule pour voir le détail",
    hint: "Données fictives. Votre portefeuille s’affichera ainsi dès votre premier actif.",
    cta: "Commencer gratuitement",
    treemapLabel: "Treemap de démonstration",
    chartLabel: "Historique de démonstration",
  },
  history: {
    title: "Historique du portefeuille",
    subtitle: "Suivez l’évolution de la valeur de vos positions jour après jour",
    portfolio: "Portefeuille",
  },
  pricing: {
    kicker: "Tarifs",
    title: "À chaque projet, son portefeuille",
    subtitle: "Commencez gratuitement avec un portefeuille. Premium ajoute les portefeuilles illimités, les résumés d’actualité et les connexions à vos outils.",
    freeBadge: "Pour commencer",
    free: {
      name: "Gratuit",
      price: "0 €",
      period: "pour toujours",
      tagline: "Pour suivre un portefeuille, sérieusement.",
      features: [
        "1 portefeuille",
        "Treemap par position, catégorie ou secteur",
        "Historique et indices de comparaison",
        "Dividendes, répartition, patrimoine",
        "Simulation d’épargne",
        "Import PDF / CSV",
        "Partage en lecture seule",
        "20 devises d’affichage",
        "Application web, mobile et ordinateur",
      ],
      cta: "Commencer gratuitement",
    },
    premium: {
      name: "Premium",
      price: "4,99 €",
      period: "/mois",
      badge: "Sans engagement",
      tagline: "Votre PEA, votre compte-titres et vos cryptos, chacun dans son espace.",
      features: [
        "Tout le gratuit, plus :",
        "Un portefeuille pour chaque compte ou projet, sans limite",
        "Les points clés de l’actualité de vos titres, résumés par l’IA",
        "Vos portefeuilles accessibles à vos outils via API/MCP",
        "En complément : analyse des ETF pris en charge, couverture partielle possible",
      ],
      cta: "Découvrir Premium",
      note: "Résiliable à tout moment. Vous confirmerez votre abonnement après connexion.",
    },
  },
  faqHome: {
    kicker: "FAQ",
    title: "Questions fréquentes",
    subtitle: "Les réponses courtes. Le reste est dans la FAQ complète.",
    items: [
      {
        q: "Folioma est-il vraiment gratuit ?",
        a: "Oui. Le compte gratuit n’a pas de limite de durée et ne demande aucune carte bancaire : 1 portefeuille, treemap, historique, dividendes, répartition, patrimoine, simulation, import et partage. Premium (4,99 €/mois, sans engagement) ajoute les portefeuilles illimités, les résumés IA de l’actualité et les connexions API/MCP. L’analyse Entreprises des ETF pris en charge est aussi incluse ; sa couverture dépend des données disponibles.",
      },
      {
        q: "Où sont stockées mes données ? Sont-elles en sécurité ?",
        a: "Vos données sont hébergées en France (o2switch), transmises en HTTPS, et votre mot de passe est stocké sous forme hachée. Folioma ne se connecte jamais à votre compte courtier : vous saisissez ou importez vos positions. Seuls les codes des actifs sont envoyés aux sources de cours (Boursorama, Binance). Si vous autorisez une connexion API/MCP, l’assistant ou l’outil connecté peut accéder à vos données synchronisées selon les permissions choisies.",
      },
      {
        q: "Quels actifs et quels marchés sont pris en charge ?",
        a: "Les actions et ETF cotés sur Euronext (Paris, Bruxelles, Amsterdam) et sur les marchés américains (NYSE, NASDAQ…) via Boursorama, les cryptomonnaies via Binance (BTC, ETH, SOL…), l’or (ETC), et vos actifs hors bourse en saisie manuelle : Livret A, LDDS, LEP, PEL, assurance-vie, retraite, immobilier, liquidités.",
      },
      {
        q: "Comment importer mon portefeuille ?",
        a: "Exportez le relevé PDF de votre courtier (Trade Republic, Boursorama, EasyBourse ou Degiro) ou un fichier CSV avec une colonne ISIN, puis déposez-le dans Folioma : les positions sont reconnues et ajoutées en quelques secondes. Vous pouvez aussi tout saisir à la main, par nom, ISIN ou symbole.",
      },
      {
        q: "Folioma fonctionne-t-il sur mobile ?",
        a: "Oui. L’application web est conçue pour le téléphone comme pour l’ordinateur : ajoutez-la à votre écran d’accueil pour la retrouver en un geste. Une application mobile dédiée est en préparation.",
      },
    ],
    more: "Voir toutes les questions",
  },
  finalCta: {
    title: "Voyez enfin ",
    titleAccent: "où vous en êtes.",
    subtitle: "Créez votre compte gratuit, ajoutez ou importez vos positions : votre treemap est prête en quelques minutes.",
    cta: "Commencer gratuitement",
    trust: "Gratuit · Sans carte bancaire · Hébergé en France",
  },
  sticky: {
    cta: "Commencer gratuitement",
    note: "Gratuit · Sans CB",
  },
  featuresSection: {
    title: "Fonctionnalités",
    multiPlatform: "Sur tous vos écrans",
    multiPlatformDesc: "Application web pensée pour le téléphone comme pour l’ordinateur ; application mobile en préparation.",
    treemap: "Treemap interactive",
    treemapDesc: "La répartition et la performance de votre portefeuille d’un seul regard, par position, catégorie ou secteur.",
    multiPortfolio: "Portefeuilles",
    multiPortfolioDesc: "Un portefeuille avec le compte gratuit, illimités avec Premium : PEA, compte-titres, crypto…",
    actionsCrypto: "Actions, ETF, crypto, or",
    actionsCryptoDesc: "Euronext et marchés américains via Boursorama, cryptomonnaies via Binance, or (ETC).",
    repartition: "Répartition",
    repartitionDesc: "Catégories, secteurs, pays, devises et concentration. Avec Premium, une analyse des entreprises des ETF pris en charge, selon les données disponibles.",
    rendementCrypto: "Rendement crypto",
    rendementCryptoDesc: "Comparez les taux d’épargne flexible et de staking Binance Earn et estimez vos revenus.",
    dividendes: "Dividendes",
    dividendesDesc: "Calendrier des dividendes passés et à venir, actions gratuites, prévisions annuelles.",
    historique: "Historique",
    historiqueDesc: "Valeur du portefeuille jour après jour, comparée au MSCI World, au CAC 40, au S&P 500 ou au Bitcoin.",
    patrimoine: "Patrimoine",
    patrimoineDesc: "Livret A, LDDS, LEP, PEL, assurance-vie, retraite, immobilier : vos actifs hors bourse, dans la même vue.",
    simulation: "Simulation",
    simulationDesc: "Intérêts composés, versements mensuels et objectifs, jusqu’à 30 ans.",
    importPartage: "Import et partage",
    importPartageDesc: "Import PDF ou CSV depuis votre courtier ; partage d’une vue en lecture seule par lien temporaire.",
  },
  featuresPage: {
    metaTitle: "Fonctionnalités — Folioma",
    metaDescription:
      "Toutes les fonctionnalités de Folioma : treemap interactive, historique et indices, dividendes, répartition, patrimoine, simulation, import PDF/CSV, partage.",
    title: "Toutes les fonctionnalités de Folioma",
    subtitle: "Un outil complet pour suivre votre portefeuille boursier, crypto et votre épargne, au même endroit.",
    multiPlatformLong:
      "Folioma fonctionne dans votre navigateur, sur ordinateur comme sur téléphone, à l’adresse app.folioma.com. Ajoutez-la à votre écran d’accueil pour la retrouver en un geste. Une application mobile dédiée est en préparation. Avec un compte, vos données sont synchronisées entre tous vos appareils.",
    treemapLong:
      "La treemap donne une vue d’ensemble instantanée de votre portefeuille. Chaque position est un rectangle proportionnel à sa valeur, coloré selon sa performance du jour ou depuis l’achat. Regroupez par position, catégorie ou secteur, affichez les logos, survolez une cellule pour voir le cours, la variation et la plus ou moins-value, puis cliquez pour entrer dans le détail.",
    multiPortfolioLong:
      "Le compte gratuit comprend un portefeuille, créé automatiquement à l’inscription. Avec Premium, créez autant de portefeuilles que nécessaire (PEA, compte-titres, crypto, enfants…) et basculez de l’un à l’autre en un clic.",
    actionsCryptoLong:
      "Folioma prend en charge les actions et ETF cotés sur Euronext (Paris, Bruxelles, Amsterdam) et sur les marchés américains (NYSE, NASDAQ…) via Boursorama, les principales cryptomonnaies via Binance (BTC, ETH, SOL, ADA, XRP…) ainsi que l’or (ETC). Recherchez par nom, code ISIN ou symbole. Les cours sont actualisés au fil de la journée.",
    repartitionLong:
      "La vue Répartition présente vos catégories d’actifs, secteurs, pays et devises de cotation, ainsi que le poids de vos 5 premières lignes. Avec Premium, ouvrez Entreprises pour additionner vos détentions directes et les pondérations publiées des ETF pris en charge (Amundi PEA Monde, Amundi MSCI World, WPEA, Amundi PEA S&P 500, iShares Core MSCI World, iShares Core S&P 500). Repérez les recoupements et consultez chaque contribution, sa source et sa date. Les compositions peuvent être partielles : la couverture et la part non analysée restent visibles.",
    rendementCryptoLong:
      "Pour chaque cryptomonnaie de votre portefeuille, Folioma interroge les taux Binance Earn et compare les options disponibles : épargne flexible et staking à durée fixe. Sélectionnez la stratégie par actif et estimez vos revenus potentiels par jour, par mois ou par an.",
    dividendesLong:
      "Le calendrier des dividendes regroupe les distributions passées et à venir de vos actions, mois par mois : dividendes en espèces, actions gratuites et spin-offs. Chaque entrée affiche la date de détachement, la date de versement, le montant par action et le total projeté selon vos parts. Les prévisions et jusqu’à 6 ans d’historique vous aident à estimer vos revenus.",
    historiqueLong:
      "Chaque nuit, Folioma enregistre la valeur de votre portefeuille. Visualisez son évolution sur 1 mois, 3 mois, 6 mois, 1 an ou depuis le début, position par position, et comparez-la au MSCI World, au CAC 40, au S&P 500 ou au Bitcoin.",
    patrimoineLong:
      "Ajoutez vos actifs hors bourse en saisie manuelle : Livret A, LDDS, LEP, PEL, épargne, liquidités, assurance-vie, épargne retraite, immobilier. Votre patrimoine complet apparaît dans la répartition, aux côtés de vos titres.",
    simulationLong:
      "Projetez votre capital jusqu’à 30 ans : intérêts composés, versements mensuels, objectif à atteindre. Enregistrez votre scénario et ajustez-le au fil du temps.",
    importPartageLong:
      "Importez le relevé PDF de votre courtier (Trade Republic, Boursorama, EasyBourse, Degiro) ou un CSV comportant une colonne ISIN. Partagez une vue en lecture seule de votre portefeuille via un lien valable 7, 30 ou 90 jours, ou permanent, révocable à tout moment. Affichez le tout dans la devise de votre choix parmi 20.",
    ctaTitle: "Prêt à voir votre portefeuille autrement ?",
    ctaSubtitle: "Compte gratuit, sans carte bancaire. Vos positions apparaissent en treemap en quelques minutes.",
    cta: "Commencer gratuitement",
  },
  faq: {
    metaTitle: "FAQ — Folioma",
    metaDescription:
      "Questions fréquentes sur Folioma : gratuit ou Premium, sécurité des données, actions, ETF et cryptos pris en charge, import, mobile.",
    title: "Questions fréquentes",
    subtitle: "Tout ce que vous devez savoir sur Folioma, le suivi de portefeuille en treemap.",
    items: [
      {
        q: "Comment visualiser mon portefeuille boursier avec Folioma ?",
        a: "Créez un compte gratuit sur app.folioma.com, puis ajoutez vos positions (actions, ETF, cryptos) avec le nombre de parts et votre prix de revient, ou importez le relevé de votre courtier. Folioma génère aussitôt une treemap interactive qui représente la composition et la performance de votre portefeuille.",
      },
      {
        q: "Folioma est-il gratuit ?",
        a: "Oui, le compte gratuit est sans limite de durée et sans carte bancaire : 1 portefeuille, treemap, historique et indices de comparaison, dividendes, répartition, patrimoine, simulation, import et partage. Premium, à 4,99 € par mois sans engagement, ajoute les portefeuilles illimités, les résumés IA de l’actualité et les connexions API/MCP. L’analyse Entreprises des ETF pris en charge est aussi incluse ; sa couverture dépend des données disponibles.",
      },
      {
        q: "Quelles actions, ETF et cryptos sont pris en charge ?",
        a: "Les actions et ETF cotés sur Euronext (Paris, Bruxelles, Amsterdam) et sur les marchés américains (NYSE, NASDAQ…) via Boursorama, les principales cryptomonnaies (BTC, ETH, SOL, ADA, XRP, DOGE…) via l’API Binance, et l’or (ETC). Les cours sont actualisés au fil de la journée.",
      },
      {
        q: "Mes données sont-elles en sécurité ?",
        a: "Vos données sont hébergées en France (o2switch), transmises en HTTPS, et votre mot de passe est stocké sous forme hachée. Folioma ne se connecte jamais à votre compte courtier. Le site folioma.com et l’application mesurent leur audience avec leurs propres outils, sans pixel publicitaire, et le suivi détaillé n’est activé qu’avec votre accord. Les données de portefeuille en sont toujours exclues.",
      },
      {
        q: "Qu’est-ce qu’une treemap et pourquoi l’utiliser ?",
        a: "Une treemap représente des données sous forme de rectangles imbriqués. Pour un portefeuille, chaque rectangle est une position : sa taille est proportionnelle à sa valeur et sa couleur indique sa performance. On voit ainsi d’un seul regard quelles lignes pèsent le plus et lesquelles performent le mieux.",
      },
      {
        q: "Comment importer mon portefeuille ?",
        a: "Depuis l’onglet Portefeuille, cliquez sur Importer puis déposez le relevé PDF de votre courtier (Trade Republic, Boursorama, EasyBourse, Degiro) ou un CSV avec une colonne ISIN. Vérifiez les positions reconnues, puis validez.",
      },
      {
        q: "Puis-je créer plusieurs portefeuilles ?",
        a: "Le compte gratuit comprend un portefeuille. Avec Premium, créez-en autant que vous le souhaitez depuis le nom du portefeuille en haut de l’écran, puis « Nouveau portefeuille », et basculez entre eux en un clic.",
      },
      {
        q: "Puis-je partager mon portefeuille ?",
        a: "Oui, via un lien public en lecture seule, valable 7, 30 ou 90 jours ou permanent, que vous pouvez révoquer à tout moment. Les montants peuvent être affichés dans la devise de votre choix.",
      },
      {
        q: "Folioma fonctionne-t-il sur mobile ?",
        a: "Oui. L’application web est conçue pour le téléphone comme pour l’ordinateur : ajoutez-la à votre écran d’accueil pour la retrouver en un geste. Une application mobile dédiée est en préparation.",
      },
      {
        q: "Que montre l’analyse Premium des entreprises dans les ETF ?",
        a: "Elle additionne vos actions directes et l’exposition publiée des ETF pris en charge dans le portefeuille sélectionné. Les détails indiquent les sources, leurs dates et la part non analysée. Les ETF synthétiques utilisent les entreprises de leur indice, jamais le panier physique détenu. La couverture et le rapprochement des identités peuvent être partiels ; tous les recoupements ne sont pas nécessairement détectés.",
      },
    ],
    ctaTitle: "Une autre question ? Essayez, c’est gratuit.",
    cta: "Commencer gratuitement",
  },
  guide: {
    metaTitle: "Guide — Comment utiliser Folioma",
    metaDescription:
      "Apprenez à utiliser Folioma étape par étape : création du compte, premier portefeuille, ajout ou import d’actions, ETF et cryptos, lecture de la treemap, suivi des performances.",
    title: "Guide de démarrage rapide",
    subtitle: "Configurez Folioma et commencez à visualiser votre portefeuille en quelques minutes.",
    steps: [
      {
        title: "Créez votre compte",
        content:
          "Rendez-vous sur app.folioma.com et créez un compte gratuit, par e-mail ou avec Google. Aucune carte bancaire n’est demandée.",
      },
      {
        title: "Votre premier portefeuille",
        content:
          "Un portefeuille « Mon portefeuille » est créé automatiquement. Renommez-le si vous le souhaitez (par exemple « PEA » ou « Crypto »). Avec Premium, vous pourrez en créer d’autres.",
      },
      {
        title: "Ajoutez vos actifs",
        content:
          "Cliquez sur « Ajouter un actif » et recherchez par nom, code ISIN ou symbole, puis renseignez le nombre de parts et votre prix de revient moyen. Plus rapide : « Importer » accepte le relevé PDF de votre courtier ou un CSV.",
      },
      {
        title: "Lisez la treemap",
        content:
          "Chaque rectangle représente une position : plus il est grand, plus elle pèse dans votre portefeuille. La couleur indique la performance (vert en hausse, rouge en baisse), du jour ou depuis l’achat. Survolez ou touchez une cellule pour voir les détails.",
      },
      {
        title: "Suivez vos performances",
        content:
          "L’onglet Historique montre l’évolution de votre portefeuille sur 1 mois, 3 mois, 6 mois, 1 an ou depuis le début, avec comparaison au MSCI World, au CAC 40, au S&P 500 ou au Bitcoin. Les onglets Dividendes et Répartition complètent la lecture.",
      },
    ],
    ctaTitle: "Prêt à commencer ?",
    ctaSubtitle: "Créez votre compte gratuit et ajoutez votre premier actif en quelques clics.",
    cta: "Commencer gratuitement",
  },
  privacy: {
    metaTitle: "Politique de confidentialité — Folioma",
    metaDescription:
      "Politique de confidentialité de Folioma : collecte de données, sécurité, cookies et suppression de compte.",
    back: "← Retour",
    title: "Politique de confidentialité",
    updated: "Dernière mise à jour : 3 décembre 2026",
    content: `<h2>1. Introduction</h2>
<p>Folioma comprend le site vitrine folioma.com, une application web et une application mobile permettant de visualiser un portefeuille boursier et crypto sous forme de treemap. La présente politique décrit comment vos données sont collectées, utilisées et partagées.</p>

<h2>2. Données collectées</h2>

<h3>2.1 Mode hors ligne (sans compte)</h3>
<p>Lorsque vous utilisez l’application mobile sans créer de compte, toutes vos données restent stockées localement sur votre appareil. Aucune donnée n’est transmise à nos serveurs. Les données concernées sont :</p>
<ul>
<li>Vos portefeuilles (noms, positions, quantités, prix de revient)</li>
<li>L’historique des snapshots quotidiens</li>
<li>Vos préférences d’affichage</li>
</ul>

<h3>2.2 Mode connecté (avec compte)</h3>
<p>Si vous créez un compte, les données suivantes sont collectées et stockées sur nos serveurs :</p>
<ul>
<li><strong>Adresse e-mail</strong> — utilisée pour l’authentification</li>
<li><strong>Mot de passe</strong> — stocké sous forme hachée, jamais en clair</li>
<li><strong>Données de portefeuille</strong> — positions, historique et snapshots synchronisés</li>
<li><strong>Jetons d’authentification (JWT)</strong> — stockés localement pour maintenir votre session</li>
</ul>

<h3>2.3 Mesure d’audience et provenance des visites</h3>
<p>Folioma compte les pages vues de la vitrine et de l’application web sans cookies ni identifiant de visiteur, y compris avant votre choix et après un refus. Seuls des totaux par jour, site et page générique sont conservés pendant 90 jours. Ce compteur ne conserve ni adresse IP, ni identifiant de compte ou de session, ni empreinte du navigateur, ni paramètres d’URL ; il ne reconstitue pas de parcours individuels et ne transmet pas ces statistiques à des tiers. Un rechargement compte comme une nouvelle page vue.</p>
<p>Avec votre accord pour la mesure d’audience, Folioma mesure les pages et onglets consultés, les clics vers l’application, les inscriptions et le retour des utilisateurs. Des identifiants de navigateur et de session relient les visites entre folioma.com et app.folioma.com. L’attribution conserve aussi la page publique d’arrivée, sans ses paramètres ni son fragment. Elle conserve la dernière source non directe pendant sept jours et la fige à l’inscription. Les événements de navigation sont conservés 90 jours sur notre serveur en France ; le tableau de bord présente uniquement des statistiques globales. Aucun contenu de formulaire ni donnée de portefeuille n’est enregistré dans ces événements.</p>
<p>Les totaux des comptes créés et des paiements d’abonnement proviennent de nos données de service, indépendamment de votre choix de mesure d’audience.</p>

<h2>3. Services tiers</h2>
<p>Folioma interroge les services tiers suivants pour récupérer les cours. Aucune donnée personnelle ne leur est transmise :</p>
<ul>
<li><strong>Boursorama</strong> (boursorama.com) — cours des actions et ETF</li>
<li><strong>Binance</strong> (data-api.binance.vision) — cours des cryptomonnaies</li>
</ul>
<p>Ces requêtes ne contiennent que les codes des actifs que vous suivez (codes ISIN ou symboles crypto). Aucune information personnelle n’est partagée avec ces services.</p>
<p>Le suivi d’audience du site vitrine et de l’application web est réalisé par Folioma sur ses propres serveurs.</p>

<h2>4. Hébergement et stockage</h2>
<p>Les données des utilisateurs connectés sont hébergées sur un serveur o2switch (France). La base de données utilise PostgreSQL. Les communications sont chiffrées via HTTPS.</p>

<h2>5. Partage des données</h2>
<p>Les statistiques d’audience restent sur les serveurs de Folioma. Le suivi décrit ici ne charge pas de pixel publicitaire et n’envoie pas de conversions à Meta. Les sources et campagnes sont reconnues à partir des paramètres des liens visités, lorsqu’ils sont disponibles. Les contenus des formulaires, les compositions et les valeurs des portefeuilles sont exclus de ce suivi. Le suivi de navigation ne concerne pas l’application mobile.</p>

<h2>6. Cookies et préférences</h2>
<p>L’analyse détaillée des parcours avec cookies est facultative et désactivée jusqu’à votre accord. Vous pouvez la refuser puis modifier ou retirer votre accord à tout moment via « Confidentialité », disponible sur la vitrine et dans la page Compte de l’application web. Votre choix est partagé entre folioma.com et app.folioma.com et conservé six mois. La visite expire après 30 minutes d’inactivité et l’attribution après sept jours. Le retrait arrête l’analyse détaillée et efface les identifiants de visite et d’attribution du navigateur. Le compteur anonyme de pages vues, sans cookies, reste actif.</p>

<h2>7. Suppression des données</h2>
<ul>
<li><strong>Mode hors ligne :</strong> désinstallez l’application mobile pour supprimer toutes les données locales.</li>
<li><strong>Mode connecté :</strong> contactez-nous par e-mail pour demander la suppression de votre compte et de toutes les données associées.</li>
</ul>

<h2>8. Contact</h2>
<p>Pour toute question relative à la confidentialité, contactez-nous à l’adresse : <a href="mailto:contact@folioma.com">contact@folioma.com</a></p>`,
  },
  footer: {
    tagline: "Le suivi de portefeuille qui se lit d’un seul regard.",
    product: "Produit",
    resources: "Ressources",
    account: "Compte",
    features: "Fonctionnalités",
    demo: "Démo",
    pricing: "Tarifs",
    guide: "Guide",
    faq: "FAQ",
    privacy: "Politique de confidentialité",
    contact: "Contact",
    register: "Créer un compte",
    login: "Se connecter",
    copy: "© {year} Folioma. Tous droits réservés.",
    madeIn: "Hébergé en France",
  },
  meta: {
    homeTitle: "Folioma — Suivi de portefeuille PEA, actions, ETF, crypto",
    homeDescription:
      "Suivez votre portefeuille en treemap : actions, ETF, crypto, épargne. Historique, dividendes, répartition, import PDF. Gratuit, sans carte bancaire.",
  },
};
