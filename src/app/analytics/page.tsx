import { getCurrentUser } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import { AnalyticsClient } from "@/components/AnalyticsClient";
import type { BusinessSummary, DailyPnlRow, HoldingClock } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const user = await getCurrentUser();
  const sql = getSql();

  const [clockRows, bizRows, pnlRows, consolidatedRows, cannibRows] =
    await Promise.all([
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
          p.business_id, b.slug, b.brand_name, b.sector,
          p.sim_day, p.sim_date::text AS sim_date, p.orders_count,
          p.gross_revenue::float8 AS gross_revenue,
          p.discounts::float8 AS discounts,
          p.net_revenue::float8 AS net_revenue,
          p.cogs::float8 AS cogs,
          p.waste_and_returns_cost::float8 AS waste_and_returns_cost,
          p.labor_cost::float8 AS labor_cost,
          p.rent_and_overhead::float8 AS rent_and_overhead,
          p.marketing_cost::float8 AS marketing_cost,
          p.shipping_expense::float8 AS shipping_expense,
          p.bank_fees_and_interest::float8 AS bank_fees_and_interest,
          p.net_profit::float8 AS net_profit,
          p.ending_cash::float8 AS ending_cash,
          p.accounting_drift::float8 AS accounting_drift
        FROM daily_business_pnl p
        JOIN businesses b ON b.id = p.business_id
        ORDER BY p.sim_day ASC, p.business_id ASC
      `,
      sql`
        SELECT
          sim_day, sim_date::text AS sim_date,
          standalone_net_revenue::float8 AS standalone_net_revenue,
          intercompany_eliminated_revenue::float8 AS intercompany_eliminated_revenue,
          consolidated_net_revenue::float8 AS consolidated_net_revenue,
          consolidated_net_profit::float8 AS consolidated_net_profit,
          elimination_variance::float8 AS elimination_variance
        FROM v_holding_consolidated_daily
        ORDER BY sim_day ASC
      `,
      sql`
        SELECT
          sector, slug, active_customers, brand_orders, multi_brand_switchers,
          cross_shop_rate_pct::float8 AS cross_shop_rate_pct
        FROM v_cannibalization_matrix
        ORDER BY sector, slug
      `,
    ]);

  const clock = (clockRows[0] as HoldingClock | undefined) ?? null;
  const businesses = bizRows as BusinessSummary[];
  const consolidatedCash = businesses.reduce((a, b) => a + b.cash_balance, 0);

  return (
    <AppShell user={user} clock={clock} consolidatedCash={consolidatedCash}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <AnalyticsClient
        businesses={businesses}
        allPnl={pnlRows as DailyPnlRow[]}
        consolidatedDaily={
          consolidatedRows as Array<{
            sim_day: number;
            sim_date: string;
            standalone_net_revenue: number;
            intercompany_eliminated_revenue: number;
            consolidated_net_revenue: number;
            consolidated_net_profit: number;
            elimination_variance: number;
          }>
        }
        cannibalization={
          cannibRows as Array<{
            sector: string;
            slug: string;
            active_customers: number;
            brand_orders: number;
            multi_brand_switchers: number;
            cross_shop_rate_pct: number;
          }>
        }
      />
      </div>
    </AppShell>
  );
}
