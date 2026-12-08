import { getCurrentUser } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { loadAdminDiagnostics } from "@/lib/adminDiagnostics";
import { AppShell } from "@/components/AppShell";
import { ConfigurationClient } from "@/components/ConfigurationClient";
import type { HoldingClock } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ConfigurationPage() {
  const user = await getCurrentUser();
  const sql = getSql();

  const [clockRows, cashRows] = await Promise.all([
    sql`
      SELECT
        current_sim_day,
        sim_date::text AS sim_date,
        is_running,
        speed_multiplier::float8 AS speed_multiplier,
        tick_interval_minutes::float8 AS tick_interval_minutes,
        last_real_tick_at::text AS last_real_tick_at
      FROM sim_global_clock
      WHERE id = 1
      LIMIT 1
    `,
    sql`SELECT COALESCE(SUM(cash_balance), 0)::float8 AS consolidated_cash FROM businesses`,
  ]);

  const clock = (clockRows[0] as HoldingClock | undefined) ?? null;
  const consolidatedCash = Number(
    (cashRows[0] as { consolidated_cash: number } | undefined)?.consolidated_cash ?? 0
  );

  const initialData =
    user && (user.role === "admin" || user.role === "analyst")
      ? await loadAdminDiagnostics(user.role)
      : null;

  return (
    <AppShell
      user={user}
      clock={clock}
      consolidatedCash={consolidatedCash}
      activeBrandSlug={null}
    >
      <ConfigurationClient user={user} initialData={initialData} />
    </AppShell>
  );
}
