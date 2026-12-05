import { getCurrentUser } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import { SqlLabPanel } from "@/components/SqlLabPanel";
import type { HoldingClock, SqlTableMeta } from "@/lib/types";

export const dynamic = "force-dynamic";

const EXCLUDED_TABLES = new Set([
  "users",
  "user_sessions",
  "schema_migrations",
]);

export default async function SqlLabPage() {
  const user = await getCurrentUser();
  const sql = getSql();

  const [clockRows, cashRows, schemaRows] = await Promise.all([
    sql`SELECT current_sim_day, sim_date::text AS sim_date, is_running FROM sim_global_clock WHERE id = 1 LIMIT 1`,
    sql`SELECT COALESCE(SUM(cash_balance), 0)::float8 AS total_cash FROM businesses`,
    sql`
      SELECT
        t.table_schema,
        t.table_name,
        t.table_type,
        c.column_name,
        c.data_type
      FROM information_schema.tables t
      JOIN information_schema.columns c
        ON c.table_schema = t.table_schema
       AND c.table_name = t.table_name
      WHERE t.table_schema = 'public'
      ORDER BY t.table_type, t.table_name, c.ordinal_position
    `,
  ]);

  const grouped = new Map<string, SqlTableMeta>();
  for (const r of schemaRows as Array<{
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

  const clock = (clockRows[0] as HoldingClock | undefined) ?? null;
  const consolidatedCash =
    (cashRows[0] as { total_cash: number } | undefined)?.total_cash ?? 0;

  return (
    <AppShell user={user} clock={clock} consolidatedCash={consolidatedCash}>
      <SqlLabPanel initialTables={Array.from(grouped.values())} dark />
    </AppShell>
  );
}
