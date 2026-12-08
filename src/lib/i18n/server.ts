import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { en } from "@/lib/i18n/dictionaries/en";
import { id } from "@/lib/i18n/dictionaries/id";
import type { Locale, TranslationDictionary } from "@/lib/i18n/types";

export const LOCALE_COOKIE_NAME = "hawthorne_locale";

export function normalizeLocale(raw: unknown): Locale {
  return raw === "id" ? "id" : "en";
}

export function getDictionary(locale: Locale): TranslationDictionary {
  return locale === "id" ? id : en;
}

export async function getServerLocale(): Promise<Locale> {
  try {
    const user = await getCurrentUser();
    if (user) {
      const sql = getSql();
      const rows = await sql`
        SELECT locale
        FROM user_preferences
        WHERE user_id = ${user.id}::uuid
        LIMIT 1
      `;
      const dbLocale = (rows[0] as { locale?: string } | undefined)?.locale;
      if (dbLocale === "en" || dbLocale === "id") {
        return dbLocale;
      }
    }
  } catch {
    // Fallback cleanly to cookie/default when DB preference lookup is unavailable
  }

  try {
    const cookieStore = await cookies();
    const rawCookie = cookieStore.get(LOCALE_COOKIE_NAME)?.value;
    if (rawCookie === "id" || rawCookie === "en") {
      return rawCookie;
    }
  } catch {
    // Ignore outside request context
  }

  return "en";
}
