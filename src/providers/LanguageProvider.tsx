import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Updates from "expo-updates";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { I18nManager } from "react-native";
import en from "../i18n/en";
import ur from "../i18n/ur";

export type Language = "en" | "ur";
export type TranslationKey = keyof typeof en;
type TranslationParams = Record<string, string | number>;
type LanguageContextValue = {
  lang: Language;
  ready: boolean;
  hasChosenLanguage: boolean;
  storageError: unknown | null;
  t: (key: TranslationKey, params?: TranslationParams) => string;
  chooseLang: (lang: Language) => Promise<void>;
};

const LANGUAGE_STORAGE_KEY = "ses-language-v1";
const translations: Record<Language, Record<TranslationKey, string>> = { en, ur };
const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: React.PropsWithChildren) {
  const [lang, setLang] = useState<Language>("en");
  const [ready, setReady] = useState(false);
  const [hasChosenLanguage, setHasChosenLanguage] = useState(false);
  const [storageError, setStorageError] = useState<unknown | null>(null);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(LANGUAGE_STORAGE_KEY)
      .then((storedLanguage) => {
        if (!active) return;
        if (storedLanguage === "en" || storedLanguage === "ur") {
          setLang(storedLanguage);
          setHasChosenLanguage(true);
        }
      })
      .catch((error: unknown) => {
        if (active) setStorageError(error);
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const chooseLang = useCallback(async (nextLanguage: Language) => {
    const previousLanguage = lang;
    setLang(nextLanguage);
    setHasChosenLanguage(true);
    setStorageError(null);
    try {
      await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, nextLanguage);
    } catch (error) {
      setStorageError(error);
      throw error;
    }

    if (previousLanguage !== nextLanguage && (previousLanguage === "ur" || nextLanguage === "ur")) {
      I18nManager.allowRTL(nextLanguage === "ur");
      I18nManager.forceRTL(nextLanguage === "ur");
      await Updates.reloadAsync();
    }
  }, [lang]);

  const t = useCallback((key: TranslationKey, params: TranslationParams = {}) => {
    const template = translations[lang][key];
    return template.replace(/\{(\w+)\}/g, (match, name: string) =>
      Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
    );
  }, [lang]);
  const value = useMemo(
    () => ({ lang, ready, hasChosenLanguage, storageError, t, chooseLang }),
    [lang, ready, hasChosenLanguage, storageError, t, chooseLang],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLang() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLang must be used inside LanguageProvider.");
  return context;
}
