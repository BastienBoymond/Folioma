import type {
  CreatedIntegrationKey,
  CreateIntegrationKey,
  HoldingInput,
  IntegrationConsent,
  IntegrationPermission,
  IntegrationPortfolio,
  IntegrationGoal,
  IntegrationQuery,
  IntegrationReadResults,
  IntegrationSettings,
  InstrumentSearchResult,
  InvestmentGoal,
  ManualAsset,
  ManualAssetInput,
  UserStock,
} from "@folioma/shared-types";

export async function integrationJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const message =
      body &&
      typeof body === "object" &&
      "error" in body &&
      typeof body.error === "string"
        ? body.error
        : "La requête a échoué. Réessayez.";
    throw Object.assign(new Error(message), { status: response.status });
  }
  return response.json() as Promise<T>;
}
export function integrationManagementClient(
  apiFetch: (path: string, options?: RequestInit) => Promise<Response>,
  baseUrl: string,
) {
  const oauthPath = (id: string) =>
    `${baseUrl.replace(/\/api\/?$/, "")}/oauth/interaction/${encodeURIComponent(id)}`;
  return {
    getIntegrationSettings: async () =>
      integrationJson<IntegrationSettings>(await apiFetch("/integrations")),
    createIntegrationKey: async (input: CreateIntegrationKey) =>
      integrationJson<CreatedIntegrationKey>(
        await apiFetch("/integrations/keys", {
          method: "POST",
          body: JSON.stringify(input),
        }),
      ),
    revokeIntegrationCredential: async (id: string) =>
      integrationJson<{ ok: true }>(
        await apiFetch(`/integrations/credentials/${encodeURIComponent(id)}`, {
          method: "DELETE",
        }),
      ),
    getIntegrationConsent: async (id: string) =>
      integrationJson<IntegrationConsent>(
        await apiFetch(oauthPath(id), { credentials: "include" }),
      ),
    submitIntegrationConsent: async (
      id: string,
      approved: boolean,
      permission: IntegrationPermission,
    ) =>
      integrationJson<{ redirectTo: string }>(
        await apiFetch(oauthPath(id), {
          method: "POST",
          credentials: "include",
          body: JSON.stringify({ approved, permission }),
        }),
      ),
  };
}
export function createIntegrationApiClient(config: {
  baseUrl: string;
  apiKey: string | (() => string | Promise<string>);
}) {
  const root = `${config.baseUrl.replace(/\/$/, "")}/v1`;
  async function request<T>(
    path: string,
    method = "GET",
    body?: unknown,
    requestId?: string,
    query?: IntegrationQuery | Record<string, string>,
  ) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query ?? {}))
      if (value !== undefined) params.set(key, String(value));
    const key =
      typeof config.apiKey === "function"
        ? await config.apiKey()
        : config.apiKey;
    return integrationJson<T>(
      await fetch(`${root}${path}${params.size ? `?${params}` : ""}`, {
        method,
        headers: {
          Authorization: `Bearer ${key}`,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          ...(requestId ? { "Idempotency-Key": requestId } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
  }
  const portfolio = (id: string) => `/portfolios/${encodeURIComponent(id)}`;
  const read = <K extends keyof IntegrationReadResults>(
    path: string,
    query?: IntegrationQuery,
  ) =>
    request<IntegrationReadResults[K]>(
      path,
      "GET",
      undefined,
      undefined,
      query,
    );
  return {
    listPortfolios: (query?: IntegrationQuery) =>
      read<"portfolios">("/portfolios", query),
    getPortfolio: (id: string, query?: IntegrationQuery) =>
      read<"portfolio">(portfolio(id), query),
    listHoldings: (id: string, query?: IntegrationQuery) =>
      read<"holdings">(`${portfolio(id)}/holdings`, query),
    getAllocation: (id: string, query?: IntegrationQuery) =>
      read<"allocation">(`${portfolio(id)}/allocation`, query),
    getHistory: (id: string, query?: IntegrationQuery) =>
      read<"history">(`${portfolio(id)}/history`, query),
    getDividends: (id: string) =>
      read<"dividends">(`${portfolio(id)}/dividends`),
    getContributions: (id: string, query?: IntegrationQuery) =>
      read<"contributions">(`${portfolio(id)}/contributions`, query),
    getGoal: (id: string) => read<"goal">(`${portfolio(id)}/goal`),
    getWealth: (query?: IntegrationQuery) => read<"wealth">("/wealth", query),
    listManualAssets: (query?: IntegrationQuery) =>
      read<"assets">("/wealth/assets", query),
    searchInstruments: (query: string, assetType: "stock" | "crypto") =>
      request<{ results: InstrumentSearchResult[] }>(
        "/instruments/search",
        "GET",
        undefined,
        undefined,
        { query, assetType },
      ),
    createPortfolio: (name: string, requestId: string) =>
      request<IntegrationPortfolio>("/portfolios", "POST", { name }, requestId),
    renamePortfolio: (id: string, name: string, requestId: string) =>
      request<IntegrationPortfolio>(
        portfolio(id),
        "PATCH",
        { name },
        requestId,
      ),
    deletePortfolio: (id: string, requestId: string) =>
      request<{ ok: true }>(portfolio(id), "DELETE", undefined, requestId),
    addHolding: (id: string, input: HoldingInput, requestId: string) =>
      request<UserStock>(`${portfolio(id)}/holdings`, "POST", input, requestId),
    updateHolding: (
      id: string,
      holdingId: string,
      changes: Partial<
        Pick<HoldingInput, "shares" | "costBasis" | "costBasisCurrency">
      >,
      requestId: string,
    ) =>
      request<UserStock>(
        `${portfolio(id)}/holdings/${encodeURIComponent(holdingId)}`,
        "PATCH",
        changes,
        requestId,
      ),
    removeHolding: (id: string, holdingId: string, requestId: string) =>
      request<{ ok: true }>(
        `${portfolio(id)}/holdings/${encodeURIComponent(holdingId)}`,
        "DELETE",
        undefined,
        requestId,
      ),
    setGoal: (id: string, goal: InvestmentGoal, requestId: string) =>
      request<IntegrationGoal>(`${portfolio(id)}/goal`, "PUT", goal, requestId),
    deleteGoal: (id: string, requestId: string) =>
      request<{ ok: true }>(
        `${portfolio(id)}/goal`,
        "DELETE",
        undefined,
        requestId,
      ),
    addManualAsset: (input: ManualAssetInput, requestId: string) =>
      request<ManualAsset>("/wealth/assets", "POST", input, requestId),
    updateManualAsset: (
      id: string,
      changes: Partial<ManualAssetInput>,
      requestId: string,
    ) =>
      request<ManualAsset>(
        `/wealth/assets/${encodeURIComponent(id)}`,
        "PATCH",
        changes,
        requestId,
      ),
    removeManualAsset: (id: string, requestId: string) =>
      request<{ ok: true }>(
        `/wealth/assets/${encodeURIComponent(id)}`,
        "DELETE",
        undefined,
        requestId,
      ),
  };
}
