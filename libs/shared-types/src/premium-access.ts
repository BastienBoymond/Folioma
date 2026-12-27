export type PremiumFeature = "companies" | "contribution" | "insights";
export type PremiumCheckoutStatus = "loading" | "anonymous" | "free" | "paid" | "unavailable";

export interface PremiumFeatureDescription {
  name: string;
  headline: string;
  description: string;
  previewLabels: readonly string[];
}

export interface PremiumPaywallProps {
  feature: PremiumFeature;
  onBack: () => void;
  onUpgrade: () => void;
}
