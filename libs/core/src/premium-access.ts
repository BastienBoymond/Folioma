import type { PremiumFeature, PremiumFeatureDescription } from "@folioma/shared-types";

export const PREMIUM_FEATURES: Record<PremiumFeature, PremiumFeatureDescription> = {
  companies: {
    name: "Entreprises",
    headline: "Voyez ce qui se cache derrière vos ETF.",
    description: "Explorez les entreprises de vos ETF, leur poids cumulé et les recoupements avec vos autres placements.",
    previewLabels: ["Entreprises identifiées", "Expositions communes", "Poids dans le portefeuille"],
  },
  contribution: {
    name: "Prochain versement",
    headline: "Préparez votre prochain investissement.",
    description: "Choisissez votre budget et votre répartition cible. Visualisez les achats estimés et votre portefeuille après versement.",
    previewLabels: ["Budget du versement", "Achats estimés", "Répartition après versement"],
  },
  insights: {
    name: "Outils ETF",
    headline: "Allez au-delà du nom de vos ETF.",
    description: "Estimez vos frais annuels, testez l’ajout d’un ETF et réunissez vos portefeuilles dans une analyse commune.",
    previewLabels: ["Frais annuels estimés", "Simulation d’un ETF", "Vue consolidée"],
  },
};
