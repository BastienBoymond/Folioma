import type { Locale, FaqItem } from "../i18n/types";

export type AcquisitionGuideId = "pea" | "import" | "assistants";
export const ACQUISITION_GUIDE_IDS: AcquisitionGuideId[] = ["pea", "import", "assistants"];
export const GUIDE_REVIEWED_AT = "2026-12-03";
export interface AcquisitionGuide {
  title: string;
  description: string;
  summary: string;
  sections: { title: string; paragraphs: string[]; steps?: string[] }[];
  faq: FaqItem[];
}

export const acquisitionGuides: Record<Locale, Record<AcquisitionGuideId, AcquisitionGuide>> = {
  fr: {
    pea: {
      title: "Suivre gratuitement son PEA et ses ETF",
      description: "Suivez les positions, la performance et les dividendes de votre PEA ou de vos ETF avec Folioma. Un portefeuille gratuit, sans carte bancaire.",
      summary: "Folioma rassemble vos positions dans une treemap : la taille de chaque rectangle représente son poids, sa couleur sa performance. Le compte gratuit permet de suivre un portefeuille d’actions, d’ETF et de cryptos, avec historique, dividendes et répartition, sans limite de durée.",
      sections: [
        { title: "Passer de la liste de positions à une vue d’ensemble", paragraphs: ["Dans un PEA, plusieurs lignes peuvent évoluer différemment. La treemap permet de repérer une position devenue importante, puis de consulter son cours, sa quantité et sa plus ou moins-value. L’historique aide à comparer l’évolution du portefeuille avec les indices disponibles.", "La répartition par catégorie, secteur, pays ou devise décrit les positions suivies. L’exposition aux entreprises détenues à travers les ETF est une analyse Premium distincte, dont la couverture dépend des fonds et des données disponibles."] },
        { title: "Créer son suivi en trois étapes", paragraphs: [], steps: ["Créez un compte gratuit par e-mail ou avec Google. Un premier portefeuille est créé automatiquement.", "Ajoutez vos positions par nom, ISIN ou symbole, avec leur quantité et leur prix de revient, ou importez un relevé PDF/CSV compatible.", "Consultez la treemap, l’historique et les dividendes. Mettez vos positions à jour après vos achats et ventes pour conserver un suivi fidèle."] },
        { title: "Ce qui est gratuit, ce qui relève de Premium", paragraphs: ["Le gratuit inclut un portefeuille, la treemap, l’historique, les dividendes, la répartition, le patrimoine, la simulation, l’import et le partage en lecture seule. Premium coûte 4,99 € par mois et permet notamment de séparer plusieurs portefeuilles, par exemple un PEA et un compte-titres.", "Folioma est un outil de suivi : il n’ouvre pas de PEA et ne passe pas d’ordres de bourse. Les cours ont une date d’actualisation et certaines données peuvent être indisponibles. L’affichage d’un ETF ne certifie pas son éligibilité au PEA ; vérifiez celle-ci auprès de votre courtier."] },
      ],
      faq: [
        { q: "Puis-je suivre des ETF et des actions ensemble ?", a: "Oui, vous pouvez réunir les actions et ETF pris en charge dans le même portefeuille et consulter leur poids respectif. Recherchez un titre par ISIN pour identifier la bonne ligne." },
        { q: "Faut-il connecter mon compte bancaire ?", a: "Non. Vous pouvez commencer par une saisie manuelle ou un import de relevé, sans fournir vos identifiants de courtier." },
        { q: "Puis-je séparer mon PEA et mon compte-titres ?", a: "Le gratuit comprend un portefeuille. Premium permet d’en créer plusieurs pour suivre séparément vos différentes enveloppes." },
      ],
    },
    import: {
      title: "Importer son portefeuille depuis un PDF ou un CSV",
      description: "Importez un relevé de portefeuille dans Folioma, vérifiez les lignes reconnues et retrouvez vos positions dans une treemap. Guide PDF et CSV.",
      summary: "L’import Folioma évite de ressaisir chaque position : déposez un relevé PDF compatible ou un CSV contenant des ISIN, contrôlez les valeurs reconnues, puis validez. Cette fonctionnalité est incluse dans l’offre gratuite.",
      sections: [
        { title: "Préparer son fichier", paragraphs: ["Des formats de relevés PDF Trade Republic, Boursorama, EasyBourse et Degiro sont pris en charge. La reconnaissance dépend de la structure du document : tous les exports d’un même courtier ne sont pas nécessairement compatibles.", "Pour un CSV, prévoyez une colonne ISIN et les informations de position, notamment quantité et prix de revient. Préférez un PDF contenant du texte à une photographie ou un scan. Conservez votre relevé original pour vérifier le résultat."] },
        { title: "Importer et contrôler les positions", paragraphs: [], steps: ["Dans Folioma, ouvrez le portefeuille de destination puis l’import PDF/CSV.", "Déposez le fichier et examinez les positions reconnues. Vérifiez le titre, la quantité, le prix de revient et la devise avant de confirmer.", "Corrigez les valeurs proposées si nécessaire. Pour une ligne absente ou non reconnue, utilisez la recherche par ISIN et la saisie manuelle.", "Validez l’import, puis contrôlez les positions du portefeuille. Avant un nouvel import, vérifiez les lignes déjà présentes pour éviter un suivi en double."] },
        { title: "Après l’import", paragraphs: ["Les positions alimentent la treemap et les vues du portefeuille. Un relevé de positions ne constitue pas un historique exhaustif de toutes vos opérations : il ne faut pas en déduire que les achats, ventes et performances passés ont été reconstitués.", "L’import de fichier ne crée pas une synchronisation permanente avec votre courtier. Mettez à jour le portefeuille lorsque vos positions changent. Si un format n’est pas reconnu, la saisie manuelle reste disponible."] },
      ],
      faq: [
        { q: "L’import est-il payant ?", a: "Non, l’import PDF/CSV est inclus dans le compte gratuit, qui comprend un portefeuille. Vous n’avez pas besoin de carte bancaire pour commencer." },
        { q: "Que faire si une valeur semble incorrecte ?", a: "Comparez-la au relevé original avant de valider. Vérifiez notamment le séparateur décimal, la quantité et la devise. Vous pouvez corriger la position ou la saisir manuellement." },
        { q: "Puis-je importer le relevé de n’importe quel courtier ?", a: "La reconnaissance PDF couvre des formats précis, pas tous les courtiers ni toutes les versions de relevés. Un CSV compatible ou une saisie par ISIN permet de compléter les lignes non reconnues." },
      ],
    },
    assistants: {
      title: "Connecter son portefeuille à ChatGPT ou Claude",
      description: "Reliez vos portefeuilles Folioma à ChatGPT ou Claude avec une connexion MCP personnalisée. Prérequis Premium, permissions et exemples en lecture seule.",
      summary: "Folioma Premium permet à un assistant compatible MCP de consulter vos portefeuilles et actifs synchronisés. Vous connectez votre compte par OAuth et choisissez les permissions. Commencez en lecture seule pour explorer votre allocation sans modifier vos données.",
      sections: [
        { title: "Les prérequis", paragraphs: ["Il faut un compte Folioma Premium (4,99 € par mois), des données synchronisées et un compte assistant autorisant les connexions MCP personnalisées. L’abonnement à l’assistant est distinct ; les options disponibles dépendent de son offre et des règles de votre organisation.", "Cette connexion est personnalisée : elle ne signifie pas que Folioma figure dans un catalogue officiel ChatGPT ou Claude. L’adresse du serveur distant est https://api.folioma.com/mcp."] },
        { title: "Configurer la connexion", paragraphs: [], steps: ["Dans Folioma, ouvrez « API et assistants IA » et vérifiez que vos données sont synchronisées.", "Dans ChatGPT, ajoutez un serveur MCP personnalisé dans les paramètres prévus à cet effet. Dans Claude, ouvrez les paramètres des connecteurs et ajoutez un connecteur personnalisé. Selon votre organisation, un administrateur doit autoriser cette action.", "Renseignez https://api.folioma.com/mcp, utilisez OAuth lorsqu’un choix d’authentification est proposé, puis connectez-vous à Folioma dans la fenêtre d’autorisation.", "Choisissez « Lecture seule », autorisez la connexion et activez-la dans votre conversation. Posez une première question sur votre allocation."] },
        { title: "Trois questions pour commencer", paragraphs: ["« Quelles sont mes cinq plus grandes positions et leur poids dans mon portefeuille ? »", "« Résume ma répartition entre actions, ETF, cryptos et actifs manuels. »", "« Compare mon allocation actuelle à mon objectif enregistré, en signalant les données manquantes. »", "Vérifiez les chiffres et les dates de valorisation dans Folioma. Les réponses d’un assistant peuvent contenir des erreurs ; Folioma ne passe aucun ordre de bourse."] },
        { title: "Comprendre et retirer les permissions", paragraphs: ["L’accès porte sur tous vos portefeuilles, objectifs et actifs synchronisés, présents et futurs. Les données consultées sont transmises à l’assistant que vous autorisez.", "La permission lecture et écriture est un choix explicite : elle permet de créer, modifier et supprimer des données suivies, sans confirmation supplémentaire dans Folioma à chaque opération. Pour consulter seulement, gardez la lecture seule. Vous pouvez révoquer une connexion depuis « API et assistants IA » ; elle cesse alors de fonctionner dès la requête suivante."] },
      ],
      faq: [
        { q: "La connexion à un assistant est-elle gratuite ?", a: "Le suivi d’un portefeuille est gratuit. L’accès API/MCP nécessite Folioma Premium à 4,99 € par mois. L’offre de votre assistant peut imposer ses propres conditions." },
        { q: "Dois-je copier une clé secrète dans la conversation ?", a: "Non. Pour ces connexions MCP, utilisez l’authentification OAuth et la fenêtre Folioma. Les clés personnelles sont destinées à l’API REST ; ne les collez pas dans une conversation." },
        { q: "Cela fonctionne-t-il avec tous les assistants ?", a: "Ce guide décrit les connexions personnalisées ChatGPT et Claude. Un autre client doit prendre en charge le MCP distant et l’authentification compatibles. Le fait qu’un assistant cite le site Folioma ne signifie pas qu’il sait se connecter à votre portefeuille." },
      ],
    },
  },
  en: {
    pea: {
      title: "Track your PEA and ETF portfolio for free",
      description: "Track positions, performance and dividends with Folioma. One free portfolio for stocks and ETFs, with no credit card required.",
      summary: "Folioma turns your positions into a treemap: each rectangle’s size reflects its portfolio weight, and its colour reflects performance. The free account tracks one portfolio of stocks, ETFs and crypto, with history, dividends and allocation, with no time limit.",
      sections: [
        { title: "Understand your portfolio at a glance", paragraphs: ["A PEA is a French investment account. Its positions can perform very differently: the treemap helps identify a large holding and inspect its price, quantity and gain or loss. Portfolio history lets you compare its evolution with the available benchmarks.", "Allocation by category, sector, country or currency describes the positions you track. Looking through ETFs to the underlying companies is a separate Premium analysis, with coverage depending on the fund and available data."] },
        { title: "Set up your tracker in three steps", paragraphs: [], steps: ["Create a free account with your email address or Google. Your first portfolio is created automatically.", "Search for positions by name, ISIN or symbol, enter quantities and cost basis, or import a supported PDF/CSV statement.", "Explore the treemap, history and dividends. Update your positions after purchases and sales to keep your tracking accurate."] },
        { title: "Free and Premium features", paragraphs: ["The free plan includes one portfolio, treemap, history, dividends, allocation, wealth tracking, simulation, import and read-only sharing. Premium costs €4.99 per month and includes multiple portfolios, so you can keep a PEA and a brokerage account separate.", "Folioma is a tracking tool. It does not open investment accounts or place trades. Quotes have an update time and some data may be unavailable. An ETF being searchable does not establish its eligibility for a PEA; check with your broker."] },
      ],
      faq: [
        { q: "Can I track stocks and ETFs together?", a: "Yes. Supported stocks and ETFs can share a portfolio, showing their respective weights. Use the ISIN to identify the correct instrument." },
        { q: "Do I have to connect my bank?", a: "No. Start with manual entry or a statement import without supplying broker credentials." },
        { q: "Can I keep my accounts separate?", a: "The free plan includes one portfolio. Premium lets you create several portfolios for different accounts or goals." },
      ],
    },
    import: {
      title: "Import your portfolio from PDF or CSV",
      description: "Bring a portfolio statement into Folioma, check the recognised positions and explore them in a treemap. A practical PDF and CSV import guide.",
      summary: "Folioma’s import saves you from retyping every position. Upload a compatible PDF statement or a CSV containing ISINs, check the recognised values and confirm. Import is included in the free plan.",
      sections: [
        { title: "Prepare your file", paragraphs: ["Supported PDF formats include statements from Trade Republic, Boursorama, EasyBourse and Degiro. Recognition depends on the document structure; not every export from a supported broker is necessarily compatible.", "For a CSV, include an ISIN column and position information such as quantity and cost basis. Prefer a PDF containing text to a photograph or scan. Keep the original statement to check the result."] },
        { title: "Import and review your positions", paragraphs: [], steps: ["In Folioma, open the destination portfolio and its PDF/CSV import.", "Upload your file and inspect the recognised positions. Check the instrument, quantity, cost basis and currency before confirming.", "Correct the proposed values where necessary. For an unrecognised or missing position, use ISIN search and manual entry.", "Confirm the import, then review the portfolio. Before importing again, check the existing positions to avoid tracking them twice."] },
        { title: "After the import", paragraphs: ["Imported positions populate the treemap and portfolio views. A holdings statement is not a complete transaction history: do not assume past purchases, sales or returns have been reconstructed.", "Importing a file does not establish an ongoing broker sync. Update your portfolio when positions change. If a format cannot be recognised, manual entry remains available."] },
      ],
      faq: [
        { q: "Does importing cost extra?", a: "No. PDF/CSV import is included with the free account and its single portfolio. No credit card is required to start." },
        { q: "What if a value looks wrong?", a: "Compare it with the original statement before confirming. Check decimal separators, quantity and currency. Correct the position or enter it manually." },
        { q: "Can I use a statement from any broker?", a: "PDF recognition covers specific formats, not every broker or statement version. A compatible CSV or manual ISIN entry can cover unrecognised positions." },
      ],
    },
    assistants: {
      title: "Connect your portfolio to ChatGPT or Claude",
      description: "Connect Folioma to ChatGPT or Claude through a custom MCP connection. Premium requirements, permissions and read-only examples.",
      summary: "Folioma Premium lets a compatible MCP assistant read your synchronised portfolios and assets. Connect your account using OAuth and choose its permissions. Start with read-only access to explore your allocation without modifying your data.",
      sections: [
        { title: "What you need", paragraphs: ["You need Folioma Premium (€4.99 per month), synchronised data and an assistant account that permits custom MCP connections. The assistant subscription is separate; available settings depend on its plan and your organisation’s policies.", "This is a custom connection, not a listing in an official ChatGPT or Claude directory. The remote server address is https://api.folioma.com/mcp."] },
        { title: "Set up the connection", paragraphs: [], steps: ["In Folioma, open “API et assistants IA” and make sure your data is synchronised.", "In ChatGPT, add a custom MCP server using the relevant settings. In Claude, open connector settings and add a custom connector. Your organisation may require an administrator to approve this action.", "Enter https://api.folioma.com/mcp, use OAuth when an authentication choice is offered, and sign in to Folioma in the authorisation window.", "Select read-only access, authorise the connection and enable it in your conversation. Ask an initial question about your allocation."] },
        { title: "Three questions to try", paragraphs: ["“What are my five largest positions and their portfolio weights?”", "“Summarise my allocation across stocks, ETFs, crypto and manual assets.”", "“Compare my current allocation with my saved target, highlighting missing data.”", "Check figures and valuation dates in Folioma. Assistant responses may contain errors; Folioma does not place trades."] },
        { title: "Understand and revoke permissions", paragraphs: ["Access covers all your synchronised portfolios, goals and assets, including future ones. The data retrieved is shared with the assistant you authorise.", "Read and write access is an explicit choice. It permits creating, editing and deleting tracked data without a further confirmation inside Folioma for each operation. Keep read-only access for analysis. Revoke a connection from “API et assistants IA” to stop access from its next request."] },
      ],
      faq: [
        { q: "Is the assistant connection free?", a: "Tracking one portfolio is free. API/MCP access requires Folioma Premium at €4.99 per month. Your assistant may have separate subscription requirements." },
        { q: "Should I paste a secret key into a conversation?", a: "No. Use OAuth and the Folioma sign-in window for these MCP connections. Personal keys are for the REST API and should not be pasted into a conversation." },
        { q: "Does it work with every assistant?", a: "This guide covers custom ChatGPT and Claude connections. Other clients need compatible remote MCP and authentication support. An assistant citing the Folioma website does not mean it can connect to your portfolio." },
      ],
    },
  },
};
