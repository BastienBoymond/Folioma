import { createContext, useContext, type ReactNode } from "react";

const NavigationContext = createContext<(to: string) => void>(() => {});

export function NavigationProvider({ navigate, children }: { navigate: (to: string) => void; children: ReactNode }) {
  return <NavigationContext.Provider value={navigate}>{children}</NavigationContext.Provider>;
}

export function useNavigate() {
  return useContext(NavigationContext);
}
