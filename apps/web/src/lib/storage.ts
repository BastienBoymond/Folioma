import type { StorageAdapter, AuthState } from "@folioma/api-client";
import type { MarketStorage } from "@folioma/shared-types";

export const marketStorage: MarketStorage = {
  async get(key) {
    if (typeof localStorage === "undefined") return undefined;
    const raw = localStorage.getItem(`folioma:${key}`);
    return raw ? JSON.parse(raw) : undefined;
  },
  async set(key, value) {
    if (typeof localStorage !== "undefined") localStorage.setItem(`folioma:${key}`, JSON.stringify(value));
  },
};

const STORAGE_KEY = "folioma_auth";

export const browserStorage: StorageAdapter = {
  async get(): Promise<AuthState | null> {
    if (typeof window === "undefined") return null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  async set(state: AuthState): Promise<void> {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  },
  async clear(): Promise<void> {
    localStorage.removeItem(STORAGE_KEY);
  },
};
