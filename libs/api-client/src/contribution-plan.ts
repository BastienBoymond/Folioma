import type { ContributionPlanContext, ContributionPlanSettings } from "@folioma/shared-types";

export function contributionPlanClient(apiFetch: (path: string, options?: RequestInit) => Promise<Response>) {
  async function request<T>(id: string, options: RequestInit): Promise<T> {
    const response = await apiFetch(`/contribution-plans/${encodeURIComponent(id)}`, { ...options, cache: "no-store" });
    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null);
      const message = body && typeof body === "object" && "error" in body && typeof body.error === "string" ? body.error : "Impossible de charger ou enregistrer le plan de versement.";
      throw Object.assign(new Error(message), { status: response.status });
    }
    return response.json() as Promise<T>;
  }
  return {
    getContributionPlan: (id: string, signal?: AbortSignal) => request<ContributionPlanContext>(id, { signal }),
    saveContributionPlan: (id: string, settings: ContributionPlanSettings, signal?: AbortSignal) => request<ContributionPlanSettings>(id, { method: "PUT", body: JSON.stringify(settings), signal }),
  };
}
