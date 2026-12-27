import type {
  AdminUserDetail,
  AdminUsersPage,
  AdminUsersQuery,
} from "@folioma/shared-types";

export function adminClient(
  apiFetch: (path: string, options?: RequestInit) => Promise<Response>,
) {
  async function read<T>(path: string, signal?: AbortSignal): Promise<T> {
    const response = await apiFetch(path, { signal, cache: "no-store" });
    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null);
      const message =
        body &&
        typeof body === "object" &&
        "error" in body &&
        typeof body.error === "string"
          ? body.error
          : "Impossible de charger les utilisateurs.";
      throw Object.assign(new Error(message), { status: response.status });
    }
    return response.json() as Promise<T>;
  }
  return {
    getAdminUsers(query: AdminUsersQuery = {}, signal?: AbortSignal) {
      const params = new URLSearchParams();
      if (query.q) params.set("q", query.q);
      if (query.tier) params.set("tier", query.tier);
      if (query.assets) params.set("assets", query.assets);
      if (query.page) params.set("page", String(query.page));
      return read<AdminUsersPage>(`/admin/users?${params}`, signal);
    },
    getAdminUser(id: number, signal?: AbortSignal) {
      return read<AdminUserDetail>(
        `/admin/users/${encodeURIComponent(id)}`,
        signal,
      );
    },
  };
}
