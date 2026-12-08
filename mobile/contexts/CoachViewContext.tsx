import { createContext, ReactNode, useContext, useState } from "react";

type CoachViewContextValue = {
  coachViewMode: boolean;
  toggleCoachView: () => void;
};

const CoachViewContext = createContext<CoachViewContextValue | undefined>(undefined);

export function CoachViewProvider({ children }: { children: ReactNode }) {
  const [coachViewMode, setCoachViewMode] = useState(true);

  return (
    <CoachViewContext.Provider
      value={{ coachViewMode, toggleCoachView: () => setCoachViewMode((current) => !current) }}
    >
      {children}
    </CoachViewContext.Provider>
  );
}

export function useCoachView() {
  const context = useContext(CoachViewContext);
  if (!context) throw new Error("useCoachView must be used within a CoachViewProvider.");
  return context;
}
