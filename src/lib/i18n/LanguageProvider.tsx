"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { en } from "@/lib/i18n/dictionaries/en";
import { id } from "@/lib/i18n/dictionaries/id";
import {
  formatCurrency,
  formatNumber,
  formatPercent,
  formatSimDate,
} from "@/lib/i18n/formatters";
import type { Locale, TranslationDictionary } from "@/lib/i18n/types";

const LOCALE_STORAGE_KEY = "hawthorne_locale";

interface LanguageContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: TranslationDictionary;
  fmtUsd: (val: number, decimals?: number) => string;
  fmtNum: (val: number, decimals?: number) => string;
  fmtPct: (val: number, decimals?: number) => string;
  fmtDate: (isoDate: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  useEffect(() => {
    setLocaleState(initialLocale);
  }, [initialLocale]);

  const setLocale = useCallback(
    (next: Locale) => {
      if (next === locale) return;
      setLocaleState(next);
      try {
        document.documentElement.lang = next;
        window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
      } catch {
        // ignore storage restrictions
      }
      void fetch("/api/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: next }),
      })
        .catch(() => {})
        .finally(() => {
          router.refresh();
        });
    },
    [locale, router]
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      locale,
      setLocale,
      t: locale === "id" ? id : en,
      fmtUsd: (val: number, decimals = 2) =>
        formatCurrency(val, locale, decimals),
      fmtNum: (val: number, decimals = 0) =>
        formatNumber(val, locale, decimals),
      fmtPct: (val: number, decimals = 1) =>
        formatPercent(val, locale, decimals),
      fmtDate: (isoDate: string) => formatSimDate(isoDate, locale),
    }),
    [locale, setLocale]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useI18n(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      locale: "en",
      setLocale: () => {},
      t: en,
      fmtUsd: (val: number, decimals = 2) =>
        formatCurrency(val, "en", decimals),
      fmtNum: (val: number, decimals = 0) =>
        formatNumber(val, "en", decimals),
      fmtPct: (val: number, decimals = 1) =>
        formatPercent(val, "en", decimals),
      fmtDate: (isoDate: string) => formatSimDate(isoDate, "en"),
    };
  }
  return ctx;
}
