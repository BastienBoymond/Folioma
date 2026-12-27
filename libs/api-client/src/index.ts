export { createAnalyticsClient } from "./analytics.js";
import type { AnalyticsContext, AnalyticsOverview, AnalyticsPeriod } from "@folioma/shared-types";
import { integrationManagementClient } from "./integrations.js";
import { adminClient } from "./admin.js";
import { premiumAnalysisClient } from "./premium-analysis.js";
import { contributionPlanClient } from "./contribution-plan.js";
import type { CompositionRequestOptions, FundComposition } from "@folioma/shared-types";
export { createIntegrationApiClient } from "./integrations.js";
import type { HistoryData } from "@folioma/shared-types";
export type { HistoryData } from "@folioma/shared-types";
import { createRateStore, createRemoteQuotes } from "@folioma/market-data";
import { localDay } from "@folioma/core";
import type { SharedPortfolioData, InstrumentSearchResult } from "@folioma/shared-types";
import type { ExchangeRates, MarketStorage } from "@folioma/shared-types";
import type { ManualAsset, ManualAssetInput, WealthData } from "@folioma/shared-types";
import type { UserStock, PortfolioMeta, StockQuote, DividendInfo, DividendCalendarEntry, DividendDashboard, InvestmentGoal, ContributionRecord, ImportedHolding, BenchmarkHistory, BenchmarkId } from "@folioma/shared-types";

// ── Types ─────────────────────────────────────────────────────────

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // timestamp ms
}

export interface AuthUser {
  isAdmin?: boolean;
  billingEnabled?: boolean;
  id: number;
  email: string;
  tier: string;
}

export interface AuthState {
  tokens: AuthTokens;
  user: AuthUser;
}

export interface StorageAdapter {
  get(): Promise<AuthState | null>;
  set(state: AuthState): Promise<void>;
  clear(): Promise<void>;
}

export interface ApiClientConfig {
  getAnalyticsContext?: () => AnalyticsContext | undefined;
  baseUrl: string;
  deviceLabel: string;
  marketStorage?: MarketStorage;
  storage: StorageAdapter;
}

export interface SyncUploadPayload {
  manualAssets?: ManualAsset[];
  history?: Record<string, HistoryData>;
  portfolios: Array<{
    name: string;
    isActive: boolean;
    stocks: Array<{
      id: string;
      code: string;
      shares: number;
      costBasis: number;
      costBasisCurrency?: string;
      assetType?: string;
    }>;
  }>;
}


export interface Article {
  title: string;
  source: string;
  url: string;
  publishedAt: string;
  description: string;
  content: string;
}

// ── Factory ───────────────────────────────────────────────────────

