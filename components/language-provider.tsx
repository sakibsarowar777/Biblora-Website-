"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getLanguageDirection, languageOptions, type LanguageCode } from "@/lib/i18n/languages";

type LanguageContextValue = { language: LanguageCode; setLanguage: (language: LanguageCode) => void; countryCode: string | null; ready: boolean };
const LanguageContext = createContext<LanguageContextValue | null>(null);
const STORAGE_KEY = "biblora.language.v1";

export function LanguageProvider({ children, initialLanguage, countryCode: initialCountryCode }: {
  children: ReactNode; initialLanguage: LanguageCode; countryCode: string | null;
}) {
  const [language, setLanguageState] = useState<LanguageCode>(initialLanguage);
  const [countryCode] = useState<string | null>(initialCountryCode);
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
    let selected = initialLanguage;
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored && languageOptions.some((item) => item.code === stored)) selected = stored as LanguageCode;
    } catch { /* use server-detected locale */ }
    applyLanguage(selected);
    setReady(true);
  }, [applyLanguage, initialLanguage]);
  const value = useMemo(() => ({ language, setLanguage, countryCode, ready }), [language, setLanguage, countryCode, ready]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used inside LanguageProvider");
  return context;
}
