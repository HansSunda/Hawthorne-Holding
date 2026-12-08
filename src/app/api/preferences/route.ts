import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getSql } from "@/lib/db";
import type { Locale } from "@/lib/i18n/types";

export const dynamic = "force-dynamic";
export const LOCALE_COOKIE_NAME = "hawthorne_locale";

function parseLocale(raw: unknown): Locale | null {
  if (raw === "en" || raw === "id") return raw;
  return null;
}

export async function GET() {
  try {
    const cookieStore = await cookies();
    const cookieLocale = parseLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);
    const user = await getCurrentUser();

    if (user) {
      const sql = getSql();
      const rows = await sql`
        SELECT locale
        FROM user_preferences
        WHERE user_id = ${user.id}::uuid
        LIMIT 1
      `;
      const dbLocale = parseLocale((rows[0] as { locale?: string } | undefined)?.locale);
      if (dbLocale) {
        return NextResponse.json({ locale: dbLocale, source: "database" });
      }
    }

    return NextResponse.json({
      locale: cookieLocale ?? "en",
      source: cookieLocale ? "cookie" : "default",
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load preferences";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as { locale?: unknown };
    const locale = parseLocale(body.locale);

    if (!locale) {
      return NextResponse.json(
        { error: "Invalid locale. Supported values: 'en' | 'id'." },
        { status: 400 }
      );
    }

    const user = await getCurrentUser();
    if (user) {
      const sql = getSql();
      await sql`
        INSERT INTO user_preferences (user_id, locale, updated_at)
        VALUES (${user.id}::uuid, ${locale}, now())
        ON CONFLICT (user_id) DO UPDATE
        SET locale = EXCLUDED.locale, updated_at = now()
      `;
    }

    const res = NextResponse.json({ ok: true, locale });
    res.cookies.set(LOCALE_COOKIE_NAME, locale, {
      httpOnly: false,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
    return res;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update preferences";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
