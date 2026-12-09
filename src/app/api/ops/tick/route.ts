import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { advanceHoldingSimulation } from "@/lib/sim/runner";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const preferredRegion = "sin1";

export async function GET() {
  try {
    const sql = getSql();

    // Atomically acquire tick lock only when running and interval elapsed
    const lockedRows = await sql`
      UPDATE sim_global_clock
      SET active_tick_lock = true, updated_at = now()
      WHERE id = 1
        AND is_running = true
        AND (active_tick_lock = false OR updated_at < now() - interval '60 seconds')
        AND (
          last_real_tick_at IS NULL
          OR EXTRACT(EPOCH FROM (now() - last_real_tick_at)) * 1000
             >= GREATEST(15000, (tick_interval_minutes * 60000.0) / GREATEST(0.25, speed_multiplier))
        )
      RETURNING
        current_sim_day,
        sim_date::text AS sim_date,
        speed_multiplier::float8 AS speed_multiplier
    `;

    if (lockedRows.length > 0) {
      try {
        const activeRows = await sql`
          SELECT slug
          FROM businesses
          WHERE is_auto_running = true
          ORDER BY id ASC
        `;
        const runningSlugs = (activeRows as Array<{ slug: string }>).map(
          (r) => r.slug
        );

        if (runningSlugs.length > 0) {
          const result = await advanceHoldingSimulation(1, {
            activeSlugs: runningSlugs,
          });
          return NextResponse.json({
            ok: true,
            ticked: true,
            result,
            runningSlugs,
          });
        }

        await sql`
          UPDATE sim_global_clock
          SET is_running = false, updated_at = now()
          WHERE id = 1
        `;
        return NextResponse.json({
          ok: true,
          ticked: false,
          runningSlugs: [],
        });
      } finally {
        await sql`UPDATE sim_global_clock SET active_tick_lock = false WHERE id = 1`;
      }
    }

    const [clockRows, activeRows] = await Promise.all([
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
      sql`
        SELECT slug
        FROM businesses
        WHERE is_auto_running = true
        ORDER BY id ASC
      `,
    ]);

    return NextResponse.json({
      ok: true,
      ticked: false,
      clock: clockRows[0] ?? null,
      runningSlugs: (activeRows as Array<{ slug: string }>).map((r) => r.slug),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Auto-tick check failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
