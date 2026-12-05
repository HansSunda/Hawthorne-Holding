import { getCurrentUser } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import { OpsClient } from "@/components/OpsClient";
import type {
  BusinessOperatingParams,
  BusinessSummary,
  DailyPnlRow,
  HoldingClock,
  MarketShareRow,
  ReconciliationRow,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function OpsPage() {
  const user = await getCurrentUser();
  const sql = getSql();

  const [
    clockRows,
    bizRows,
    paramRows,
    pnlRows,
    reconRows,
    shareRows,
    fleetRows,
    bankRatioRows,
  ] = await Promise.all([
    sql`SELECT current_sim_day, sim_date::text AS sim_date, is_running, speed_multiplier::float8 AS speed_multiplier, tick_interval_minutes::float8 AS tick_interval_minutes, last_real_tick_at::text AS last_real_tick_at FROM sim_global_clock WHERE id = 1 LIMIT 1`,
    sql`
      SELECT
        id, slug, brand_name, sector, sub_sector, tagline, status,
        current_sim_day, opening_cash::float8 AS opening_cash,
        cash_balance::float8 AS cash_balance, credit_limit::float8 AS credit_limit,
        is_auto_running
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
      ORDER BY p.sim_day DESC, p.business_id ASC
      LIMIT 45
    `,
    sql`
      SELECT
        sim_day, slug, brand_name,
        net_profit::float8 AS net_profit,
        ending_cash::float8 AS ending_cash,
        accounting_drift::float8 AS accounting_drift,
        ledger_debit_total::float8 AS ledger_debit_total,
        ledger_credit_total::float8 AS ledger_credit_total,
        ledger_imbalance::float8 AS ledger_imbalance,
        audit_status
      FROM v_holding_accounting_reconciliation
      ORDER BY sim_day DESC, slug ASC
      LIMIT 45
    `,
    sql`
      SELECT
        sim_day, sector, slug, brand_name, orders_count,
        net_revenue::float8 AS net_revenue,
        sector_revenue_share_pct::float8 AS sector_revenue_share_pct
      FROM v_market_share_daily
      WHERE sim_day = (SELECT COALESCE(MAX(sim_day), 0) FROM daily_business_pnl)
      ORDER BY sector, net_revenue DESC
    `,
    sql`
      SELECT
        sim_day, active_drivers, max_deliveries_per_day,
        total_dispatched, on_time_rate_pct::float8 AS on_time_rate_pct
      FROM fleet_daily_capacity
      ORDER BY sim_day DESC
      LIMIT 1
    `,
    sql`
      SELECT
        sim_day,
        total_deposits::float8 AS total_deposits,
        total_loans::float8 AS total_loans,
        npl_balance::float8 AS npl_balance,
        nim_pct::float8 AS nim_pct,
        ldr_pct::float8 AS ldr_pct,
        npl_ratio_pct::float8 AS npl_ratio_pct,
        fee_income_share_pct::float8 AS fee_income_share_pct
      FROM bank_daily_ratios
      ORDER BY sim_day DESC
      LIMIT 1
    `,
  ]);

  const clock = (clockRows[0] as HoldingClock | undefined) ?? null;
  const businesses = bizRows as BusinessSummary[];
  const consolidatedCash = businesses.reduce(
    (sum, b) => sum + b.cash_balance,
    0
  );

  return (
    <AppShell user={user} clock={clock} consolidatedCash={consolidatedCash}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <OpsClient
        user={user}
        clock={clock}
        businesses={businesses}
        params={paramRows as BusinessOperatingParams[]}
        latestPnl={pnlRows as DailyPnlRow[]}
        reconciliation={reconRows as ReconciliationRow[]}
        marketShare={shareRows as MarketShareRow[]}
        latestFleet={
          (fleetRows[0] as {
            sim_day: number;
            active_drivers: number;
            max_deliveries_per_day: number;
            total_dispatched: number;
            on_time_rate_pct: number;
          } | undefined) ?? null
        }
        latestBankRatios={
          (bankRatioRows[0] as {
            sim_day: number;
            total_deposits: number;
            total_loans: number;
            npl_balance: number;
            nim_pct: number;
            ldr_pct: number;
            npl_ratio_pct: number;
            fee_income_share_pct: number;
          } | undefined) ?? null
        }
      />
      </div>
    </AppShell>
  );
}
