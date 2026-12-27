import type {
  CreateIntegrationKey,
  IntegrationSettings,
  InvestmentGoal,
  PortfolioMeta,
  UserStock,
} from "@folioma/shared-types";
export const state = {
  settings: {
    premium: true,
    mcpUrl: "https://test.folioma/mcp",
    apiUrl: "https://test.folioma/api/v1",
    credentials: [],
    activity: [],
  } as IntegrationSettings,
  created: [] as CreateIntegrationKey[],
  settingsReads: 0,
  goalReads: 0,
  goalWait: null as Promise<void> | null,
  meta: {
    activeId: "1",
    portfolios: [{ id: "1", name: "Main" }],
  } as PortfolioMeta,
  holdings: [{ id: "a", code: "A", shares: 1, costBasis: 10 }] as UserStock[],
  goal: {
    monthlyContributionStocks: 100,
    monthlyContributionCrypto: 0,
    targetDate: "2030-01-01",
    annualRateOverrideStocks: 7,
    annualRateOverrideCrypto: 12,
  } as InvestmentGoal,
};
export const getIntegrationSettings = async () => {
  state.settingsReads++;
  return structuredClone(state.settings);
};
export const createIntegrationKey = async (input: CreateIntegrationKey) => {
  state.created.push(input);
  const credential = {
    id: "key",
    kind: "key" as const,
    name: input.name,
    permission: input.permission,
    prefix: "folioma_test",
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
    lastUsedAt: null,
    revokedAt: null,
  };
  state.settings.credentials.push(credential);
  return { credential, secret: "folioma_one_time_test_secret" };
};
export const revokeIntegrationCredential = async (id: string) => {
  state.settings.credentials = state.settings.credentials.map((row) =>
    row.id === id ? { ...row, revokedAt: new Date().toISOString() } : row,
  );
};
export const getPortfolioMeta = async () => structuredClone(state.meta);
export const getStocks = async () => structuredClone(state.holdings);
export const fetchQuotes = async () => state.holdings.map(() => null);
export const getSectors = async () => ({});
export const ratesStore = {
  subscribe: () => () => {},
  getSnapshot: () => ({ rates: { EUR: 1 }, status: "fresh" as const }),
  refresh: async () => ({ rates: { EUR: 1 }, status: "fresh" as const }),
};
export const getGoal = async () => {
  state.goalReads++;
  const goal = { ...state.goal };
  if (state.goalWait) await state.goalWait;
  return goal;
};
export const setGoal = async (_id: string, value: InvestmentGoal) => {
  state.goal = value;
  return value;
};
export const getContributions = async () => [];
export const updateContribution = async () => ({});
export const deleteContribution = async () => {};
export const createPortfolio = async () => {};
export const setActivePortfolio = async () => {};
export const deletePortfolio = async () => {};
export const renamePortfolio = async () => {};
export const addStock = async () => {};
export const updateStock = async () => {};
export const removeStock = async () => {};
