import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import type { SqlExecutionResult, SqlTableMeta } from "@/lib/types";

export const dynamic = "force-dynamic";

const EXCLUDED_TABLES = new Set([
  "users",
  "user_sessions",
  "schema_migrations",
]);

export async function GET() {
  try {
    const sql = getSql();
    const rows = await sql`
      SELECT
        t.table_schema,
        t.table_name,
        t.table_type,
        c.column_name,
        c.data_type,
        c.ordinal_position
      FROM information_schema.tables t
      JOIN information_schema.columns c
        ON c.table_schema = t.table_schema
       AND c.table_name = t.table_name
      WHERE t.table_schema = 'public'
      ORDER BY t.table_type, t.table_name, c.ordinal_position
    `;

    const grouped = new Map<string, SqlTableMeta>();
    for (const r of rows as Array<{
      table_schema: string;
      table_name: string;
      table_type: "BASE TABLE" | "VIEW";
      column_name: string;
      data_type: string;
    }>) {
      if (EXCLUDED_TABLES.has(r.table_name)) continue;
      const existing = grouped.get(r.table_name);
      if (existing) {
        existing.columns.push({ name: r.column_name, type: r.data_type });
      } else {
        grouped.set(r.table_name, {
          schema_name: r.table_schema,
          table_name: r.table_name,
          table_type: r.table_type,
          columns: [{ name: r.column_name, type: r.data_type }],
        });
      }
    }

    return NextResponse.json({ tables: Array.from(grouped.values()) });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load schema";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const started = Date.now();
  try {
    const body = (await req.json()) as { query?: string };
    const query = (body.query ?? "").trim();

    if (!query) {
      return NextResponse.json(
        { error: "SQL query cannot be empty." },
        { status: 400 }
      );
    }

    const sql = getSql();
    const res = await sql`
      SELECT exec_readonly_sql(${query}) AS payload
    `;

    const payload = (
      res[0] as { payload: Omit<SqlExecutionResult, "duration_ms"> } | undefined
    )?.payload;

    if (!payload) {
      return NextResponse.json(
        { error: "Empty response from SQL sandbox." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ...payload,
      duration_ms: Date.now() - started,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "SQL execution failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
