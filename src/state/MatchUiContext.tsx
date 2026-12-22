import { createContext, useContext, type ReactNode } from "react";
import { useMatchApp, type MatchApp } from "./useMatchApp";

const MatchUiContext = createContext<MatchApp | null>(null);

export function MatchUiProvider({ children }: { children: ReactNode }) {
  const app = useMatchApp();
  return <MatchUiContext.Provider value={app}>{children}</MatchUiContext.Provider>;
}

export function useMatchUi(): MatchApp {
  const value = useContext(MatchUiContext);
  if (!value) {
    throw new Error("useMatchUi måste användas inne i MatchUiProvider");
  }
  return value;
}
