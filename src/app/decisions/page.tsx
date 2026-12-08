import { getCurrentUser } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import { DecisionsClient } from "@/components/DecisionsClient";
import { loadEvaluatedDecisions } from "@/lib/decisionEval";
import type {
  BusinessOperatingParams,
  BusinessSummary,
  HoldingClock,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DecisionsPage() {
  const user = await getCurrentUser();
  const sql = getSql();

  const [clockRows, bizRows, paramRows, evaluations] = await Promise.all([
    sql`SELECT current_sim_day, sim_date::text AS sim_date, is_running FROM sim_global_clock WHERE id = 1 LIMIT 1`,
    sql`
      SELECT
        id, slug, brand_name, sector, sub_sector, tagline, status,
        current_sim_day, opening_cash::float8 AS opening_cash,
        cash_balance::float8 AS cash_balance, credit_limit::float8 AS credit_limit
      FROM businesses
      ORDER BY id ASC
    `,
    sql`
      SELECT
        business_id,
        price_multiplier::float8 AS price_multiplier,
        promo_discount_pct::float8 AS promo_discount_pct,
        staff_per_shift,
        hourly_wage::float8 AS hourly_wage,
        daily_marketing_budget::float8 AS daily_marketing_budget,
        daily_rent_overhead::float8 AS daily_rent_overhead,
        delivery_fee_charged::float8 AS delivery_fee_charged,
        mdr_rate::float8 AS mdr_rate
      FROM business_operating_params
      ORDER BY business_id ASC
    `,
    loadEvaluatedDecisions(),
  ]);

  const clock = (clockRows[0] as HoldingClock | undefined) ?? null;
  const businesses = bizRows as BusinessSummary[];
  const consolidatedCash = businesses.reduce((a, b) => a + b.cash_balance, 0);

  return (
    <AppShell user={user} clock={clock} consolidatedCash={consolidatedCash}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <DecisionsClient
        user={user}
        businesses={businesses}
        params={paramRows as BusinessOperatingParams[]}
        decisions={evaluations}
      />
      </div>
    </AppShell>
  );
}
