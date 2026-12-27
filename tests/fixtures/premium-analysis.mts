import type { EtfFee, FundComposition, PremiumAnalysisContext } from "@folioma/shared-types";
import { exposureHoldings, exposureQuote, exposureCompositions } from "./exposure-data.mts";
export const analysisContext: PremiumAnalysisContext = { rates: { rates: { EUR: 1, USD: 2, GBP: .5 }, status: "fresh" }, portfolios: [
  { id: "1", name: "Mon PEA", holdings: exposureHoldings, quotes: exposureHoldings.map(exposureQuote) },
  { id: "2", name: "Compte-titres", holdings: [{ ...exposureHoldings[2], shares: 2 }], quotes: [{ ...exposureQuote(exposureHoldings[2]), currency: "USD" }] },
  { id: "3", name: "Vide", holdings: [], quotes: [] },
] };
export const analysisFees: EtfFee[] = ["FR001400U5Q4", "FR0011871128", "IE00B4L5Y983", "IE0002XZSHO1", "LU1681043599"].map(isin => ({ isin, status: "available", rate: isin === "FR0011871128" ? .0015 : .002, sourceUrl: `https://www.ishares.com/fixture/${isin}`, documentDate: null, fetchedAt: "2026-11-29T10:00:00.000Z", metric: "TER" }));
export const analysisCompositions: FundComposition[] = [
  ...exposureCompositions.map(fund => ({ ...fund, holdings: fund.holdings.map(holding => ({ ...holding, country: "United States", sector: "Information Technology" })) })),
  { ...exposureCompositions[0], isin: "IE00B4L5Y983", otherWeight: .1, holdings: [
    { companyId: "issuer:apple", name: "Apple", weight: .5, identity: "verified", country: "United States", sector: "Information Technology" },
    { companyId: "isin:JP0000000001", name: "Entreprise supplémentaire", weight: .3, identity: "verified", country: "Japan", sector: "Industrials" },
  ] },
];
