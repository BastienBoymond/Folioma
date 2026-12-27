import type { EtfFee, PremiumAnalysisContext } from "@folioma/shared-types";
export function premiumAnalysisClient(apiFetch: (path: string, options?: RequestInit) => Promise<Response>) {
  async function request<T>(path: string, options: RequestInit): Promise<T> {
    const response = await apiFetch(`/premium-analysis${path}`, { ...options, cache: "no-store" });
    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null);
      throw Object.assign(new Error(body && typeof body === "object" && "error" in body && typeof body.error === "string" ? body.error : "Analyse indisponible. Réessayez."), { status: response.status });
    }
    return response.json() as Promise<T>;
  }
  return {
    getPremiumAnalysis: (signal?: AbortSignal) => request<PremiumAnalysisContext>("", { signal }),
    async getEtfFees(isins: string[], signal?: AbortSignal): Promise<EtfFee[]> {
      const unique = [...new Set(isins.map(isin => isin.trim().toUpperCase()))], fees: EtfFee[] = [];
      for (let offset = 0; offset < unique.length; offset += 50) fees.push(...(await request<{ fees: EtfFee[] }>("/fees", { method: "POST", body: JSON.stringify({ isins: unique.slice(offset, offset + 50) }), signal })).fees);
      return fees;
    },
  };
}
