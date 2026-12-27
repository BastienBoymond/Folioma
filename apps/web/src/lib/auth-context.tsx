"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { resetAnalyticsSession } from "./analytics";
import { api } from "./api";
import type { AuthUser } from "@folioma/api-client";

interface AuthCtx {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  googleLogin: (idToken: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const u = await api.getProfile().catch(() => api.getUser());
    if (u) {
      try {
        const sub = await api.getSubscription();
        setUser({ ...u, tier: sub.tier, billingEnabled: sub.billingEnabled });
      } catch {
        setUser(u);
      }
    } else {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    refreshUser().finally(() => setLoading(false));
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string) => {
    const u = await api.login(email, password);
    try {
      const sub = await api.getSubscription();
      setUser({ ...u, tier: sub.tier, billingEnabled: sub.billingEnabled });
    } catch {
      setUser(u);
    }
  }, []);

  const register = useCallback(async (email: string, password: string) => {
    const u = await api.register(email, password);
    setUser(u);
  }, []);

  const googleLogin = useCallback(async (idToken: string) => {
    const u = await api.googleLogin(idToken);
    try {
      const sub = await api.getSubscription();
      setUser({ ...u, tier: sub.tier, billingEnabled: sub.billingEnabled });
    } catch {
      setUser(u);
    }
  }, []);

  const logout = useCallback(async () => {
    await api.logout();
    resetAnalyticsSession();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, googleLogin, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
