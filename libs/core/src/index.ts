export { squarify, squarifyValues } from "./squarify.js";
export { buildCompanyExposure, compositionIsins, filterCompanyExposures, formatExposurePercent, exposureReading, exposureCoverageItems, exposureFundExplanation, EXPOSURE_PREMIUM_DESCRIPTION, EXPOSURE_EXPLANATION, EXPOSURE_METHOD } from "./exposure.js";
export { createCompositionStore } from "./composition-store.js";
export type { CompositionState } from "./composition-store.js";
export { companyByIsin, companyByAmundiName, companyByIsharesSecurity, holdingIsin } from "./company-identities.js";
export { ETF_SOURCES, ETF_ESTIMATE_REFERENCES, parseSpdrComposition, parseAmundiComposition, parseIsharesComposition, isharesDetailsUrl } from "./fund-compositions.js";
export type { EtfSourceDefinition } from "./fund-compositions.js";
export { createIntegrationSettingsStore, integrationCredentialStatus, integrationActivityLabel, INTEGRATION_PERMISSIONS, INTEGRATION_DESCRIPTION, INTEGRATION_WRITE_DESCRIPTION, INTEGRATION_GUIDES } from "./integrations.js";
export type { IntegrationSettingsState } from "./integrations.js";
export { parseHoldingAmount, validateHoldingInput, filterHoldings, sortHoldings, holdingCategory } from "./holdings.js";
export type { HoldingFilter } from "./holdings.js";
export { treemapLabels } from "./treemap-labels.js";
export { TREEMAP_GROUPINGS, parseTreemapGrouping, buildTreemapGroups, buildTreemapTiles, layoutTreemapTiles, treemapTilePercent, treemapTileLabels, treemapGroupDescription, treemapGroupNotice } from "./treemap-groups.js";
export { buildWealthSummary, wealthScopeLabel, MANUAL_ASSET_KINDS, WEALTH_CATEGORY_LABELS, WEALTH_EXPLANATION, parseWealthAmount, validateManualAsset } from "./wealth.js";
export { createWealthStore } from "./wealth-store.js";
export type { WealthSource, WealthState, WealthStore } from "./wealth-store.js";
export type { SquarifyItem } from "./squarify.js";
export { enrichStock, revalueStock } from "./enrich.js";
export { resolveAssetCategory } from "./asset-category.js";
export { buildAllocationSummary, selectAllocationDetails, allocationColor, formatAllocationPercent, ASSET_CATEGORY_LABELS, ALLOCATION_DIMENSIONS } from "./allocation.js";
export { localDay, dailyValue, dailyPercent, formatDailyPercent, formatDailyChange, lastSessionLabel, DAILY_BASIS_LABEL, DAILY_PARTIAL_EXPLANATION, dailyCoverageLabel, dailyUnavailableReason, watchLocalDay } from "./daily.js";
export { holdingProfit, quoteWarnings, buildEurSnapshot, CALCULATION_VERSION } from "./valuation.js";
export { translateSector, collectSectorIsins } from "./sectors.js";
export { percentToColor, getColor, textColor, treemapPalette } from "./colors.js";
export { formatEuro, formatChange, formatPercent } from "./format.js";
export {
  isinToCurrency,
  formatCurrency,
  formatCurrencyChange, formatPurchasePrice,
  convertCurrency,
  SUPPORTED_CURRENCIES,
  FALLBACK_RATES,
} from "./currency.js";
export type { SupportedCurrency } from "./currency.js";
export { createCurrencyState, parseSecondaryCurrency, secondaryStockAmounts, treemapPositionDescription } from "./currency-display.js";
export { truncate } from "./utils.js";
export { computePortfolioSummary } from "./portfolio.js";
export { buildWidgetData } from "./widget.js";
export type { PortfolioSummary } from "./portfolio.js";
export { computeCompoundInterest, computeHistoricalRate, evaluateContribution, SIMULATION_DEFAULT_RATES, SIMULATION_MONTHS, simulationMonth, simulationHorizon, simulationDateLabel, createSimulationDraft, parseSimulationNumber, validateSimulationDraft, buildSimulationCapital, simulationTargetLabel, simulationContributionMonths } from "./simulation.js";
export type { CompoundInterestParams, CompoundInterestResult, YearlyProjection } from "./simulation.js";
export { alignBenchmarkToPercent } from "./benchmark.js";
export {
  buildDividendDashboard, summarizeDividendDashboard, dividendForecastPattern,
  convertDividendAmount, dividendDateLabel, DIVIDEND_MONTHS, DIVIDEND_STATUSES, DIVIDEND_STATUS_LABELS,
  dividendCompaniesForMonth,
} from "./dividends.js";
export { buildShareDistributions, shareDistributionPattern, validShareRatio, distributionEntryDetails, shareDistributionCoverageLabel, DISTRIBUTION_EXPLANATION } from "./share-distributions.js";
export { buildSecurityDistributions, distributionDate, distributionCoverage, distributionCoverageComplete, shareDistributionApplicabilityLabel } from "./share-distributions.js";
export { holdingLogoUrl, holdingMonogram } from "./logos.js";
export { contributionKey, contributionPositions, contributionSettingsError, contributionDraft, readContributionDraft, currentContributionTargets, calculateContributionPlan, contributionPreview, CONTRIBUTION_DEMO, CONTRIBUTION_METHOD } from "./contribution-plan.js";
export { createContributionPlanner } from "./contribution-plan-store.js";
export type { HoldingLogoSource } from "./logos.js";
export { ATTRIBUTION_WINDOW_MS, ANALYTICS_VIEWS, ANALYTICS_PAGES, ANONYMOUS_ANALYTICS_PAGES, ANALYTICS_CTA_LABELS, parisDay, analyticsPage, anonymousAnalyticsPage, currentAttribution, campaignAttribution } from "./analytics.js";

export { ETF_CATALOG, ETF_FEES_METHOD, ETF_COMPARISON_METHOD, parseEtfFee } from "./etf-fees.js";
export { ANALYSIS_TOOLS, feeRowExplanation, analysisSelection, analyseFees, portfolioFeeSummaries, analysisBreakdown, simulateNewEtf, DIVERSIFICATION_METHOD } from "./premium-analysis.js";
export { createPremiumAnalysis } from "./premium-analysis-store.js";

export { PREMIUM_FEATURES } from "./premium-access.js";
export { MARKETING_ROUTES, PUBLIC_SITE_PATHS, marketingRoute } from "./marketing-routes.js";
export type { MarketingPage } from "./marketing-routes.js";
export { AI_SOURCE_ALIASES, aiReferralSource, ANALYTICS_LANDING_PAGES } from "./analytics.js";
