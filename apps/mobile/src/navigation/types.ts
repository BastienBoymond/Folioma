import type { EnrichedStock, UserStock } from "@folioma/shared-types";

export type StockDetailParams = { stock: EnrichedStock };

export type RootStackParams = {
  MainTabs: undefined;
  PortfolioSelector: undefined;
};

export type TreemapStackParams = {
  Wealth: undefined;
  Treemap: undefined;
  StockDetail: StockDetailParams;
  Articles: StockDetailParams;
};

export type PortfolioStackParams = {
  PortfolioList: undefined;
  AddStock: { stock?: UserStock } | undefined;
  ImportPortfolio: undefined;
  StockDetail: StockDetailParams;
};

export type HistoryStackParams = {
  History: undefined;
};

export type AuthStackParams = {
  Login: undefined;
  Register: undefined;
};

export type AccountStackParams = {
  Account: undefined;
  Auth: undefined;
  Pricing: undefined;
};

export type AnalyseStackParams = {
  Analyse: undefined;
};

export type SimulationStackParams = {
  Simulation: undefined;
};
