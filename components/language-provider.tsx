"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getLanguageDirection, languageOptions, normalizeLanguageCode, type LanguageCode } from "@/lib/i18n/languages";

type LanguageContextValue = {
  language: LanguageCode;
  setLanguage: (language: LanguageCode) => void;
  countryCode: string | null;
  ready: boolean;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);
const STORAGE_KEY = "biblora.language.v1";

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>("en");
  const [countryCode, setCountryCode] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const applyLanguage = useCallback((next: LanguageCode) => {
    setLanguageState(next);
    if (typeof document !== "undefined") {
      document.documentElement.lang = next;
      document.documentElement.dir = getLanguageDirection(next);
    }
  }, []);

  const setLanguage = useCallback((next: LanguageCode) => {
    applyLanguage(next);
    try { window.localStorage.setItem(STORAGE_KEY, next); } catch { /* storage may be disabled */ }
  }, [applyLanguage]);

  useEffect(() => {
    let active = true;
    const fallback = normalizeLanguageCode(navigator.languages?.[0] || navigator.language) ?? "en";
    let saved: LanguageCode | null = null;
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored && languageOptions.some((item) => item.code === stored)) saved = stored as LanguageCode;
    } catch { /* continue with automatic detection */ }

    if (saved) {
      applyLanguage(saved);
      setReady(true);
      return;
    }

    fetch("/api/locale", { headers: { Accept: "application/json" }, cache: "no-store" })
      .then(async (response) => response.ok ? response.json() : null)
      .then((data: { languageCode?: string; countryCode?: string | null } | null) => {
        if (!active) return;
        setCountryCode(data?.countryCode ?? null);
        applyLanguage(normalizeLanguageCode(data?.languageCode) ?? fallback);
      })
      .catch(() => { if (active) applyLanguage(fallback); })
      .finally(() => { if (active) setReady(true); });

    return () => { active = false; };
  }, [applyLanguage]);

  const value = useMemo(() => ({ language, setLanguage, countryCode, ready }), [language, setLanguage, countryCode, ready]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used inside LanguageProvider");
  return context;
}
