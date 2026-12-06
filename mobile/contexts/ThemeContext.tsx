import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { StatusBar } from "react-native";

import { palettes, ColorScheme } from "../constants/colours";
import { list, save } from "../repositories/records";

type ThemeContextValue = {
  colorScheme: ColorScheme;
  colors: (typeof palettes)[ColorScheme];
  ready: boolean;
  error: string;
  setColorScheme: (colorScheme: ColorScheme) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [colorScheme, setColorSchemeState] = useState<ColorScheme>("dark");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void list("settings")
      .then((rows) => {
        const settings =
          rows.find((row) => row.id === "timer-defaults") ?? rows[0];
        const savedScheme = settings?.fields.colorScheme;
        if (active && (savedScheme === "dark" || savedScheme === "light")) {
          setColorSchemeState(savedScheme);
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

  const setColorScheme = useCallback(async (nextScheme: ColorScheme) => {
    try {
      const rows = await list("settings");
      const settings =
        rows.find((row) => row.id === "timer-defaults") ?? rows[0];
      await save(
        "settings",
        { ...(settings?.fields ?? {}), colorScheme: nextScheme },
        settings?.id ?? "timer-defaults"
      );
      setColorSchemeState(nextScheme);
      setError("");
    } catch (cause) {
      setError(String(cause));
      throw cause;
    }
  }, []);

  const value = useMemo(
    () => ({
      colorScheme,
      colors: palettes[colorScheme],
      ready,
      error,
      setColorScheme,
    }),
    [colorScheme, ready, error, setColorScheme]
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
