import { getCurrentUser } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import { DecisionsClient } from "@/components/DecisionsClient";
import type { DecisionEvaluation } from "@/app/api/decisions/route";
import type {
  BusinessOperatingParams,
  BusinessSummary,
  HoldingClock,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DecisionsPage() {
  const user = await getCurrentUser();
  const sql = getSql();

  const [clockRows, bizRows, paramRows, decRows, pnlRows] = await Promise.all([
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
    sql`
      SELECT
        d.id::int AS id, d.business_id, b.slug, b.brand_name, b.sector,
        d.sim_day, d.decision_type, d.title, d.description,
        d.parameter_before, d.parameter_after, d.actor_email,
        d.created_at::text AS created_at
      FROM management_decisions d
      JOIN businesses b ON b.id = d.business_id
      ORDER BY d.sim_day DESC, d.id DESC
    `,
    sql`
      SELECT
        p.business_id, b.slug, b.brand_name, b.sector, p.sim_day,
        p.orders_count, p.net_revenue::float8 AS net_revenue,
        p.net_profit::float8 AS net_profit,
        COALESCE(p.waste_and_returns_cost, 0)::float8 AS waste_and_returns_cost
      FROM daily_business_pnl p
      JOIN businesses b ON b.id = p.business_id
    `,
  ]);

  const clock = (clockRows[0] as HoldingClock | undefined) ?? null;
  const businesses = bizRows as BusinessSummary[];
  const consolidatedCash = businesses.reduce((a, b) => a + b.cash_balance, 0);

  type PnlEntry = {
    business_id: number;
    slug: string;
    brand_name: string;
    sector: string;
    sim_day: number;
    orders_count: number;
    net_revenue: number;
    net_profit: number;
    waste_and_returns_cost: number;
  };
  const allPnl = pnlRows as PnlEntry[];
  const avg = (arr: number[]) =>
    arr.length > 0
      ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 100) / 100
      : 0;

  const evaluations: DecisionEvaluation[] = (
    decRows as Array<{
      id: number;
      business_id: number;
      slug: string;
      brand_name: string;
      sector: string;
      sim_day: number;
      decision_type: string;
      title: string;
      description: string;
      parameter_before: Record<string, unknown>;
      parameter_after: Record<string, unknown>;
      actor_email: string | null;
      created_at: string;
    }>
  ).map((d) => {
    const tBefore = allPnl.filter(
      (p) =>
        p.business_id === d.business_id &&
        p.sim_day > Math.max(0, d.sim_day - 7) &&
        p.sim_day <= d.sim_day
    );
    const tAfter = allPnl.filter(
      (p) =>
        p.business_id === d.business_id &&
        p.sim_day > d.sim_day &&
        p.sim_day <= d.sim_day + 7
    );
    const peerSlugs = Array.from(
      new Set(
        allPnl
          .filter((p) => p.sector === d.sector && p.business_id !== d.business_id)
          .map((p) => p.slug)
      )
    );
    const spillovers = peerSlugs.map((peerSlug) => {
      const pBefore = allPnl.filter(
        (p) =>
          p.slug === peerSlug &&
          p.sim_day > Math.max(0, d.sim_day - 7) &&
          p.sim_day <= d.sim_day
      );
      const pAfter = allPnl.filter(
        (p) =>
          p.slug === peerSlug &&
          p.sim_day > d.sim_day &&
          p.sim_day <= d.sim_day + 7
      );
      const bRev = avg(pBefore.map((x) => x.net_revenue));
      const aRev = avg(pAfter.map((x) => x.net_revenue));
      return {
        slug: peerSlug,
        brand_name:
          pBefore[0]?.brand_name ?? pAfter[0]?.brand_name ?? peerSlug,
        before_avg_rev: bRev,
        after_avg_rev: aRev,
        delta_pct:
          bRev > 0 ? Math.round(((aRev - bRev) / bRev) * 10000) / 100 : 0,
      };
    });

    return {
      ...d,
      before_days: tBefore.length,
      after_days: tAfter.length,
      before_avg_rev: avg(tBefore.map((x) => x.net_revenue)),
      after_avg_rev: avg(tAfter.map((x) => x.net_revenue)),
      before_avg_profit: avg(tBefore.map((x) => x.net_profit)),
      after_avg_profit: avg(tAfter.map((x) => x.net_profit)),
      before_avg_orders: avg(tBefore.map((x) => x.orders_count)),
      after_avg_orders: avg(tAfter.map((x) => x.orders_count)),
      before_avg_waste: avg(tBefore.map((x) => x.waste_and_returns_cost)),
      after_avg_waste: avg(tAfter.map((x) => x.waste_and_returns_cost)),
      spillovers,
    };
  });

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
