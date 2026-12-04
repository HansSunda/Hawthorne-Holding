import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getSql } from "@/lib/db";
import type { UserRole } from "@/lib/types";

export const dynamic = "force-dynamic";

const ALLOWED_ROLES: UserRole[] = ["customer", "analyst", "manager", "admin"];

export async function GET() {
  const auth = await requireRole("admin");
  if (auth.errorResponse) return auth.errorResponse;

  const sql = getSql();
  const users = await sql`
    SELECT
      id::text AS id,
      email,
      display_name,
      role,
      created_at::text AS created_at
    FROM users
    ORDER BY created_at ASC
  `;

  return NextResponse.json({ users });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireRole("admin");
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = (await req.json()) as {
      userId?: string;
      role?: UserRole;
    };

    const userId = (body.userId ?? "").trim();
    const role = body.role;

    if (!userId || !role || !ALLOWED_ROLES.includes(role)) {
      return NextResponse.json(
        { error: "Invalid userId or role." },
        { status: 400 }
      );
    }

    const sql = getSql();
    const targetRows = await sql`
      SELECT id::text AS id, role FROM users WHERE id = ${userId}::uuid LIMIT 1
    `;
    const target = targetRows[0] as { id: string; role: UserRole } | undefined;
    if (!target) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    if (target.role === "admin" && role !== "admin") {
      const adminCountRes = await sql`
        SELECT COUNT(*)::int AS cnt FROM users WHERE role = 'admin'
      `;
      const adminCount = (adminCountRes[0] as { cnt: number }).cnt;
      if (adminCount <= 1) {
        return NextResponse.json(
          { error: "Cannot demote the last remaining administrator." },
          { status: 400 }
        );
      }
    }

    const updated = await sql`
      UPDATE users
      SET role = ${role}, updated_at = now()
      WHERE id = ${userId}::uuid
      RETURNING id::text AS id, email, display_name, role, created_at::text AS created_at
    `;

    return NextResponse.json({ user: updated[0] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update role";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
