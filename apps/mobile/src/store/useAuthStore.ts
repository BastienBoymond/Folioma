import { create } from "zustand";
import * as api from "../services/api";
import type { AuthUser } from "../services/api";

interface AuthStore {
  user: AuthUser | null;
  loggedIn: boolean;
  loading: boolean;

  /** Check persisted auth state on app start */
  init: () => Promise<void>;

  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  googleLogin: (idToken: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  loggedIn: false,
  loading: true,

  init: async () => {
    try {
      const user = await api.getUser();
      set({ user, loggedIn: user !== null, loading: false });
    } catch {
      set({ user: null, loggedIn: false, loading: false });
    }
  },

  login: async (email, password) => {
    const user = await api.login(email, password);
    set({ user, loggedIn: true });
  },

  register: async (email, password) => {
    const user = await api.register(email, password);
    set({ user, loggedIn: true });
  },

  googleLogin: async (idToken) => {
    const user = await api.googleLogin(idToken);
    set({ user, loggedIn: true });
  },

  logout: async () => {
    await api.logout();
    set({ user: null, loggedIn: false });
  },
}));
