import { NextRequest, NextResponse } from "next/server";
import { createSession, hashPassword } from "@/lib/auth";
import { getSql } from "@/lib/db";
import type { AuthUser } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      email?: string;
      password?: string;
      display_name?: string;
    };

    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";
    const displayName = (body.display_name ?? "").trim();

    if (!email || !email.includes("@")) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters long." },
        { status: 400 }
      );
    }

    if (!displayName || displayName.length < 2) {
      return NextResponse.json(
        { error: "Display name must be at least 2 characters." },
        { status: 400 }
      );
    }

    const sql = getSql();
    const existing = await sql`
      SELECT id FROM users WHERE email = ${email} LIMIT 1
    `;
    if (existing.length > 0) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const passwordHash = hashPassword(password);

    // First registered user automatically receives 'admin'; subsequent users receive 'customer'.
    const inserted = await sql`
      INSERT INTO users (email, display_name, password_hash, role)
      VALUES (
        ${email},
        ${displayName},
        ${passwordHash},
        CASE WHEN NOT EXISTS (SELECT 1 FROM users) THEN 'admin' ELSE 'customer' END
      )
      RETURNING id::text AS id, email, display_name, role, created_at::text AS created_at
    `;

    const user = inserted[0] as AuthUser;
    await createSession(user.id);

    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Registration failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
