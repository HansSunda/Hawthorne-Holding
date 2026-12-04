import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import { BrandPortalClient } from "@/components/BrandPortalClient";
import type { BusinessSummary, DailyPnlRow, HoldingClock } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function BrandDetailPage(context: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await context.params;
  const user = await getCurrentUser();
  const sql = getSql();

  const [clockRows, allBizRows] = await Promise.all([
    sql`SELECT current_sim_day, sim_date::text AS sim_date, is_running FROM sim_global_clock WHERE id = 1 LIMIT 1`,
    sql`
      SELECT
        id, slug, brand_name, sector, sub_sector, tagline, status,
        current_sim_day, opening_cash::float8 AS opening_cash,
        cash_balance::float8 AS cash_balance, credit_limit::float8 AS credit_limit
      FROM businesses
      ORDER BY id ASC
    `,
  ]);

  const allBrands = allBizRows as BusinessSummary[];
  const brand = allBrands.find((b) => b.slug === slug);
  if (!brand) notFound();

  const consolidatedCash = allBrands.reduce((a, b) => a + b.cash_balance, 0);
  const clock = (clockRows[0] as HoldingClock | undefined) ?? null;

  const [pnlRows, paramRows] = await Promise.all([
    sql`
      SELECT
        p.business_id, ${brand.slug} AS slug, ${brand.brand_name} AS brand_name,
        ${brand.sector} AS sector, p.sim_day, p.sim_date::text AS sim_date,
        p.orders_count, p.gross_revenue::float8 AS gross_revenue,
        p.discounts::float8 AS discounts, p.net_revenue::float8 AS net_revenue,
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
      WHERE p.business_id = ${brand.id}
      ORDER BY p.sim_day DESC
      LIMIT 30
    `,
    sql`
      SELECT price_multiplier::float8 AS price_multiplier
      FROM business_operating_params
      WHERE business_id = ${brand.id}
      LIMIT 1
    `,
  ]);

  const priceMultiplier =
    (paramRows[0] as { price_multiplier: number } | undefined)
      ?.price_multiplier ?? 1;

  let products: Array<{
    id: number;
    sku: string;
    name: string;
    category: string;
    base_price: number;
    effective_price: number;
  }> = [];
  let ingredients: Array<{
    code: string;
    name: string;
    unit: string;
    shelf_life_days: number;
    reorder_point: number;
    qty_on_hand: number;
  }> = [];
  let hourlyQueue: Array<{
    sim_day: number;
    hour_of_day: number;
    arrivals: number;
    served: number;
    abandoned: number;
    avg_wait_min: number;
    seat_utilization_pct: number;
  }> = [];
  let clothingVariants: Array<{
    variant_id: number;
    product_id: number;
    product_sku: string;
    product_name: string;
    category: string;
    size_label: "S" | "M" | "L" | "XL";
    color_name: string;
    qty_on_hand: number;
    days_on_hand: number;
    effective_price: number;
    units_sold: number;
    return_count: number;
    return_rate_pct: number;
  }> = [];
  let shipments: Array<{
    id: number;
    sim_day: number;
    dispatch_hour: number;
    is_intercompany: boolean;
    sender_slug: string | null;
    distance_km: number;
    shipping_fee: number;
    sla_target_min: number;
    actual_min: number;
    is_late: boolean;
  }> = [];
  let slaImpacts: Array<{
    sim_day: number;
    sender_slug: string | null;
    sender_brand: string | null;
    delivery_shipments: number;
    late_shipments: number;
    on_time_pct: number;
    avg_sender_satisfaction: number | null;
  }> = [];
  let bankAccounts: Array<{
    account_code: string;
    account_scope: string;
    owner_name: string;
    balance: number;
    interest_rate_apy: number;
  }> = [];
  let bankLoans: Array<{
    loan_code: string;
    risk_tier: string;
    borrower_name: string;
    principal: number;
    outstanding_balance: number;
    interest_rate_apy: number;
    status: string;
  }> = [];
  let creditCohorts: Array<{
    loan_scope: string;
    risk_tier: string;
    loan_count: number;
    total_outstanding: number;
    avg_apy_pct: number;
    npl_count: number;
    npl_ratio_pct: number;
  }> = [];
  type BankLatestRatio = {
    nim_pct: number;
    ldr_pct: number;
    npl_ratio_pct: number;
    fee_income_share_pct: number;
  };
  type FleetLatestSnapshot = {
    active_drivers: number;
    max_deliveries_per_day: number;
    total_dispatched: number;
    on_time_rate_pct: number;
  };
  let bankLatestRatio: BankLatestRatio | null = null;
  let fleetLatest: FleetLatestSnapshot | null = null;

  if (brand.sector === "coffee" || brand.sector === "restaurant") {
    const [prodRows, ingRows, qRows] = await Promise.all([
      sql`
        SELECT
          id::int AS id, sku, name, category, base_price::float8 AS base_price,
          ROUND(base_price * ${priceMultiplier}, 2)::float8 AS effective_price
        FROM products
        WHERE business_id = ${brand.id} AND is_active = true
        ORDER BY id ASC
      `,
      sql`
        SELECT
          i.code, i.name, i.unit, i.shelf_life_days,
          i.reorder_point::float8 AS reorder_point,
          COALESCE(SUM(l.qty_remaining), 0)::float8 AS qty_on_hand
        FROM ingredients i
        LEFT JOIN inventory_lots l ON l.ingredient_id = i.id AND l.qty_remaining > 0
        WHERE i.business_id = ${brand.id}
        GROUP BY i.id, i.code, i.name, i.unit, i.shelf_life_days, i.reorder_point
        ORDER BY i.id ASC
      `,
      sql`
        SELECT
          sim_day, hour_of_day, arrivals, served, abandoned,
          avg_wait_min::float8 AS avg_wait_min,
          seat_utilization_pct::float8 AS seat_utilization_pct
        FROM hourly_queue_metrics
        WHERE business_id = ${brand.id}
          AND sim_day = (SELECT COALESCE(MAX(sim_day), 0) FROM hourly_queue_metrics WHERE business_id = ${brand.id})
        ORDER BY hour_of_day ASC
      `,
    ]);
    products = prodRows as typeof products;
    ingredients = ingRows as typeof ingredients;
    hourlyQueue = qRows as typeof hourlyQueue;
  } else if (brand.sector === "clothing") {
    const varRows = await sql`
      SELECT
        v.variant_sku,
        pv.id::int AS variant_id,
        p.id::int AS product_id,
        v.product_sku,
        v.product_name,
        p.category,
        v.size_label,
        v.color_name,
        v.qty_on_hand,
        v.days_on_hand,
        ROUND(p.base_price * ${priceMultiplier}, 2)::float8 AS effective_price,
        v.units_sold,
        v.return_count,
        v.return_rate_pct::float8 AS return_rate_pct
      FROM v_clothing_size_performance v
      JOIN product_variants pv ON pv.variant_sku = v.variant_sku
      JOIN products p ON p.id = pv.product_id
      WHERE v.slug = ${brand.slug}
      ORDER BY p.id, pv.id
    `;
    clothingVariants = varRows as typeof clothingVariants;
  } else if (brand.sector === "logistics") {
    const [shipRows, slaRows, fleetRows] = await Promise.all([
      sql`
        SELECT
          s.id::int AS id, s.sim_day, s.dispatch_hour, s.is_intercompany,
          src.slug AS sender_slug,
          s.distance_km::float8 AS distance_km,
          s.shipping_fee::float8 AS shipping_fee,
          s.sla_target_min, s.actual_min, s.is_late
        FROM shipments s
        LEFT JOIN businesses src ON src.id = s.source_business_id
        WHERE s.courier_business_id = ${brand.id}
        ORDER BY s.id DESC
        LIMIT 30
      `,
      sql`
        SELECT
          sim_day, sender_slug, sender_brand, delivery_shipments, late_shipments,
          on_time_pct::float8 AS on_time_pct,
          avg_sender_satisfaction::float8 AS avg_sender_satisfaction
        FROM v_courier_sla_customer_impact
        ORDER BY sim_day DESC, delivery_shipments DESC
        LIMIT 25
      `,
      sql`
        SELECT
          active_drivers, max_deliveries_per_day, total_dispatched,
          on_time_rate_pct::float8 AS on_time_rate_pct
        FROM fleet_daily_capacity
        WHERE business_id = ${brand.id}
        ORDER BY sim_day DESC
        LIMIT 1
      `,
    ]);
    shipments = shipRows as typeof shipments;
    slaImpacts = slaRows as typeof slaImpacts;
    fleetLatest = (fleetRows[0] as FleetLatestSnapshot | undefined) ?? null;
  } else if (brand.sector === "banking") {
    const [accRows, loanRows, cohortRows, ratioRows] = await Promise.all([
      sql`
        SELECT
          account_code, account_scope, owner_name,
          balance::float8 AS balance,
          interest_rate_apy::float8 AS interest_rate_apy
        FROM bank_accounts
        WHERE bank_business_id = ${brand.id}
        ORDER BY account_scope, balance DESC
      `,
      sql`
        SELECT
          loan_code, risk_tier, borrower_name,
          principal::float8 AS principal,
          outstanding_balance::float8 AS outstanding_balance,
          interest_rate_apy::float8 AS interest_rate_apy,
          status
        FROM bank_loans
        WHERE bank_business_id = ${brand.id}
        ORDER BY risk_tier, outstanding_balance DESC
      `,
      sql`
        SELECT
          loan_scope, risk_tier, loan_count,
          total_outstanding::float8 AS total_outstanding,
          avg_apy_pct::float8 AS avg_apy_pct,
          npl_count,
          npl_ratio_pct::float8 AS npl_ratio_pct
        FROM v_bank_credit_risk_cohorts
      `,
      sql`
        SELECT
          nim_pct::float8 AS nim_pct,
          ldr_pct::float8 AS ldr_pct,
          npl_ratio_pct::float8 AS npl_ratio_pct,
          fee_income_share_pct::float8 AS fee_income_share_pct
        FROM bank_daily_ratios
        WHERE bank_business_id = ${brand.id}
        ORDER BY sim_day DESC
        LIMIT 1
      `,
    ]);
    bankAccounts = accRows as typeof bankAccounts;
    bankLoans = loanRows as typeof bankLoans;
    creditCohorts = cohortRows as typeof creditCohorts;
    bankLatestRatio =
      (ratioRows[0] as BankLatestRatio | undefined) ?? null;
  }

  return (
    <AppShell user={user} clock={clock} consolidatedCash={consolidatedCash}>
      <BrandPortalClient
        user={user}
        brand={brand}
        allBrands={allBrands}
        pnlHistory={pnlRows as DailyPnlRow[]}
        products={products}
        ingredients={ingredients}
        hourlyQueue={hourlyQueue}
        clothingVariants={clothingVariants}
        shipments={shipments}
        slaImpacts={slaImpacts}
        bankAccounts={bankAccounts}
        bankLoans={bankLoans}
        creditCohorts={creditCohorts}
        bankLatestRatio={bankLatestRatio}
        fleetLatest={fleetLatest}
      />
    </AppShell>
  );
}
