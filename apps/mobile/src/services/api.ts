import { asyncStorageAdapter } from "./storage-adapter";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createApiClient } from "@folioma/api-client";
import type { AuthState } from "@folioma/api-client";

export type { AuthUser, SyncUploadPayload, HistoryData, Article } from "@folioma/api-client";

const AUTH_STATE_KEY = "authState";
const BASE_URL = "https://api.folioma.com/api";

const client = createApiClient({
  baseUrl: BASE_URL,
  marketStorage: asyncStorageAdapter,
  deviceLabel: "mobile",
  storage: {
    async get() {
      const raw = await AsyncStorage.getItem(AUTH_STATE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as AuthState;
    },
    async set(state: AuthState) {
      await AsyncStorage.setItem(AUTH_STATE_KEY, JSON.stringify(state));
    },
    async clear() {
      await AsyncStorage.removeItem(AUTH_STATE_KEY);
    },
  },
});

export const {
  getContributionPlan, saveContributionPlan, getPremiumAnalysis, getEtfFees,
  getEtfCompositions,
  getIntegrationSettings, createIntegrationKey, revokeIntegrationCredential,
  getWealth, addManualAsset, updateManualAsset, removeManualAsset,
  isLoggedIn,
  getUser,
  login,
  register,
  googleLogin,
  logout,
  getPortfolioMeta,
  createPortfolio,
  deletePortfolio,
  renamePortfolio,
  setActivePortfolio,
  getStocks,
  addStock,
  updateStock,
  removeStock,
  fetchQuotes,
  getHistory,
  takeSnapshot,
  syncUpload,
  syncDownload,
  hasServerData,
  createCheckout,
  getSubscription,
  createPortal,
  getArticles,
  getCachedSummary,
  getAiSummary,
  getDividendInfo,
  getDividendCalendar,
  getDividendDashboard,
  getEarnRates,
  getExchangeRates,
  ratesStore,
  getSectors,
  getGoal,
  setGoal,
  deleteGoal,
  getContributions,
  updateContribution,
  deleteContribution,
  getBenchmarkHistory,
} = client;
