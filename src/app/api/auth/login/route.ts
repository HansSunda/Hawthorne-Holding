import { NextRequest, NextResponse } from "next/server";
import { createSession, verifyPassword } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { logSystemEvent } from "@/lib/systemLog";
import type { AuthUser } from "@/lib/types";

export async function POST(req: NextRequest) {
  const started = Date.now();
  try {
    const body = (await req.json()) as {
      email?: string;
      password?: string;
    };

    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const sql = getSql();
    const rows = await sql`
      SELECT
        id::text AS id,
        email,
        display_name,
        password_hash,
        role,
        created_at::text AS created_at
      FROM users
      WHERE email = ${email}
      LIMIT 1
    `;

    const row = rows[0] as
      | (AuthUser & { password_hash: string })
      | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      void logSystemEvent({
        category: "auth",
        action: "login_failed",
        actorEmail: email,
        statusCode: 401,
        durationMs: Date.now() - started,
        severity: "warn",
        details: { reason: "invalid_credentials" },
      });
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    await createSession(row.id);

    void logSystemEvent({
      category: "auth",
      action: "login_success",
      actorEmail: row.email,
      actorRole: row.role,
      statusCode: 200,
      durationMs: Date.now() - started,
      severity: "info",
    });

    return NextResponse.json({
      user: {
        id: row.id,
        email: row.email,
        display_name: row.display_name,
        role: row.role,
        created_at: row.created_at,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sign in failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
