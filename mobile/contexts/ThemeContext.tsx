import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { StatusBar, useColorScheme } from "react-native";

import { palettes, ColorScheme } from "../constants/colours";
import { list, save } from "../repositories/records";

export type ThemePreference = ColorScheme | "system";

type ThemeContextValue = {
  colorScheme: ColorScheme;
  preference: ThemePreference;
  colors: (typeof palettes)[ColorScheme];
  ready: boolean;
  error: string;
  setThemePreference: (preference: ThemePreference) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>("dark");
  const systemScheme = useColorScheme();
  const colorScheme: ColorScheme =
    preference === "system" ? (systemScheme === "light" ? "light" : "dark") : preference;
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void list("settings")
      .then((rows) => {
        const settings =
          rows.find((row) => row.id === "timer-defaults") ?? rows[0];
        const savedScheme = settings?.fields.colorScheme;
        if (
          active &&
          (savedScheme === "dark" || savedScheme === "light" || savedScheme === "system")
        ) {
          setPreferenceState(savedScheme);
        }
      })
      .catch((cause) => {
        if (active) setError(String(cause));
      })
      .finally(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const setThemePreference = useCallback(async (nextPreference: ThemePreference) => {
    try {
      const rows = await list("settings");
      const settings =
        rows.find((row) => row.id === "timer-defaults") ?? rows[0];
      await save(
        "settings",
        { ...(settings?.fields ?? {}), colorScheme: nextPreference },
        settings?.id ?? "timer-defaults"
      );
      setPreferenceState(nextPreference);
      setError("");
    } catch (cause) {
      setError(String(cause));
      throw cause;
    }
  }, []);

  const value = useMemo(
    () => ({
      colorScheme,
      preference,
      colors: palettes[colorScheme],
      ready,
      error,
      setThemePreference,
    }),
    [colorScheme, preference, ready, error, setThemePreference]
  );

  return (
    <ThemeContext.Provider value={value}>
      <StatusBar
        barStyle={colorScheme === "light" ? "dark-content" : "light-content"}
      />
      {children}
    </ThemeContext.Provider>
  );
}

export function useAppTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useAppTheme must be used within a ThemeProvider.");
  }
  return context;
}
