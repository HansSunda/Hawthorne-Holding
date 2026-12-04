import { getCurrentUser } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import { LoginClient } from "@/components/LoginClient";
import type { AuthUser, HoldingClock } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentUser();
  const sql = getSql();

  const [clockRows, cashRows, usersRows] = await Promise.all([
    sql`SELECT current_sim_day, sim_date::text AS sim_date, is_running FROM sim_global_clock WHERE id = 1 LIMIT 1`,
    sql`SELECT COALESCE(SUM(cash_balance), 0)::float8 AS total_cash FROM businesses`,
    user?.role === "admin"
      ? sql`SELECT id::text AS id, email, display_name, role, created_at::text AS created_at FROM users ORDER BY created_at ASC`
      : Promise.resolve([]),
  ]);

  const clock = (clockRows[0] as HoldingClock | undefined) ?? null;
  const consolidatedCash =
    (cashRows[0] as { total_cash: number } | undefined)?.total_cash ?? 0;

  return (
    <AppShell
      user={user}
      clock={clock}
      consolidatedCash={consolidatedCash}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <LoginClient
          initialUser={user}
          initialUsersList={usersRows as AuthUser[]}
        />
      </div>
    </AppShell>
  );
}
