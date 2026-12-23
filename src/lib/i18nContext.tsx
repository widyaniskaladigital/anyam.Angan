import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  LANGUAGE_STORAGE_KEY,
  MESSAGES,
  WELCOME_SEEN_STORAGE_KEY,
  normalizeAppLanguage,
  type AppLanguage,
  type StudioMessages,
} from "./i18n";

interface I18nContextValue {
  lang: AppLanguage;
  setLang: (next: AppLanguage) => void;
  toggleLang: () => void;
  showWelcome: boolean;
  completeWelcome: (selectedLang: AppLanguage) => void;
  t: StudioMessages;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function readInitialLanguage(): AppLanguage {
  if (typeof window === "undefined") return "id";
  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (stored) return normalizeAppLanguage(stored);
    return "id";
  } catch {
    return "id";
  }
}

function readShouldShowWelcome(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(WELCOME_SEEN_STORAGE_KEY) !== "1";
  } catch {
    return false;
  }
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>(readInitialLanguage);
  const [showWelcome, setShowWelcome] = useState<boolean>(readShouldShowWelcome);

  useEffect(() => {
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
      // Ignore storage quota / privacy mode failures
    }
    document.documentElement.lang = lang;
    document.title = MESSAGES[lang].metaTitle;
  }, [lang]);

  const setLang = useCallback((next: AppLanguage) => {
    setLangState(normalizeAppLanguage(next));
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => (prev === "id" ? "en" : "id"));
  }, []);

  const completeWelcome = useCallback((selectedLang: AppLanguage) => {
    const normalized = normalizeAppLanguage(selectedLang);
    setLangState(normalized);
    setShowWelcome(false);
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, normalized);
      window.localStorage.setItem(WELCOME_SEEN_STORAGE_KEY, "1");
    } catch {
      // Ignore storage errors
    }
  }, []);

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      setLang,
      toggleLang,
      showWelcome,
      completeWelcome,
      t: MESSAGES[lang],
    }),
    [lang, setLang, toggleLang, showWelcome, completeWelcome]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used inside LanguageProvider");
  }
  return ctx;
}
