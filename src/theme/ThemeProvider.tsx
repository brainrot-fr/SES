import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useColorScheme } from "react-native";
import { darkTheme, lightTheme, type Theme, type ThemeMode } from "./tokens";

const THEME_STORAGE_KEY = "ses-theme-mode-v1";

type ThemeContextValue = {
  theme: Theme;
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => Promise<void>;
  toggleTheme: () => Promise<void>;
  storageError: unknown | null;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: React.PropsWithChildren) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>("system");
  const [storageError, setStorageError] = useState<unknown | null>(null);
  const resolvedScheme = mode === "system" ? systemScheme : mode;
  const theme = resolvedScheme === "dark" ? darkTheme : lightTheme;

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((storedMode) => {
        if (!active) return;
        if (storedMode === "system" || storedMode === "light" || storedMode === "dark") {
          setModeState(storedMode);
        }
      })
      .catch((error: unknown) => {
        if (active) setStorageError(error);
      });
    return () => {
      active = false;
    };
  }, []);

  const setMode = useCallback(async (nextMode: ThemeMode) => {
    setModeState(nextMode);
    setStorageError(null);
    try {
      await AsyncStorage.setItem(THEME_STORAGE_KEY, nextMode);
    } catch (error) {
      setStorageError(error);
      throw error;
    }
  }, []);

  const toggleTheme = useCallback(
    () => setMode(theme.scheme === "dark" ? "light" : "dark"),
    [setMode, theme.scheme],
  );
  const value = useMemo(
    () => ({ theme, mode, setMode, toggleTheme, storageError }),
    [theme, mode, setMode, toggleTheme, storageError],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider.");
  return context;
}