export function createApiClient(config: ApiClientConfig) {
  const { baseUrl, deviceLabel, storage } = config;

  // ── Refresh mutex ───────────────────────────────────────────────

  let refreshPromise: Promise<string | null> | null = null;

  async function refreshAccessToken(): Promise<string | null> {
    if (refreshPromise) return refreshPromise;
    refreshPromise = doRefresh();
    try {
      return await refreshPromise;
    } finally {
      refreshPromise = null;
    }
  }

  async function doRefresh(): Promise<string | null> {
    const state = await storage.get();
    if (!state) return null;

    try {
      const res = await fetch(`${baseUrl}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: state.tokens.refreshToken }),
      });

      if (!res.ok) {
        await storage.clear();
        return null;
      }

      const data = await res.json();
      await storage.set({
        tokens: {
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          expiresAt: Date.now() + (data.expiresIn ?? 900) * 1000 - 30_000,
        },
        user: data.user ?? state.user,
      });
      return data.accessToken;
    } catch {
      await storage.clear();
      return null;
    }
  }

  // ── Authenticated fetch wrapper ─────────────────────────────────

  async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
    const state = await storage.get();
    if (!state) throw new Error("Non connecté. Connectez-vous à Folioma.");

    let token = state.tokens.accessToken;
    if (Date.now() >= state.tokens.expiresAt) {
      const refreshed = await refreshAccessToken();
      if (!refreshed) throw new Error("Session expirée. Reconnectez-vous à Folioma.");
      token = refreshed;
    }

    // Don't set Content-Type for FormData — the browser sets it with the boundary
    const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      ...(!isFormData && options.body ? { "Content-Type": "application/json" } : {}),
    };

    const res = await fetch(path.startsWith(baseUrl.replace(/\/api\/?$/, "") + "/oauth/interaction/") ? path : `${baseUrl}${path}`, {
      ...options,
      headers: { ...headers, ...(options.headers as Record<string, string>) },
    });

    if (res.status === 401) {
      const refreshed = await refreshAccessToken();
      if (!refreshed) throw new Error("Session expirée. Reconnectez-vous à Folioma.");

      return fetch(path.startsWith(baseUrl.replace(/\/api\/?$/, "") + "/oauth/interaction/") ? path : `${baseUrl}${path}`, {
        ...options,
        headers: {
          ...headers,
          Authorization: `Bearer ${refreshed}`,
          ...(options.headers as Record<string, string>),
        },
      });
    }

    return res;
  }

  // ── Helper: save auth response ──────────────────────────────────

  function expiresAt(expiresIn?: number): number {
    return Date.now() + (expiresIn ?? 900) * 1000 - 30_000;
  }

  // ── Auth endpoints ──────────────────────────────────────────────

  async function login(email: string, password: string): Promise<AuthUser> {
    const res = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, deviceLabel, analytics: config.getAnalyticsContext?.() }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error ?? "Connexion échouée");
    }

    const data = await res.json();
    await storage.set({
      tokens: {
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        expiresAt: expiresAt(data.expiresIn),
      },
      user: data.user,
    });
    return data.user;
  }

  async function register(email: string, password: string): Promise<AuthUser> {
    const res = await fetch(`${baseUrl}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, deviceLabel, analytics: config.getAnalyticsContext?.() }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error ?? "Inscription échouée");
    }

    const data = await res.json();
    await storage.set({
      tokens: {
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        expiresAt: expiresAt(data.expiresIn),
      },
      user: data.user,
    });
    return data.user;
  }

  async function googleLogin(idToken: string): Promise<AuthUser> {
    const res = await fetch(`${baseUrl}/auth/google`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken, deviceLabel, analytics: config.getAnalyticsContext?.() }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error ?? "Connexion Google échouée");
    }

    const data = await res.json();
    await storage.set({
      tokens: {
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        expiresAt: expiresAt(data.expiresIn),
      },
      user: data.user,
    });
    return data.user;
  }

  async function logout(): Promise<void> {
    const state = await storage.get();
    try {
      if (state) {
        await apiFetch("/auth/logout", {
          method: "POST",
          body: JSON.stringify({ refreshToken: state.tokens.refreshToken }),
        });
      }
    } catch {
      // Clear local state anyway
    }
    await storage.clear();
  }

  // ── Public auth helpers ─────────────────────────────────────────

  async function isLoggedIn(): Promise<boolean> {
    return (await storage.get()) !== null;
  }

  async function getUser(): Promise<AuthUser | null> {
    return (await storage.get())?.user ?? null;
  }

  // ── Portfolio endpoints ─────────────────────────────────────────

  async function wealthRequest<T>(path: string, options?: RequestInit): Promise<T> {
    const response = await apiFetch(`/wealth${path}`, options);
    if (!response.ok) {
      const error: unknown = await response.json().catch(() => null);
      throw new Error(error && typeof error === "object" && "error" in error && typeof error.error === "string"
        ? error.error : "Impossible de charger ou d’enregistrer le patrimoine.");
    }
    return response.json();
  }
  const getWealth = () => wealthRequest<WealthData>("");
  const addManualAsset = (input: ManualAssetInput) => wealthRequest<ManualAsset>("/assets", { method: "POST", body: JSON.stringify(input) });
  const updateManualAsset = (id: string, input: Partial<ManualAssetInput>) => wealthRequest<ManualAsset>(`/assets/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) });
  const removeManualAsset = async (id: string): Promise<void> => { await wealthRequest(`/assets/${encodeURIComponent(id)}`, { method: "DELETE" }); };

  interface ApiPortfolio {
    id: number;
    name: string;
    isActive: boolean;
  }

  async function getPortfolioMeta(): Promise<PortfolioMeta> {
    const res = await apiFetch("/portfolios/");
    if (!res.ok) throw new Error("Failed to fetch portfolios");

    const portfolios: ApiPortfolio[] = await res.json();
    const active = portfolios.find((p) => p.isActive) ?? portfolios[0];

    return {
      activeId: active ? String(active.id) : "",
      portfolios: portfolios.map((p) => ({ id: String(p.id), name: p.name })),
    };
  }

  async function createPortfolio(name: string): Promise<void> {
    const res = await apiFetch("/portfolios/", {
      method: "POST",
      body: JSON.stringify({ name }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error ?? "Échec création portefeuille");
    }
  }

  async function deletePortfolio(id: string): Promise<void> {
    const res = await apiFetch(`/portfolios/${id}`, { method: "DELETE" });
    if (!res.ok) throw new Error("Échec suppression portefeuille");
  }

  async function renamePortfolio(id: string, name: string): Promise<void> {
    const res = await apiFetch(`/portfolios/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ name }),
    });
    if (!res.ok) throw new Error("Échec renommage portefeuille");
  }

  async function setActivePortfolio(id: string): Promise<void> {
    const res = await apiFetch(`/portfolios/${id}/active`, { method: "PUT" });
    if (!res.ok) throw new Error("Échec activation portefeuille");
  }

  // ── Stock endpoints ─────────────────────────────────────────────

  async function getStocks(portfolioId: string): Promise<UserStock[]> {
    const res = await apiFetch(`/portfolios/${portfolioId}/stocks`);
    if (!res.ok) throw new Error("Failed to fetch stocks");

    const stocks: Array<{
      id: string;
      code: string;
      shares: number;
      costBasis: number;
      costBasisCurrency?: string;
      assetType: string;
    }> = await res.json();

    return stocks.map((s) => ({
      id: s.id,
      code: s.code,
      shares: s.shares,
      costBasis: s.costBasis,
      costBasisCurrency: s.costBasisCurrency ?? "EUR",
      assetType: s.assetType === "crypto" ? "crypto" : "stock",
    }));
  }

  async function addStock(
    portfolioId: string,
    code: string,
    shares: number,
    costBasis: number,
    assetType?: string,
    costBasisCurrency = "EUR",
  ): Promise<void> {
    const res = await apiFetch(`/portfolios/${portfolioId}/stocks`, {
      method: "POST",
      body: JSON.stringify({ code, shares, costBasis, costBasisCurrency, assetType: assetType ?? "stock" }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error ?? "Échec ajout action");
    }
  }

  async function updateStock(
    portfolioId: string,
    stockId: string,
    data: { shares?: number; costBasis?: number; costBasisCurrency?: string },
  ): Promise<void> {
    const res = await apiFetch(`/portfolios/${portfolioId}/stocks/${stockId}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error("Échec mise à jour action");
  }

  async function removeStock(portfolioId: string, stockId: string): Promise<void> {
    const res = await apiFetch(`/portfolios/${portfolioId}/stocks/${stockId}`, {
      method: "DELETE",
    });
    if (!res.ok) throw new Error("Échec suppression action");
  }

  // ── Quotes endpoint ─────────────────────────────────────────────

  async function searchInstruments(query: string, assetType: "stock" | "crypto", signal?: AbortSignal): Promise<InstrumentSearchResult[]> {
    const params = new URLSearchParams({ query, assetType });
    const res = await apiFetch(`/instruments/search?${params}`, { signal });
    if (!res.ok) throw new Error(res.status === 429 ? "Trop de recherches. Réessayez dans une minute." : "La recherche est momentanément indisponible. Vous pouvez saisir un code manuellement.");
    const data: { results: InstrumentSearchResult[] } = await res.json();
    return data.results;
  }

  async function fetchQuotesFromApi(
    stocks: Array<{ code: string; assetType?: string | null }>,
    dayStartAt?: string,
  ): Promise<(StockQuote | null)[]> {
    const cleaned = stocks.map((s) => ({
      code: s.code,
      ...(s.assetType ? { assetType: s.assetType } : {}),
    }));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await apiFetch("/quotes/", {
        method: "POST",
        signal: controller.signal,
        body: JSON.stringify({ stocks: cleaned, dayStartAt }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        console.error("Quotes API error:", res.status, err);
        throw new Error(err.error ?? "Failed to fetch quotes");
      }

      const data = await res.json();
      return data.quotes;
    } finally { clearTimeout(timer); }
  }

  const remoteQuotes = createRemoteQuotes(fetchQuotesFromApi, config.marketStorage);
  const fetchQuotes = (stocks: Array<{ code: string; assetType?: string | null }>, dayStartAt = localDay().dayStartAt) => remoteQuotes(stocks, dayStartAt);
  async function getSharedPortfolio(token: string, dayStartAt = localDay().dayStartAt): Promise<SharedPortfolioData> {
    const res = await fetch(`${baseUrl}/share/${encodeURIComponent(token)}?dayStartAt=${encodeURIComponent(dayStartAt)}`);
    if (!res.ok) throw new Error(res.status === 404 ? "not_found" : res.status === 410 ? "expired" : "error");
    return res.json();
  }
  const ratesStore = createRateStore(getExchangeRates, config.marketStorage);

  // ── History endpoints ───────────────────────────────────────────

  async function getHistory(portfolioId: string): Promise<HistoryData> {
    const res = await apiFetch(`/history/${portfolioId}`);
    if (!res.ok) throw new Error("Failed to fetch history");
    const data = await res.json();
    return {
      dates: data.dates ?? [],
      stocks: data.stocks ?? {},
      portfolio: data.portfolio ?? [],
      names: data.names ?? {},
    };
  }

  async function takeSnapshot(portfolioId: string): Promise<void> {
    const res = await apiFetch(`/history/${portfolioId}/snapshot`, { method: "POST" });
    if (!res.ok) throw new Error("Échec snapshot");
  }

  // ── Sync endpoints ──────────────────────────────────────────────

  async function syncUpload(
    data: SyncUploadPayload,
    strategy: "replace" | "merge" = "replace",
  ): Promise<void> {
    const res = await apiFetch(`/sync/upload?strategy=${strategy}`, {
      method: "POST",
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error ?? "Échec synchronisation");
    }
  }

  async function syncDownload(): Promise<{
    manualAssets?: ManualAsset[];
    history: Record<string, HistoryData>;
    portfolios: Array<{
      id: number;
      name: string;
      isActive: boolean;
      stocks: UserStock[];
    }>;
  }> {
    const res = await apiFetch("/sync/download");
    if (!res.ok) throw new Error("Failed to download data");
    return res.json();
  }

  async function hasServerData(): Promise<boolean> {
    const data = await getWealth();
    return data.portfolios.length > 0 || data.manualAssets.length > 0;
  }

  // ── Articles endpoints ──────────────────────────────────────────

  async function getArticles(
    code: string,
    assetType: string = "stock",
    name?: string,
  ): Promise<Article[]> {
    let qs = `assetType=${encodeURIComponent(assetType)}`;
    if (name) qs += `&name=${encodeURIComponent(name)}`;
    const res = await fetch(
      `${baseUrl}/articles/${encodeURIComponent(code)}?${qs}`,
    );
    if (!res.ok) throw new Error("Impossible de récupérer les articles");
    const data = await res.json();
    return data.articles;
  }

  async function getCachedSummary(
    code: string,
  ): Promise<{
    cached: boolean;
    summary?: string;
    sentiment?: "bullish" | "bearish";
    lastArticleDate?: string;
  }> {
    const res = await apiFetch(
      `/articles/${encodeURIComponent(code)}/summary`,
    );
    if (res.status === 403) return { cached: false };
    if (!res.ok) return { cached: false };
    return res.json();
  }

  async function getAiSummary(
    code: string,
    assetType: string = "stock",
    name?: string,
  ): Promise<{ summary: string; sentiment: "bullish" | "bearish"; cached: boolean }> {
    const res = await apiFetch(`/articles/${encodeURIComponent(code)}/summary`, {
      method: "POST",
      body: JSON.stringify({ assetType, name }),
    });
    if (res.status === 403) throw new Error("PREMIUM_REQUIRED");
    if (!res.ok) throw new Error("Impossible de générer le résumé IA");
    const data = await res.json();
    return { summary: data.summary, sentiment: data.sentiment ?? "bullish", cached: data.cached ?? false };
  }

  // ── Dividend endpoints ─────────────────────────────────────────

  async function getDividendInfo(
    code: string,
    name?: string,
    currentPrice?: number,
    priceCurrency?: string,
  ): Promise<DividendInfo> {
    let qs = "";
    if (name) qs += `name=${encodeURIComponent(name)}`;
    if (currentPrice) qs += `${qs ? "&" : ""}price=${currentPrice}`;
    if (priceCurrency) qs += `${qs ? "&" : ""}priceCurrency=${encodeURIComponent(priceCurrency)}`;
    const res = await fetch(
      `${baseUrl}/dividends/${encodeURIComponent(code)}${qs ? `?${qs}` : ""}`,
    );
    if (!res.ok) throw new Error("Impossible de récupérer les dividendes");
    return res.json();
  }

  async function getDividendCalendar(
    portfolioId: string,
  ): Promise<{ entries: DividendCalendarEntry[]; totalAnnualIncome: number }> {
    const res = await apiFetch(`/dividends/calendar/${portfolioId}`);
    if (!res.ok) throw new Error("Impossible de récupérer le calendrier dividendes");
    return res.json();
  }

  async function getDividendDashboard(portfolioId: string): Promise<DividendDashboard> {
    const res = await apiFetch(`/dividends/dashboard/${encodeURIComponent(portfolioId)}`);
    if (!res.ok) throw new Error("Impossible de récupérer les revenus de dividendes");
    return res.json();
  }

  // ── Earn endpoints ─────────────────────────────────────────────

  async function getEarnRates(symbols: string[]): Promise<Record<string, { flexible: number | null; staking: Array<{ duration: number; apy: number; soldOut: boolean }> }>> {
    const qs = symbols.length ? `?symbols=${symbols.join(",")}` : "";
    const res = await apiFetch(`/earn/rates${qs}`);
    if (!res.ok) return {};
    const data = await res.json();
    return data.rates ?? {};
  }

  // ── Share endpoints ─────────────────────────────────────────────

  async function getShares(
    portfolioId: string,
  ): Promise<Array<{ id: string; expiresAt: string | null; createdAt: string }>> {
    const res = await apiFetch(`/portfolios/${portfolioId}/shares`);
    if (!res.ok) throw new Error("Impossible de récupérer les liens de partage");
    return res.json();
  }

  async function createShare(
    portfolioId: string,
    expiresAt?: string | null,
  ): Promise<{ token: string; url: string; expiresAt: string | null; createdAt: string }> {
    const res = await apiFetch(`/portfolios/${portfolioId}/shares`, {
      method: "POST",
      body: JSON.stringify({ expiresAt: expiresAt ?? null }),
    });
    if (!res.ok) throw new Error("Impossible de créer le lien de partage");
    return res.json();
  }

  async function deleteShare(portfolioId: string, shareId: string): Promise<void> {
    const res = await apiFetch(`/portfolios/${portfolioId}/shares/${shareId}`, {
      method: "DELETE",
    });
    if (!res.ok) throw new Error("Impossible de révoquer le lien de partage");
  }

  // ── Stripe endpoints ────────────────────────────────────────────

  async function createCheckout(): Promise<string> {
    const res = await apiFetch("/stripe/create-checkout", { method: "POST", body: JSON.stringify({ analytics: config.getAnalyticsContext?.() }) });
    if (!res.ok) throw new Error("Failed to create checkout");
    const data = await res.json();
    return data.sessionUrl;
  }

  async function getSubscription(): Promise<{ tier: string; stripeSubscriptionStatus: string | null; billingEnabled?: boolean }> {
    const res = await apiFetch("/stripe/subscription");
    if (!res.ok) throw new Error("Failed to get subscription");
    return res.json();
  }

  async function createPortal(): Promise<string> {
    const res = await apiFetch("/stripe/create-portal", { method: "POST" });
    if (!res.ok) throw new Error("Failed to create portal session");
    const data = await res.json();
    return data.portalUrl;
  }

  // ── Goals endpoints ─────────────────────────────────────────────

  async function getGoal(portfolioId: string | number): Promise<InvestmentGoal | null> {
    const res = await apiFetch(`/goals/${portfolioId}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error("Impossible de récupérer l'objectif");
    return res.json();
  }

  async function setGoal(portfolioId: string | number, goal: InvestmentGoal): Promise<InvestmentGoal> {
    const res = await apiFetch(`/goals/${portfolioId}`, {
      method: "PUT",
      body: JSON.stringify(goal),
    });
    if (!res.ok) throw new Error("Impossible de sauvegarder l'objectif");
    return res.json();
  }

  async function deleteGoal(portfolioId: string | number): Promise<void> {
    const res = await apiFetch(`/goals/${portfolioId}`, { method: "DELETE" });
    if (!res.ok) throw new Error("Impossible de supprimer l'objectif");
  }

  // ── Contributions endpoints ─────────────────────────────────────

  async function getContributions(portfolioId: string | number): Promise<ContributionRecord[]> {
    const res = await apiFetch(`/contributions/${portfolioId}`);
    if (!res.ok) throw new Error("Impossible de récupérer les versements");
    return res.json();
  }

  async function updateContribution(
    portfolioId: string | number,
    yearMonth: string,
    data: { amountStocks: number; amountCrypto: number },
  ): Promise<ContributionRecord> {
    const res = await apiFetch(`/contributions/${portfolioId}/${yearMonth}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error("Impossible de mettre à jour le versement");
    return res.json();
  }

  async function deleteContribution(portfolioId: string | number, yearMonth: string): Promise<void> {
    const res = await apiFetch(`/contributions/${portfolioId}/${yearMonth}`, { method: "DELETE" });
    if (!res.ok) throw new Error("Impossible de supprimer le versement");
  }

  // ── Bank import endpoint ────────────────────────────────────────

  async function parseBankPdf(file: File): Promise<ImportedHolding[]> {
    const formData = new FormData();
    formData.append("file", file);
    const res = await apiFetch("/bank-import/parse-pdf", {
      method: "POST",
      body: formData as unknown as BodyInit,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error((err as { error?: string }).error ?? "Impossible d'analyser le PDF");
    }
    const data = await res.json() as { holdings: ImportedHolding[] };
    return data.holdings;
  }

  // ── Benchmarks (public, no auth) ────────────────────────────────

  async function getBenchmarkHistory(id: BenchmarkId): Promise<BenchmarkHistory> {
    const res = await fetch(`${baseUrl}/benchmarks/${id}`);
    if (!res.ok) throw new Error("Indice de référence indisponible");
    return res.json();
  }

  // ── Exchange rates (public, no auth) ────────────────────────────

  async function getExchangeRates(): Promise<ExchangeRates> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetch(`${baseUrl}/exchange-rates`, { signal: controller.signal });
      if (!res.ok) throw new Error("Taux de change indisponibles");
      return await res.json();
    } finally { clearTimeout(timer); }
  }

  // ── Sectors (public, no auth) ───────────────────────────────────

  // Returns {} instead of throwing: a sector is only a chart label, so a Yahoo
  // outage must not take down portfolio loading. Missing entries render "Non renseigné".
  async function getSectors(isins: string[]): Promise<Record<string, string | null>> {
    if (isins.length === 0) return {};
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5_000);
    try {
      const res = await fetch(`${baseUrl}/sectors`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isins }),
        signal: controller.signal,
      });
      if (!res.ok) return {};
      const data: unknown = await res.json();
      if (!data || typeof data !== "object" || !("sectors" in data) || !data.sectors || typeof data.sectors !== "object" || Array.isArray(data.sectors)) return {};
      return Object.fromEntries(Object.entries(data.sectors).filter((entry): entry is [string, string | null] => typeof entry[1] === "string" || entry[1] === null));
    } catch {
      return {};
    } finally { clearTimeout(timer); }
  }

  // ── Public API ──────────────────────────────────────────────────

  async function getEtfCompositions(isins: string[], signal?: AbortSignal, options: CompositionRequestOptions = {}): Promise<FundComposition[]> {
    const unique = [...new Set(isins)];
    const compositions: FundComposition[] = [];
    for (let offset = 0; offset < unique.length; offset += 50) {
      const res = await apiFetch("/etf-compositions", { method: "POST", body: JSON.stringify({ isins: unique.slice(offset, offset + 50), ...(options.includeEstimates ? { includeEstimates: true } : {}) }), signal });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(typeof data.error === "string" ? data.error : "Analyse des entreprises indisponible.");
      }
      const data = await res.json() as { compositions: FundComposition[] };
      compositions.push(...data.compositions);
    }
    return compositions;
  }

  return {
    async getAccessToken(): Promise<string | undefined> {
      const state = await storage.get();
      if (!state) return undefined;
      return state.tokens.expiresAt <= Date.now() ? (await refreshAccessToken()) ?? undefined : state.tokens.accessToken;
    },
    async getProfile(): Promise<AuthUser | null> {
      const state = await storage.get();
      if (!state) return null;
      const response = await apiFetch("/auth/me");
      if (!response.ok) throw new Error("Profil indisponible.");
      const user: AuthUser = await response.json();
      if (!user || typeof user.id !== "number" || typeof user.email !== "string" || typeof user.tier !== "string") throw new Error("Profil invalide.");
      const latest = await storage.get();
      if (latest) await storage.set({ ...latest, user });
      return user;
    },
    async getAnalyticsOverview(days: AnalyticsPeriod = 30): Promise<AnalyticsOverview> {
      const response = await apiFetch(`/admin/analytics?days=${days}`);
      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: "Statistiques indisponibles." }));
        throw new Error(error.error ?? "Statistiques indisponibles.");
      }
      return response.json() as Promise<AnalyticsOverview>;
    },
    getEtfCompositions,
    ...integrationManagementClient(apiFetch, baseUrl),
    ...adminClient(apiFetch),
    ...contributionPlanClient(apiFetch),
    ...premiumAnalysisClient(apiFetch),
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
    searchInstruments,
    getSharedPortfolio,
    getHistory,
    takeSnapshot,
    syncUpload,
    syncDownload,
    hasServerData,
    getArticles,
    getCachedSummary,
    getAiSummary,
    getDividendInfo,
    getDividendCalendar,
    getDividendDashboard,
    getEarnRates,
    getShares,
    createShare,
    deleteShare,
    createCheckout,
    getSubscription,
    createPortal,
    getExchangeRates,
    ratesStore,
    getSectors,
    getGoal,
    setGoal,
    deleteGoal,
    getContributions,
    updateContribution,
    deleteContribution,
    parseBankPdf,
    getBenchmarkHistory,
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
