import { notFound } from "next/navigation";
import { getSql } from "@/lib/db";
import type {
  AuthUser,
  BusinessOperatingParams,
  BusinessSummary,
  DailyPnlRow,
  HoldingClock,
  SqlTableMeta,
} from "@/lib/types";
import type { DecisionEvaluation } from "@/app/api/decisions/route";
import { loadEvaluatedDecisions } from "@/lib/decisionEval";

export interface BrandBaseContext {
  clock: HoldingClock | null;
  allBrands: BusinessSummary[];
  brand: BusinessSummary;
  params: BusinessOperatingParams;
  pnlHistory: DailyPnlRow[];
  consolidatedCash: number;
  maxAbsDrift: number;
  maxLedgerImbalance: number;
  isReconciled: boolean;
}

export async function loadBrandBaseContext(
  slug: string
): Promise<BrandBaseContext> {
  const sql = getSql();
  const [clockRows, allBizRows] = await Promise.all([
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
  ]);

  const allBrands = allBizRows as BusinessSummary[];
  const brand = allBrands.find((b) => b.slug === slug);
  if (!brand) notFound();

  const [paramRows, pnlRows, reconRows] = await Promise.all([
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
        mdr_rate::float8 AS mdr_rate,
        COALESCE(open_hour, 7) AS open_hour,
        COALESCE(close_hour, 20) AS close_hour,
        COALESCE(min_credit_score, 585) AS min_credit_score,
        COALESCE(origination_fee_rate, 0.015)::float8 AS origination_fee_rate,
        COALESCE(deposit_apy_spread, 0)::float8 AS deposit_apy_spread,
        COALESCE(sla_target_multiplier, 1)::float8 AS sla_target_multiplier,
        COALESCE(fuel_surcharge_per_km, 0.48)::float8 AS fuel_surcharge_per_km,
        COALESCE(max_stops_per_driver, 24) AS max_stops_per_driver
      FROM business_operating_params
      WHERE business_id = ${brand.id}
      LIMIT 1
    `,
    sql`
      SELECT
        p.business_id,
        ${brand.slug} AS slug,
        ${brand.brand_name} AS brand_name,
        ${brand.sector} AS sector,
        p.sim_day,
        p.sim_date::text AS sim_date,
        p.orders_count,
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
      WHERE p.business_id = ${brand.id}
      ORDER BY p.sim_day ASC
    `,
    sql`
      SELECT
        COALESCE(MAX(ABS(accounting_drift)), 0)::float8 AS max_drift,
        COALESCE(MAX(ledger_imbalance), 0)::float8 AS max_imbalance
      FROM v_holding_accounting_reconciliation
      WHERE slug = ${brand.slug}
    `,
  ]);

  const params = (paramRows[0] as BusinessOperatingParams | undefined) ?? {
    business_id: brand.id,
    price_multiplier: 1,
    promo_discount_pct: 0,
    staff_per_shift: 3,
    hourly_wage: 18,
    daily_marketing_budget: 40,
    daily_rent_overhead: 180,
    delivery_fee_charged: 4.5,
    mdr_rate: 0.018,
    open_hour: 7,
    close_hour: 20,
    min_credit_score: 585,
    origination_fee_rate: 0.015,
    deposit_apy_spread: 0,
    sla_target_multiplier: 1,
    fuel_surcharge_per_km: 0.48,
    max_stops_per_driver: 24,
  };

  const recon = (reconRows[0] as
    | { max_drift: number; max_imbalance: number }
    | undefined) ?? { max_drift: 0, max_imbalance: 0 };

  return {
    clock: (clockRows[0] as HoldingClock | undefined) ?? null,
    allBrands,
    brand,
    params,
    pnlHistory: pnlRows as DailyPnlRow[],
    consolidatedCash: allBrands.reduce((s, b) => s + b.cash_balance, 0),
    maxAbsDrift: recon.max_drift,
    maxLedgerImbalance: recon.max_imbalance,
    isReconciled: recon.max_drift <= 0.0001 && recon.max_imbalance <= 0.0001,
  };
}

export interface LiveEventRow {
  id: number;
  sim_day: number;
  hour: number;
  label: string;
  actor: string;
  segment: string;
  detail: string;
  amount: number;
  discount: number;
  rating: number | null;
  is_alert: boolean;
}

export interface StockHealthItem {
  code: string;
  name: string;
  unit: string;
  qty_on_hand: number;
  par_level: number;
  reorder_point: number;
  is_low: boolean;
}

export async function loadBrandStorefrontExtras(ctx: BrandBaseContext) {
  const sql = getSql();
  const { brand, params, pnlHistory } = ctx;
  const latestDay =
    pnlHistory.length > 0 ? pnlHistory[pnlHistory.length - 1].sim_day : 0;

  let products: Array<{
    id: number;
    sku: string;
    name: string;
    category: string;
    base_price: number;
    effective_price: number;
  }> = [];
  let clothingVariants: Array<{
    variant_id: number;
    product_id: number;
    product_sku: string;
    product_name: string;
    size_label: "S" | "M" | "L" | "XL";
    color_name: string;
    qty_on_hand: number;
    days_on_hand: number;
    effective_price: number;
    units_sold: number;
    return_count: number;
    return_rate_pct: number;
  }> = [];
  let stockItems: StockHealthItem[] = [];
  let liveEvents: LiveEventRow[] = [];
  let activePatronsCount = 0;

  if (brand.sector === "coffee" || brand.sector === "restaurant") {
    const [prodRows, ingRows, orderRows, countRows] = await Promise.all([
      sql`
        SELECT
          id::int AS id, sku, name, category, base_price::float8 AS base_price,
          ROUND(base_price * ${params.price_multiplier}, 2)::float8 AS effective_price
        FROM products
        WHERE business_id = ${brand.id} AND is_active = true
        ORDER BY id ASC
      `,
      sql`
        SELECT
          i.code, i.name, i.unit,
          i.par_level::float8 AS par_level,
          i.reorder_point::float8 AS reorder_point,
          COALESCE(SUM(l.qty_remaining), 0)::float8 AS qty_on_hand
        FROM ingredients i
        LEFT JOIN inventory_lots l ON l.ingredient_id = i.id AND l.qty_remaining > 0
        WHERE i.business_id = ${brand.id}
        GROUP BY i.id, i.code, i.name, i.unit, i.par_level, i.reorder_point
        ORDER BY i.id ASC
      `,
      sql`
        SELECT
          o.id::int AS id,
          o.sim_day,
          o.order_hour AS hour,
          COALESCE(c.full_name, 'Web Guest') AS actor,
          COALESCE(c.customer_segment, 'manual_web') AS segment,
          o.channel,
          o.total_paid::float8 AS amount,
          o.discount::float8 AS discount,
          o.satisfaction_score::float8 AS rating,
          COALESCE(
            STRING_AGG(oi.quantity || '× ' || p.name, ', '),
            'Storefront Order'
          ) AS detail
        FROM orders o
        LEFT JOIN market_customers c ON c.id = o.customer_id
        LEFT JOIN order_items oi ON oi.order_id = o.id
        LEFT JOIN products p ON p.id = oi.product_id
        WHERE o.business_id = ${brand.id}
        GROUP BY o.id, o.sim_day, o.order_hour, c.full_name, c.customer_segment, o.channel, o.total_paid, o.discount, o.satisfaction_score
        ORDER BY o.sim_day DESC, o.id DESC
        LIMIT 35
      `,
      sql`
        SELECT COUNT(DISTINCT customer_id)::int AS cnt
        FROM orders
        WHERE business_id = ${brand.id} AND customer_id IS NOT NULL
      `,
    ]);

    products = prodRows as typeof products;
    stockItems = (
      ingRows as Array<{
        code: string;
        name: string;
        unit: string;
        par_level: number;
        reorder_point: number;
        qty_on_hand: number;
      }>
    ).map((r) => ({
      ...r,
      is_low: r.qty_on_hand <= r.reorder_point,
    }));
    liveEvents = (
      orderRows as Array<{
        id: number;
        sim_day: number;
        hour: number;
        actor: string;
        segment: string;
        channel: string;
        amount: number;
        discount: number;
        rating: number | null;
        detail: string;
      }>
    ).map((r) => ({
      id: r.id,
      sim_day: r.sim_day,
      hour: r.hour,
      label: `ORD-D${String(r.sim_day).padStart(3, "0")}-${String(r.id).padStart(4, "0")}`,
      actor: r.actor,
      segment: r.segment,
      detail: r.detail,
      amount: r.amount,
      discount: r.discount,
      rating: r.rating,
      is_alert: false,
    }));
    activePatronsCount =
      (countRows[0] as { cnt: number } | undefined)?.cnt ?? 0;
  } else if (brand.sector === "clothing") {
    const [varRows, orderRows, countRows] = await Promise.all([
      sql`
        SELECT
          pv.id::int AS variant_id,
          p.id::int AS product_id,
          v.product_sku,
          v.product_name,
          v.size_label,
          v.color_name,
          v.qty_on_hand,
          v.days_on_hand,
          ROUND(p.base_price * ${params.price_multiplier}, 2)::float8 AS effective_price,
          v.units_sold,
          v.return_count,
          v.return_rate_pct::float8 AS return_rate_pct
        FROM v_clothing_size_performance v
        JOIN product_variants pv ON pv.variant_sku = v.variant_sku
        JOIN products p ON p.id = pv.product_id
        WHERE v.slug = ${brand.slug}
        ORDER BY p.id, pv.id
      `,
      sql`
        SELECT
          o.id::int AS id,
          o.sim_day,
          o.order_hour AS hour,
          COALESCE(c.full_name, 'Boutique Guest') AS actor,
          COALESCE(c.customer_segment, 'style_minimalist') AS segment,
          o.total_paid::float8 AS amount,
          o.discount::float8 AS discount,
          o.satisfaction_score::float8 AS rating,
          COALESCE(
            STRING_AGG(p.name || ' (' || COALESCE(pv.size_label, 'Std') || ')', ', '),
            'Apparel Order'
          ) AS detail
        FROM orders o
        LEFT JOIN market_customers c ON c.id = o.customer_id
        LEFT JOIN order_items oi ON oi.order_id = o.id
        LEFT JOIN products p ON p.id = oi.product_id
        LEFT JOIN product_variants pv ON pv.id = oi.variant_id
        WHERE o.business_id = ${brand.id}
        GROUP BY o.id, o.sim_day, o.order_hour, c.full_name, c.customer_segment, o.total_paid, o.discount, o.satisfaction_score
        ORDER BY o.sim_day DESC, o.id DESC
        LIMIT 35
      `,
      sql`
        SELECT COUNT(DISTINCT customer_id)::int AS cnt
        FROM orders
        WHERE business_id = ${brand.id} AND customer_id IS NOT NULL
      `,
    ]);

    clothingVariants = varRows as typeof clothingVariants;
    const bySize = new Map<string, number>();
    for (const v of clothingVariants) {
      bySize.set(v.size_label, (bySize.get(v.size_label) ?? 0) + v.qty_on_hand);
    }
    stockItems = (["S", "M", "L", "XL"] as const).map((sz) => {
      const qty = bySize.get(sz) ?? 0;
      return {
        code: `SIZE-${sz}`,
        name: `Size ${sz} Pool`,
        unit: "pcs",
        qty_on_hand: qty,
        par_level: 100,
        reorder_point: 35,
        is_low: qty <= 35,
      };
    });
    liveEvents = (
      orderRows as Array<{
        id: number;
        sim_day: number;
        hour: number;
        actor: string;
        segment: string;
        amount: number;
        discount: number;
        rating: number | null;
        detail: string;
      }>
    ).map((r) => ({
      id: r.id,
      sim_day: r.sim_day,
      hour: r.hour,
      label: `APP-D${String(r.sim_day).padStart(3, "0")}-${String(r.id).padStart(4, "0")}`,
      actor: r.actor,
      segment: r.segment,
      detail: r.detail,
      amount: r.amount,
      discount: r.discount,
      rating: r.rating,
      is_alert: false,
    }));
    activePatronsCount =
      (countRows[0] as { cnt: number } | undefined)?.cnt ?? 0;
  } else if (brand.sector === "logistics") {
    const [shipRows, fleetRows] = await Promise.all([
      sql`
        SELECT
          s.id::int AS id, s.sim_day, s.dispatch_hour AS hour,
          s.is_intercompany,
          COALESCE(src.brand_name, 'External 3PL Account') AS sender_name,
          COALESCE(src.slug, 'ext-3pl') AS sender_slug,
          s.distance_km::float8 AS distance_km,
          s.shipping_fee::float8 AS shipping_fee,
          s.sla_target_min, s.actual_min, s.is_late
        FROM shipments s
        LEFT JOIN businesses src ON src.id = s.source_business_id
        WHERE s.courier_business_id = ${brand.id}
        ORDER BY s.sim_day DESC, s.id DESC
        LIMIT 35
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

    const fleet = (fleetRows[0] as
      | {
          active_drivers: number;
          max_deliveries_per_day: number;
          total_dispatched: number;
          on_time_rate_pct: number;
        }
      | undefined) ?? {
      active_drivers: 15,
      max_deliveries_per_day: 330,
      total_dispatched: 0,
      on_time_rate_pct: 96,
    };

    stockItems = [
      {
        code: "SLA",
        name: "On-Time SLA",
        unit: "%",
        qty_on_hand: fleet.on_time_rate_pct,
        par_level: 100,
        reorder_point: 90,
        is_low: fleet.on_time_rate_pct < 90,
      },
      {
        code: "FLEET",
        name: "Active Drivers",
        unit: "vans",
        qty_on_hand: fleet.active_drivers,
        par_level: 20,
        reorder_point: 10,
        is_low: fleet.active_drivers <= 10,
      },
      {
        code: "LOAD",
        name: "Daily Utilization",
        unit: "parcels",
        qty_on_hand: fleet.total_dispatched,
        par_level: fleet.max_deliveries_per_day,
        reorder_point: Math.round(fleet.max_deliveries_per_day * 0.9),
        is_low: false,
      },
    ];

    liveEvents = (
      shipRows as Array<{
        id: number;
        sim_day: number;
        hour: number;
        is_intercompany: boolean;
        sender_name: string;
        sender_slug: string;
        distance_km: number;
        shipping_fee: number;
        sla_target_min: number;
        actual_min: number;
        is_late: boolean;
      }>
    ).map((r) => ({
      id: r.id,
      sim_day: r.sim_day,
      hour: r.hour,
      label: `SHP-D${String(r.sim_day).padStart(3, "0")}-${String(r.id).padStart(4, "0")}`,
      actor: r.sender_slug,
      segment: r.is_intercompany ? "loyal" : "frequent",
      detail: `${r.is_intercompany ? "Internal" : "3PL"} ${r.distance_km}km (${r.actual_min}m / ${r.sla_target_min}m)`,
      amount: r.shipping_fee,
      discount: 0,
      rating: r.is_late ? 2.5 : 5.0,
      is_alert: r.is_late,
    }));
    activePatronsCount = fleet.active_drivers;
  } else {
    const [txRows, ratioRows] = await Promise.all([
      sql`
        SELECT
          t.id::int AS id, t.sim_day, t.tx_type, t.is_intercompany,
          COALESCE(cp.slug, l.risk_tier, 'Treasury') AS actor,
          t.amount::float8 AS amount,
          COALESCE(t.memo, t.tx_type) AS detail
        FROM bank_daily_transactions t
        LEFT JOIN businesses cp ON cp.id = t.counterparty_business_id
        LEFT JOIN bank_loans l ON l.id = t.loan_id
        WHERE t.bank_business_id = ${brand.id}
        ORDER BY t.sim_day DESC, t.id DESC
        LIMIT 35
      `,
      sql`
        SELECT
          total_deposits::float8 AS total_deposits,
          total_loans::float8 AS total_loans,
          nim_pct::float8 AS nim_pct,
          ldr_pct::float8 AS ldr_pct,
          npl_ratio_pct::float8 AS npl_ratio_pct
        FROM bank_daily_ratios
        WHERE bank_business_id = ${brand.id}
        ORDER BY sim_day DESC
        LIMIT 1
      `,
    ]);

    const ratio = (ratioRows[0] as
      | {
          total_deposits: number;
          total_loans: number;
          nim_pct: number;
          ldr_pct: number;
          npl_ratio_pct: number;
        }
      | undefined) ?? {
      total_deposits: 0,
      total_loans: 0,
      nim_pct: 0,
      ldr_pct: 0,
      npl_ratio_pct: 0,
    };

    stockItems = [
      {
        code: "LDR",
        name: "Loan-to-Deposit",
        unit: "%",
        qty_on_hand: ratio.ldr_pct,
        par_level: 100,
        reorder_point: 85,
        is_low: ratio.ldr_pct > 85,
      },
      {
        code: "NIM",
        name: "Net Interest Margin",
        unit: "%",
        qty_on_hand: ratio.nim_pct,
        par_level: 10,
        reorder_point: 2,
        is_low: ratio.nim_pct < 2,
      },
      {
        code: "NPL",
        name: "Non-Performing Loans",
        unit: "%",
        qty_on_hand: ratio.npl_ratio_pct,
        par_level: 15,
        reorder_point: 5,
        is_low: ratio.npl_ratio_pct > 5,
      },
    ];

    liveEvents = (
      txRows as Array<{
        id: number;
        sim_day: number;
        tx_type: string;
        is_intercompany: boolean;
        actor: string;
        amount: number;
        detail: string;
      }>
    ).map((r, idx) => ({
      id: r.id,
      sim_day: r.sim_day,
      hour: 9 + (idx % 9),
      label: `BNK-D${String(r.sim_day).padStart(3, "0")}-${String(r.id).padStart(4, "0")}`,
      actor: r.actor,
      segment: r.tx_type === "loan_loss_provision" ? "at_risk" : r.is_intercompany ? "loyal" : "premium",
      detail: r.detail,
      amount: r.amount,
      discount: 0,
      rating: null,
      is_alert: r.tx_type === "loan_loss_provision" || r.tx_type === "deposit_interest_expense",
    }));
    activePatronsCount = 12;
  }

  return {
    latestDay,
    products,
    clothingVariants,
    stockItems,
    liveEvents,
    activePatronsCount,
  };
}

export interface OpsTransactionRow {
  id: number;
  code: string;
  sim_day: number;
  hour: number;
  party: string;
  sub_party: string;
  source: string;
  detail: string;
  discount: number;
  amount: number;
  cost: number;
  profit: number;
  metric_label: string;
  is_alert: boolean;
}

export interface OpsTwoTableSet {
  primaryTitle: string;
  primarySubtitle: string;
  primaryHeaders: string[];
  primaryRows: string[][];
  secondaryTitle: string;
  secondaryHeaders: string[];
  secondaryRows: string[][];
}

export interface OpsDecisionEventRow {
  id: number;
  sim_day: number;
  decision_type: string;
  title: string;
  description: string;
  actor_email: string | null;
}

export interface OpsMacroSignalRow {
  sim_day: number;
  sim_date: string;
  day_name: string;
  weather_condition: string;
  is_payday_window: boolean;
  orders_count: number;
  net_revenue: number;
}

export interface OpsCustomerRow {
  code: string;
  name: string;
  segment: string;
  state: string;
  score_a: string;
  score_b: string;
  risk_pct: string;
  volume: number;
  total_value: number;
  is_alert: boolean;
}

export interface BrandOpsExtras {
  latestSignal: {
    sim_day: number;
    sim_date: string;
    weather_condition: string;
    is_payday_window: boolean;
  } | null;
  transactions: OpsTransactionRow[];
  inventoryTables: OpsTwoTableSet;
  supplyTables: OpsTwoTableSet;
  decisionsLog: OpsDecisionEventRow[];
  macroSignals: OpsMacroSignalRow[];
  ledgerEntries: Array<{
    id: number;
    sim_day: number;
    account_code: string;
    account_name: string;
    debit: number;
    credit: number;
    is_intercompany: boolean;
    elimination_category: string | null;
    memo: string | null;
  }>;
  customers: OpsCustomerRow[];
  activeCustomersCount: number;
  atRiskCustomersCount: number;
  sixthKpi: {
    label: string;
    value: string;
    sub: string;
  };
  teamUsers: AuthUser[];
}

function fmtUsdStr(v: number, decimals = 2): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(v);
}

export async function loadBrandOpsExtras(
  ctx: BrandBaseContext
): Promise<BrandOpsExtras> {
  const sql = getSql();
  const { brand, params, pnlHistory } = ctx;
  const isRetailFnb =
    brand.sector === "coffee" ||
    brand.sector === "restaurant" ||
    brand.sector === "clothing";

  const [
    signalRows,
    decisionRows,
    macroRows,
    ledgerRows,
    teamRows,
    txRows,
    invPrimaryRows,
    invSecondaryRows,
    supPrimaryRows,
    supSecondaryRows,
    custRows,
    custCountRows,
    extraStatRows,
  ] = await Promise.all([
    sql`
      SELECT sim_day, sim_date::text AS sim_date, weather_condition, is_payday_window
      FROM dim_date
      ORDER BY sim_day DESC
      LIMIT 1
    `,
    sql`
      SELECT id::int AS id, sim_day, decision_type, title, description, actor_email
      FROM management_decisions
      WHERE business_id = ${brand.id}
      ORDER BY sim_day DESC, id DESC
      LIMIT 20
    `,
    sql`
      SELECT
        d.sim_day, d.sim_date::text AS sim_date, d.day_name,
        d.weather_condition, d.is_payday_window,
        p.orders_count, p.net_revenue::float8 AS net_revenue
      FROM dim_date d
      JOIN daily_business_pnl p ON p.sim_day = d.sim_day AND p.business_id = ${brand.id}
      WHERE d.weather_condition = 'rainy' OR d.is_payday_window = true OR d.is_weekend = true
      ORDER BY d.sim_day DESC
      LIMIT 25
    `,
    sql`
      SELECT
        id::int AS id, sim_day, account_code, account_name,
        debit::float8 AS debit, credit::float8 AS credit,
        is_intercompany, elimination_category, memo
      FROM ledger_entries
      WHERE business_id = ${brand.id}
      ORDER BY sim_day DESC, id DESC
      LIMIT 80
    `,
    sql`
      SELECT id::text AS id, email, display_name, role, created_at::text AS created_at
      FROM users
      ORDER BY created_at ASC
    `,
    // 1. Transactions
    isRetailFnb
      ? sql`
          SELECT
            o.id::int AS id, o.sim_day, o.order_hour AS hour,
            COALESCE(c.full_name, 'Web Guest') AS customer_name,
            COALESCE(c.customer_segment, 'manual_web') AS segment,
            o.channel, o.payment_method,
            (o.created_by_user_id IS NOT NULL) AS is_web,
            o.discount::float8 AS discount,
            o.total_paid::float8 AS net_rev,
            o.cogs_total::float8 AS cogs,
            o.satisfaction_score::float8 AS rating,
            COALESCE(
              STRING_AGG(
                oi.quantity || '× ' || p.name ||
                CASE WHEN pv.size_label IS NOT NULL THEN ' (' || pv.size_label || ')' ELSE '' END,
                ', '
              ),
              'Counter Order'
            ) AS items_summary
          FROM orders o
          LEFT JOIN market_customers c ON c.id = o.customer_id
          LEFT JOIN order_items oi ON oi.order_id = o.id
          LEFT JOIN products p ON p.id = oi.product_id
          LEFT JOIN product_variants pv ON pv.id = oi.variant_id
          WHERE o.business_id = ${brand.id}
          GROUP BY o.id, o.sim_day, o.order_hour, c.full_name, c.customer_segment,
            o.channel, o.payment_method, o.created_by_user_id, o.discount, o.total_paid, o.cogs_total, o.satisfaction_score
          ORDER BY o.sim_day DESC, o.id DESC
          LIMIT 60
        `
      : brand.sector === "logistics"
      ? sql`
          SELECT
            s.id::int AS id, s.sim_day, s.dispatch_hour AS hour,
            COALESCE(src.brand_name, 'External 3PL Account') AS sender_name,
            COALESCE(src.slug, 'external_3pl') AS sender_slug,
            s.is_intercompany,
            s.distance_km::float8 AS distance_km,
            s.shipping_fee::float8 AS shipping_fee,
            (s.driver_cost + s.fuel_cost)::float8 AS route_cost,
            s.sla_target_min, s.actual_min, s.is_late,
            o.satisfaction_score::float8 AS order_csat
          FROM shipments s
          LEFT JOIN businesses src ON src.id = s.source_business_id
          LEFT JOIN orders o ON o.id = s.source_order_id
          WHERE s.courier_business_id = ${brand.id}
          ORDER BY s.sim_day DESC, s.id DESC
          LIMIT 60
        `
      : brand.sector === "real_estate"
      ? sql`
          SELECT
            rt.id::int AS id, rt.sim_day,
            p.property_code || ' · ' || p.property_name AS party,
            COALESCE(t.tenant_name, 'Tenant') AS sub_party,
            rt.is_intercompany,
            (rt.rent_billed + rt.service_charge_billed + rt.parking_income + rt.management_fee)::float8 AS billed,
            rt.amount_collected::float8 AS collected,
            rt.payment_status
          FROM property_rental_transactions rt
          JOIN properties p ON p.id = rt.property_id
          LEFT JOIN property_tenants t ON t.id = rt.tenant_id
          WHERE rt.business_id = ${brand.id}
          ORDER BY rt.sim_day DESC, rt.id DESC
          LIMIT 60
        `
      : sql`
          SELECT
            t.id::int AS id, t.sim_day, t.tx_type, t.is_intercompany,
            COALESCE(cp.brand_name, l.borrower_name, 'External Market Pool') AS party,
            COALESCE(l.loan_code || ' · ' || l.risk_tier, cp.slug, 'Treasury') AS sub_party,
            t.amount::float8 AS amount,
            COALESCE(t.memo, t.tx_type) AS memo
          FROM bank_daily_transactions t
          LEFT JOIN businesses cp ON cp.id = t.counterparty_business_id
          LEFT JOIN bank_loans l ON l.id = t.loan_id
          WHERE t.bank_business_id = ${brand.id}
          ORDER BY t.sim_day DESC, t.id DESC
          LIMIT 60
        `,
    // 2A. Inventory Primary
    brand.sector === "coffee" || brand.sector === "restaurant"
      ? sql`
          SELECT
            i.code, i.name, i.unit,
            i.unit_cost::float8 AS unit_cost,
            i.reorder_point::float8 AS reorder_point,
            i.par_level::float8 AS par_level,
            i.shelf_life_days,
            COALESCE(SUM(l.qty_remaining), 0)::float8 AS qty_on_hand,
            COALESCE(SUM(l.spoiled_qty), 0)::float8 AS spoiled_qty
          FROM ingredients i
          LEFT JOIN inventory_lots l ON l.ingredient_id = i.id
          WHERE i.business_id = ${brand.id}
          GROUP BY i.id, i.code, i.name, i.unit, i.unit_cost, i.reorder_point, i.par_level, i.shelf_life_days
          ORDER BY i.id ASC
        `
      : brand.sector === "clothing"
      ? sql`
          SELECT
            variant_sku, product_name, size_label, color_name,
            qty_on_hand, days_on_hand, units_sold,
            return_rate_pct::float8 AS return_rate_pct
          FROM v_clothing_size_performance
          WHERE slug = ${brand.slug}
          ORDER BY product_sku, size_label
        `
      : brand.sector === "logistics"
      ? sql`
          SELECT
            sim_day, active_drivers, max_deliveries_per_day,
            total_dispatched, on_time_rate_pct::float8 AS on_time_rate_pct
          FROM fleet_daily_capacity
          WHERE business_id = ${brand.id} AND sim_day > 0
          ORDER BY sim_day DESC
          LIMIT 30
        `
      : brand.sector === "real_estate"
      ? sql`
          SELECT
            property_code, property_name, division,
            occupied_units, total_units,
            occupancy_rate_pct::float8 AS occupancy_rate_pct,
            current_book_value::float8 AS current_book_value,
            estimated_market_value::float8 AS estimated_market_value,
            monthly_noi::float8 AS monthly_noi,
            status
          FROM v_property_portfolio_summary
          WHERE business_id = ${brand.id}
          ORDER BY property_id ASC
        `
      : sql`
          SELECT
            loan_code, borrower_name, risk_tier, originated_day,
            principal::float8 AS principal,
            outstanding_balance::float8 AS outstanding_balance,
            apy_pct::float8 AS apy_pct,
            days_past_due, status,
            allowance_balance::float8 AS allowance_balance,
            recovered_amount::float8 AS recovered_amount
          FROM v_bank_credit_lifecycle
          ORDER BY originated_day DESC, loan_code
        `,
    // 2B. Inventory Secondary
    isRetailFnb
      ? sql`
          SELECT
            p.sku, p.name, p.category,
            ROUND(p.base_price * ${params.price_multiplier}, 2)::float8 AS effective_price,
            p.unit_cost::float8 AS unit_cost,
            COALESCE(SUM(oi.quantity), 0)::int AS units_sold
          FROM products p
          LEFT JOIN order_items oi ON oi.product_id = p.id
          WHERE p.business_id = ${brand.id} AND p.is_active = true
          GROUP BY p.id, p.sku, p.name, p.category, p.base_price, p.unit_cost
          ORDER BY units_sold DESC, p.id ASC
        `
      : brand.sector === "logistics"
      ? sql`
          SELECT
            COALESCE(sender_brand, 'External 3PL') AS sender_name,
            SUM(delivery_shipments)::int AS total_parcels,
            SUM(late_shipments)::int AS late_parcels,
            ROUND(AVG(avg_delivery_min), 1)::float8 AS avg_min,
            ROUND(AVG(on_time_pct), 2)::float8 AS on_time_pct,
            ROUND(AVG(avg_sender_satisfaction), 2)::float8 AS avg_csat
          FROM v_courier_sla_customer_impact
          GROUP BY COALESCE(sender_brand, 'External 3PL')
          ORDER BY total_parcels DESC
        `
      : brand.sector === "real_estate"
      ? sql`
          SELECT
            project_code, project_name, division, contractor_name,
            construction_progress_pct::float8 AS construction_progress_pct,
            budget_utilization_pct::float8 AS budget_utilization_pct,
            cip_inventory_balance::float8 AS cip_inventory_balance,
            status
          FROM v_property_development_scorecard
          ORDER BY project_id ASC
        `
      : sql`
          SELECT
            account_code, owner_name, account_scope,
            balance::float8 AS balance,
            ROUND(interest_rate_apy * 100.0, 2)::float8 AS apy_pct,
            status
          FROM bank_accounts
          WHERE bank_business_id = ${brand.id}
          ORDER BY account_scope, balance DESC
        `,
    // 3A. Supply & Exceptions Primary
    brand.sector === "coffee" || brand.sector === "restaurant"
      ? sql`
          SELECT
            l.lot_code, i.name AS ingredient_name, i.unit,
            l.received_day, l.expires_day,
            l.qty_received::float8 AS qty_received,
            l.qty_remaining::float8 AS qty_remaining,
            l.unit_cost::float8 AS unit_cost,
            l.spoiled_qty::float8 AS spoiled_qty
          FROM inventory_lots l
          JOIN ingredients i ON i.id = l.ingredient_id
          WHERE l.business_id = ${brand.id}
          ORDER BY l.received_day DESC, l.id DESC
          LIMIT 50
        `
      : brand.sector === "clothing"
      ? sql`
          SELECT
            r.sim_day, r.order_id::int AS order_id,
            COALESCE(pv.variant_sku, 'SKU') AS variant_sku,
            r.reason,
            r.refund_amount::float8 AS refund_amount,
            r.restockable,
            r.write_off_cost::float8 AS write_off_cost
          FROM order_returns r
          LEFT JOIN product_variants pv ON pv.id = r.variant_id
          WHERE r.business_id = ${brand.id}
          ORDER BY r.sim_day DESC, r.id DESC
          LIMIT 50
        `
      : brand.sector === "logistics"
      ? sql`
          SELECT
            s.sim_day, s.id::int AS shipment_id,
            COALESCE(src.brand_name, 'External 3PL') AS sender_name,
            s.distance_km::float8 AS distance_km,
            s.sla_target_min, s.actual_min,
            o.satisfaction_score::float8 AS order_csat
          FROM shipments s
          LEFT JOIN businesses src ON src.id = s.source_business_id
          LEFT JOIN orders o ON o.id = s.source_order_id
          WHERE s.courier_business_id = ${brand.id} AND s.is_late = true
          ORDER BY s.sim_day DESC, s.id DESC
          LIMIT 50
        `
      : brand.sector === "real_estate"
      ? sql`
          SELECT
            ml.sim_day, p.property_code, ml.maintenance_type,
            ml.category, ml.vendor_name, ml.cost::float8 AS cost, ml.status
          FROM property_maintenance_logs ml
          JOIN properties p ON p.id = ml.property_id
          WHERE ml.business_id = ${brand.id}
          ORDER BY ml.sim_day DESC, ml.id DESC
          LIMIT 50
        `
      : sql`
          SELECT
            application_code, sim_day, applicant_name, risk_tier,
            credit_score, dscr::float8 AS dscr,
            collateral_ltv_pct::float8 AS ltv_pct,
            requested_amount::float8 AS requested_amount,
            decision, rejection_reason
          FROM fact_bank_underwriting
          ORDER BY sim_day DESC, id DESC
          LIMIT 50
        `,
    // 3B. Supply & Waste Secondary
    brand.sector === "coffee" || brand.sector === "restaurant"
      ? sql`
          SELECT
            code, name, unit, shelf_life_days,
            spoiled_qty::float8 AS spoiled_qty,
            spoiled_cost::float8 AS spoiled_cost,
            spoilage_rate_pct::float8 AS spoilage_rate_pct
          FROM v_fnb_inventory_waste
          WHERE slug = ${brand.slug}
          ORDER BY spoiled_cost DESC
        `
      : brand.sector === "clothing"
      ? sql`
          SELECT
            reason,
            COUNT(*)::int AS return_count,
            ROUND(COALESCE(SUM(refund_amount), 0), 2)::float8 AS refund_total,
            ROUND(COALESCE(SUM(write_off_cost), 0), 2)::float8 AS write_off_total
          FROM order_returns
          WHERE business_id = ${brand.id}
          GROUP BY reason
          ORDER BY return_count DESC
        `
      : brand.sector === "logistics"
      ? sql`
          SELECT
            sim_day,
            COUNT(*)::int AS parcels,
            ROUND(SUM(shipping_fee), 2)::float8 AS shipping_rev,
            ROUND(SUM(fuel_cost), 2)::float8 AS fuel_cost,
            ROUND(SUM(driver_cost), 2)::float8 AS driver_cost
          FROM shipments
          WHERE courier_business_id = ${brand.id}
          GROUP BY sim_day
          ORDER BY sim_day DESC
          LIMIT 25
        `
      : brand.sector === "real_estate"
      ? sql`
          SELECT
            sim_day, sale_code, buyer_name, unit_label,
            sale_price::float8 AS sale_price,
            cost_of_sales::float8 AS cost_of_sales,
            development_profit::float8 AS development_profit
          FROM property_sales
          WHERE business_id = ${brand.id}
          ORDER BY sim_day DESC
        `
      : sql`
          SELECT
            sim_day, COALESCE(loan_code, 'POOL') AS loan_code,
            tx_type, amount::float8 AS amount, memo
          FROM fact_bank_transactions
          WHERE tx_type IN ('loan_loss_provision', 'loan_recovery')
          ORDER BY sim_day DESC, id DESC
          LIMIT 30
        `,
    // 6. Customers / Accounts Directory
    isRetailFnb
      ? sql`
          WITH spend AS (
            SELECT customer_id, ROUND(COALESCE(SUM(total_paid), 0), 2)::float8 AS total_spent
            FROM orders
            WHERE business_id = ${brand.id} AND customer_id IS NOT NULL
            GROUP BY customer_id
          )
          SELECT
            c.customer_code AS code,
            c.full_name AS name,
            c.customer_segment AS segment,
            CASE WHEN a.churn_risk >= 0.45 THEN 'AT RISK' ELSE 'ACTIVE' END AS state,
            a.affinity_score::float8 AS score_a,
            a.satisfaction_ema::float8 AS score_b,
            ROUND(a.churn_risk * 100.0, 1)::float8 AS risk_pct,
            a.total_orders AS volume,
            COALESCE(s.total_spent, 0)::float8 AS total_value
          FROM customer_brand_affinity a
          JOIN market_customers c ON c.id = a.customer_id
          LEFT JOIN spend s ON s.customer_id = a.customer_id
          WHERE a.business_id = ${brand.id}
          ORDER BY a.total_orders DESC, COALESCE(s.total_spent, 0) DESC
          LIMIT 60
        `
      : brand.sector === "logistics"
      ? sql`
          SELECT
            COALESCE(src.slug, 'external_3pl') AS code,
            COALESCE(src.brand_name, 'External 3PL Partners') AS name,
            CASE WHEN s.is_intercompany THEN 'INTERCOMPANY' ELSE 'EXTERNAL_3PL' END AS segment,
            CASE WHEN AVG(CASE WHEN s.is_late THEN 0.0 ELSE 1.0 END) >= 0.85 THEN 'HEALTHY' ELSE 'SLA WATCH' END AS state,
            ROUND(AVG(s.actual_min), 1)::float8 AS score_a,
            ROUND(100.0 * AVG(CASE WHEN s.is_late THEN 0.0 ELSE 1.0 END), 1)::float8 AS score_b,
            ROUND(100.0 * AVG(CASE WHEN s.is_late THEN 1.0 ELSE 0.0 END), 1)::float8 AS risk_pct,
            COUNT(*)::int AS volume,
            ROUND(SUM(s.shipping_fee), 2)::float8 AS total_value
          FROM shipments s
          LEFT JOIN businesses src ON src.id = s.source_business_id
          WHERE s.courier_business_id = ${brand.id}
          GROUP BY COALESCE(src.slug, 'external_3pl'), COALESCE(src.brand_name, 'External 3PL Partners'), s.is_intercompany
          ORDER BY total_value DESC
        `
      : brand.sector === "real_estate"
      ? sql`
          SELECT
            tenant_code AS code,
            tenant_name AS name,
            tenant_type AS segment,
            CASE WHEN current_arrears > 1500 THEN 'ARREARS WATCH' ELSE 'CURRENT' END AS state,
            collection_rate_pct::float8 AS score_a,
            revenue_share_pct::float8 AS score_b,
            current_arrears::float8 AS risk_pct,
            active_units_leased AS volume,
            total_collected::float8 AS total_value
          FROM v_property_tenant_scorecard
          ORDER BY total_collected DESC
        `
      : sql`
          SELECT
            loan_code AS code,
            borrower_name AS name,
            risk_tier AS segment,
            UPPER(status) AS state,
            ROUND(interest_rate_apy * 100.0, 2)::float8 AS score_a,
            collateral_ltv_pct::float8 AS score_b,
            ROUND(days_past_due::numeric, 0)::float8 AS risk_pct,
            originated_day AS volume,
            GREATEST(outstanding_balance, charged_off_principal)::float8 AS total_value
          FROM bank_loans
          WHERE bank_business_id = ${brand.id}
          ORDER BY risk_tier, total_value DESC
        `,
    isRetailFnb
      ? sql`
          SELECT
            COUNT(*) FILTER (WHERE churn_risk < 0.45)::int AS active_cnt,
            COUNT(*) FILTER (WHERE churn_risk >= 0.45)::int AS risk_cnt
          FROM customer_brand_affinity
          WHERE business_id = ${brand.id} AND total_orders > 0
        `
      : Promise.resolve([{ active_cnt: 0, risk_cnt: 0 }]),
    // Extra 6th KPI stat
    brand.sector === "banking"
      ? sql`
          SELECT
            nim_pct::float8 AS nim_pct,
            ldr_pct::float8 AS ldr_pct,
            npl_ratio_pct::float8 AS npl_ratio_pct
          FROM bank_daily_ratios
          WHERE bank_business_id = ${brand.id}
          ORDER BY sim_day DESC
          LIMIT 1
        `
      : brand.sector === "logistics"
      ? sql`
          SELECT
            active_drivers, max_deliveries_per_day,
            total_dispatched, on_time_rate_pct::float8 AS on_time_rate_pct
          FROM fleet_daily_capacity
          WHERE business_id = ${brand.id}
          ORDER BY sim_day DESC
          LIMIT 1
        `
      : Promise.resolve([]),
  ]);

  // Build transactions
  let transactions: OpsTransactionRow[] = [];
  if (isRetailFnb) {
    transactions = (
      txRows as Array<{
        id: number;
        sim_day: number;
        hour: number;
        customer_name: string;
        segment: string;
        channel: string;
        payment_method: string;
        is_web: boolean;
        discount: number;
        net_rev: number;
        cogs: number;
        rating: number | null;
        items_summary: string;
      }>
    ).map((r) => ({
      id: r.id,
      code: `${brand.sector === "clothing" ? "APP" : "ORD"}-D${String(r.sim_day).padStart(3, "0")}-${String(r.id).padStart(4, "0")}`,
      sim_day: r.sim_day,
      hour: r.hour,
      party: r.customer_name,
      sub_party: `${r.segment.replace(/_/g, " ")} · ${r.channel}`,
      source: r.is_web ? "WEB" : "AUTO",
      detail: r.items_summary,
      discount: r.discount,
      amount: r.net_rev,
      cost: r.cogs,
      profit: r.net_rev - r.cogs,
      metric_label: r.rating !== null ? `${r.rating.toFixed(2)}★` : "—",
      is_alert: false,
    }));
  } else if (brand.sector === "logistics") {
    transactions = (
      txRows as Array<{
        id: number;
        sim_day: number;
        hour: number;
        sender_name: string;
        sender_slug: string;
        is_intercompany: boolean;
        distance_km: number;
        shipping_fee: number;
        route_cost: number;
        sla_target_min: number;
        actual_min: number;
        is_late: boolean;
        order_csat: number | null;
      }>
    ).map((r) => ({
      id: r.id,
      code: `SHP-D${String(r.sim_day).padStart(3, "0")}-${String(r.id).padStart(4, "0")}`,
      sim_day: r.sim_day,
      hour: r.hour,
      party: r.sender_name,
      sub_party: `${r.distance_km.toFixed(1)} km · ${r.actual_min}m / ${r.sla_target_min}m SLA`,
      source: r.is_intercompany ? "IC_GRP" : "3PL",
      detail: r.is_late ? "LATE DISPATCH" : "ON-TIME DELIVERY",
      discount: 0,
      amount: r.shipping_fee,
      cost: r.route_cost,
      profit: r.shipping_fee - r.route_cost,
      metric_label: r.order_csat ? `${r.order_csat.toFixed(2)}★` : r.is_late ? "LATE" : "OK",
      is_alert: r.is_late,
    }));
  } else if (brand.sector === "real_estate") {
    transactions = (
      txRows as Array<{
        id: number;
        sim_day: number;
        party: string;
        sub_party: string;
        is_intercompany: boolean;
        billed: number;
        collected: number;
        payment_status: string;
      }>
    ).map((r, idx) => ({
      id: r.id,
      code: `RENT-D${String(r.sim_day).padStart(3, "0")}-${String(r.id).padStart(4, "0")}`,
      sim_day: r.sim_day,
      hour: 9 + (idx % 9),
      party: r.party,
      sub_party: r.sub_party,
      source: r.is_intercompany ? "IC_LEASE" : "LEASE",
      detail: `Rent ${r.payment_status} (Billed ${fmtUsdStr(r.billed)} / Coll ${fmtUsdStr(r.collected)})`,
      discount: 0,
      amount: r.billed,
      cost: 0,
      profit: r.collected,
      metric_label: r.payment_status.toUpperCase(),
      is_alert: r.payment_status === "overdue",
    }));
  } else {
    transactions = (
      txRows as Array<{
        id: number;
        sim_day: number;
        tx_type: string;
        is_intercompany: boolean;
        party: string;
        sub_party: string;
        amount: number;
        memo: string;
      }>
    ).map((r, idx) => ({
      id: r.id,
      code: `BNK-D${String(r.sim_day).padStart(3, "0")}-${String(r.id).padStart(4, "0")}`,
      sim_day: r.sim_day,
      hour: 9 + (idx % 9),
      party: r.party,
      sub_party: r.sub_party,
      source: r.is_intercompany ? "IC_MDR" : "EXT",
      detail: `${r.tx_type.replace(/_/g, " ")} — ${r.memo}`,
      discount: 0,
      amount: r.amount,
      cost:
        r.tx_type === "deposit_interest_expense" || r.tx_type === "loan_loss_provision"
          ? r.amount
          : 0,
      profit:
        r.tx_type === "deposit_interest_expense" || r.tx_type === "loan_loss_provision"
          ? -r.amount
          : r.amount,
      metric_label: r.tx_type.toUpperCase(),
      is_alert: r.tx_type === "loan_loss_provision",
    }));
  }

  // Build Inventory Tables
  let inventoryTables: OpsTwoTableSet;
  if (brand.sector === "coffee" || brand.sector === "restaurant") {
    const pRows = invPrimaryRows as Array<{
      code: string;
      name: string;
      unit: string;
      unit_cost: number;
      reorder_point: number;
      par_level: number;
      shelf_life_days: number;
      qty_on_hand: number;
      spoiled_qty: number;
    }>;
    const sRows = invSecondaryRows as Array<{
      sku: string;
      name: string;
      category: string;
      effective_price: number;
      unit_cost: number;
      units_sold: number;
    }>;
    inventoryTables = {
      primaryTitle: `Live Ingredient Stock & FIFO Cost Ledger (${pRows.length})`,
      primarySubtitle: "Auto-restock triggers when stock falls below Reorder Point",
      primaryHeaders: ["Code", "Ingredient", "Unit Cost", "Stock", "Reorder Pt", "Shelf Life", "Spoiled", "Status"],
      primaryRows: pRows.map((r) => [
        r.code,
        r.name,
        `${fmtUsdStr(r.unit_cost, 2)}/${r.unit}`,
        `${r.qty_on_hand.toFixed(1)} ${r.unit}`,
        `${r.reorder_point.toFixed(1)} ${r.unit}`,
        `${r.shelf_life_days}d`,
        `${r.spoiled_qty.toFixed(1)} ${r.unit}`,
        r.qty_on_hand <= r.reorder_point ? "REORDER" : "HEALTHY",
      ]),
      secondaryTitle: `Product Unit Economics (${sRows.length} SKUs)`,
      secondaryHeaders: ["SKU", "Product", "Category", "Price", "Unit Cost", "Gross Margin", "Units Sold"],
      secondaryRows: sRows.map((r) => {
        const margin = r.effective_price > 0 ? ((r.effective_price - r.unit_cost) / r.effective_price) * 100 : 0;
        return [
          r.sku,
          r.name,
          r.category.toUpperCase(),
          fmtUsdStr(r.effective_price),
          fmtUsdStr(r.unit_cost),
          `${margin.toFixed(1)}%`,
          r.units_sold.toLocaleString(),
        ];
      }),
    };
  } else if (brand.sector === "clothing") {
    const pRows = invPrimaryRows as Array<{
      variant_sku: string;
      product_name: string;
      size_label: string;
      color_name: string;
      qty_on_hand: number;
      days_on_hand: number;
      units_sold: number;
      return_rate_pct: number;
    }>;
    const sRows = invSecondaryRows as Array<{
      sku: string;
      name: string;
      category: string;
      effective_price: number;
      unit_cost: number;
      units_sold: number;
    }>;
    inventoryTables = {
      primaryTitle: `Apparel Variant Matrix (Size S–XL · ${pRows.length} Variants)`,
      primarySubtitle: "Size-level inventory velocity, aging, and customer return rates",
      primaryHeaders: ["Variant SKU", "Garment", "Size · Color", "On Hand", "Days On Hand", "Units Sold", "Return Rate", "Status"],
      primaryRows: pRows.map((r) => [
        r.variant_sku,
        r.product_name,
        `${r.size_label} · ${r.color_name}`,
        `${r.qty_on_hand} pcs`,
        `${r.days_on_hand}d`,
        r.units_sold.toLocaleString(),
        `${r.return_rate_pct.toFixed(1)}%`,
        r.qty_on_hand <= 8 ? "RESTOCK" : "HEALTHY",
      ]),
      secondaryTitle: `Apparel Style Unit Economics (${sRows.length} Styles)`,
      secondaryHeaders: ["SKU", "Style Name", "Category", "Selling Price", "Landed Cost", "Margin", "Units Sold"],
      secondaryRows: sRows.map((r) => {
        const margin = r.effective_price > 0 ? ((r.effective_price - r.unit_cost) / r.effective_price) * 100 : 0;
        return [
          r.sku,
          r.name,
          r.category.toUpperCase(),
          fmtUsdStr(r.effective_price),
          fmtUsdStr(r.unit_cost),
          `${margin.toFixed(1)}%`,
          r.units_sold.toLocaleString(),
        ];
      }),
    };
  } else if (brand.sector === "logistics") {
    const pRows = invPrimaryRows as Array<{
      sim_day: number;
      active_drivers: number;
      max_deliveries_per_day: number;
      total_dispatched: number;
      on_time_rate_pct: number;
    }>;
    const sRows = invSecondaryRows as Array<{
      sender_name: string;
      total_parcels: number;
      late_parcels: number;
      avg_min: number;
      on_time_pct: number;
      avg_csat: number | null;
    }>;
    inventoryTables = {
      primaryTitle: `Daily Fleet Capacity & Utilization (Last ${pRows.length} Days)`,
      primarySubtitle: "Driver headcount directly sets parcel ceiling and SLA degradation",
      primaryHeaders: ["Day", "Drivers", "Daily Capacity", "Dispatched", "Utilization", "On-Time SLA", "Status"],
      primaryRows: pRows.map((r) => {
        const util = r.max_deliveries_per_day > 0 ? (r.total_dispatched / r.max_deliveries_per_day) * 100 : 0;
        return [
          `D${String(r.sim_day).padStart(3, "0")}`,
          `${r.active_drivers} vans`,
          `${r.max_deliveries_per_day} parcels`,
          `${r.total_dispatched}`,
          `${util.toFixed(1)}%`,
          `${r.on_time_rate_pct.toFixed(1)}%`,
          r.on_time_rate_pct >= 90 ? "HEALTHY" : r.on_time_rate_pct >= 78 ? "STRAINED" : "BREACH RISK",
        ];
      }),
      secondaryTitle: `SLA Performance by Sender Subsidiary (${sRows.length} Accounts)`,
      secondaryHeaders: ["Sender Entity", "Total Parcels", "Late", "Avg Delivery", "On-Time %", "Sender CSAT"],
      secondaryRows: sRows.map((r) => [
        r.sender_name,
        r.total_parcels.toLocaleString(),
        r.late_parcels.toLocaleString(),
        `${r.avg_min.toFixed(1)} min`,
        `${r.on_time_pct.toFixed(1)}%`,
        r.avg_csat ? `${r.avg_csat.toFixed(2)}★` : "—",
      ]),
    };
  } else if (brand.sector === "real_estate") {
    const pRows = invPrimaryRows as Array<{
      property_code: string;
      property_name: string;
      division: string;
      occupied_units: number;
      total_units: number;
      occupancy_rate_pct: number;
      current_book_value: number;
      estimated_market_value: number;
      monthly_noi: number;
      status: string;
    }>;
    const sRows = invSecondaryRows as Array<{
      project_code: string;
      project_name: string;
      division: string;
      contractor_name: string;
      construction_progress_pct: number;
      budget_utilization_pct: number;
      cip_inventory_balance: number;
      status: string;
    }>;
    inventoryTables = {
      primaryTitle: `Owned Property Register (${pRows.length} Assets)`,
      primarySubtitle: "Book value (cost less depreciation) vs. simulated non-cash market appraisal",
      primaryHeaders: ["Code", "Property", "Div", "Occupied", "Occ %", "Book Value", "Est. Market*", "NOI (30d)", "Status"],
      primaryRows: pRows.map((r) => [
        r.property_code,
        r.property_name,
        r.division.toUpperCase(),
        `${r.occupied_units}/${r.total_units}`,
        `${r.occupancy_rate_pct.toFixed(1)}%`,
        fmtUsdStr(r.current_book_value, 0),
        fmtUsdStr(r.estimated_market_value, 0),
        fmtUsdStr(r.monthly_noi, 0),
        r.status.toUpperCase(),
      ]),
      secondaryTitle: `Development Projects (${sRows.length} Active)`,
      secondaryHeaders: ["Project #", "Project Name", "Contractor", "Progress", "Budget Used", "CIP Balance", "Status"],
      secondaryRows: sRows.map((r) => [
        r.project_code,
        r.project_name,
        r.contractor_name,
        `${r.construction_progress_pct.toFixed(1)}%`,
        `${r.budget_utilization_pct.toFixed(1)}%`,
        fmtUsdStr(r.cip_inventory_balance, 0),
        r.status.toUpperCase(),
      ]),
    };
  } else {
    const pRows = invPrimaryRows as Array<{
      loan_code: string;
      borrower_name: string;
      risk_tier: string;
      originated_day: number;
      principal: number;
      outstanding_balance: number;
      apy_pct: number;
      days_past_due: number;
      status: string;
      allowance_balance: number;
      recovered_amount: number;
    }>;
    const sRows = invSecondaryRows as Array<{
      account_code: string;
      owner_name: string;
      account_scope: string;
      balance: number;
      apy_pct: number;
      status: string;
    }>;
    inventoryTables = {
      primaryTitle: `SME Loan Book & Credit Lifecycle (${pRows.length} Facilities)`,
      primarySubtitle: "Stage-1 Active · Stage-2 Delinquent 30 · Stage-3 NPL 90 · Default & Recovery",
      primaryHeaders: ["Loan #", "Borrower", "Tier", "Orig Day", "Principal", "Outstanding", "APY", "DPD", "Status"],
      primaryRows: pRows.map((r) => [
        r.loan_code,
        r.borrower_name,
        r.risk_tier,
        `D${r.originated_day}`,
        fmtUsdStr(r.principal, 0),
        fmtUsdStr(r.outstanding_balance, 0),
        `${r.apy_pct.toFixed(2)}%`,
        `${r.days_past_due}d`,
        r.status.toUpperCase(),
      ]),
      secondaryTitle: `Deposit & Subsidiary Treasury Book (${sRows.length} Accounts)`,
      secondaryHeaders: ["Account #", "Account Holder", "Scope", "Balance", "APY", "Status"],
      secondaryRows: sRows.map((r) => [
        r.account_code,
        r.owner_name,
        r.account_scope.replace(/_/g, " ").toUpperCase(),
        fmtUsdStr(r.balance, 0),
        `${r.apy_pct.toFixed(2)}%`,
        r.status.toUpperCase(),
      ]),
    };
  }

  // Build Supply & Exceptions Tables (7/5 Split)
  let supplyTables: OpsTwoTableSet;
  if (brand.sector === "coffee" || brand.sector === "restaurant") {
    const pRows = supPrimaryRows as Array<{
      lot_code: string;
      ingredient_name: string;
      unit: string;
      received_day: number;
      expires_day: number;
      qty_received: number;
      qty_remaining: number;
      unit_cost: number;
      spoiled_qty: number;
    }>;
    const sRows = supSecondaryRows as Array<{
      code: string;
      name: string;
      unit: string;
      shelf_life_days: number;
      spoiled_qty: number;
      spoiled_cost: number;
      spoilage_rate_pct: number;
    }>;
    supplyTables = {
      primaryTitle: `FIFO Inventory Lots & Restock Batches (${pRows.length})`,
      primarySubtitle: "Received lots, expiry schedule & remaining balance",
      primaryHeaders: ["Lot Code", "Ingredient", "Window", "Received", "Remaining", "Lot Cost", "Status"],
      primaryRows: pRows.map((r) => [
        r.lot_code,
        r.ingredient_name,
        `D${r.received_day} → Exp D${r.expires_day}`,
        `${r.qty_received.toFixed(1)} ${r.unit}`,
        `${r.qty_remaining.toFixed(1)} ${r.unit}`,
        fmtUsdStr(r.qty_received * r.unit_cost),
        r.spoiled_qty > 0 ? "TRIM/EXPIRED" : r.qty_remaining <= 0 ? "DEPLETED" : "ACTIVE",
      ]),
      secondaryTitle: `Perishable Spoilage & Waste Summary (${sRows.length})`,
      secondaryHeaders: ["Ingredient", "Shelf Life", "Spoiled Qty", "Waste Cost"],
      secondaryRows: sRows.map((r) => [
        r.name,
        `${r.shelf_life_days}d`,
        `${r.spoiled_qty.toFixed(1)} ${r.unit}`,
        fmtUsdStr(r.spoiled_cost),
      ]),
    };
  } else if (brand.sector === "clothing") {
    const pRows = supPrimaryRows as Array<{
      sim_day: number;
      order_id: number;
      variant_sku: string;
      reason: string;
      refund_amount: number;
      restockable: boolean;
      write_off_cost: number;
    }>;
    const sRows = supSecondaryRows as Array<{
      reason: string;
      return_count: number;
      refund_total: number;
      write_off_total: number;
    }>;
    supplyTables = {
      primaryTitle: `Apparel Customer Returns Log (Recent ${pRows.length})`,
      primarySubtitle: "Restockable returns credit physical inventory; non-restockable hit write-offs",
      primaryHeaders: ["Day", "Variant SKU", "Reason", "Refund", "Disposition", "Write-Off"],
      primaryRows: pRows.map((r) => [
        `D${String(r.sim_day).padStart(3, "0")}`,
        r.variant_sku,
        r.reason.replace(/_/g, " "),
        fmtUsdStr(r.refund_amount),
        r.restockable ? "RESTOCKED" : "WRITTEN OFF",
        fmtUsdStr(r.write_off_cost),
      ]),
      secondaryTitle: `Return Reasons Breakdown`,
      secondaryHeaders: ["Reason", "Count", "Refunds", "Write-Offs"],
      secondaryRows: sRows.map((r) => [
        r.reason.replace(/_/g, " ").toUpperCase(),
        String(r.return_count),
        fmtUsdStr(r.refund_total),
        fmtUsdStr(r.write_off_total),
      ]),
    };
  } else if (brand.sector === "logistics") {
    const pRows = supPrimaryRows as Array<{
      sim_day: number;
      shipment_id: number;
      sender_name: string;
      distance_km: number;
      sla_target_min: number;
      actual_min: number;
      order_csat: number | null;
    }>;
    const sRows = supSecondaryRows as Array<{
      sim_day: number;
      parcels: number;
      shipping_rev: number;
      fuel_cost: number;
      driver_cost: number;
    }>;
    supplyTables = {
      primaryTitle: `Late Delivery SLA Exceptions (Recent ${pRows.length})`,
      primarySubtitle: "Breaches degrade sender rating & customer loyalty across sibling brands",
      primaryHeaders: ["Day", "Sender", "Dist", "SLA vs Actual", "CSAT"],
      primaryRows: pRows.map((r) => [
        `D${String(r.sim_day).padStart(3, "0")}`,
        r.sender_name,
        `${r.distance_km.toFixed(1)} km`,
        `${r.actual_min}m / ${r.sla_target_min}m`,
        r.order_csat ? `${r.order_csat.toFixed(2)}★` : "—",
      ]),
      secondaryTitle: `Daily Fleet Route Cost Ledger (Last ${sRows.length} Days)`,
      secondaryHeaders: ["Day", "Parcels", "Fuel Cost", "Driver Pay"],
      secondaryRows: sRows.map((r) => [
        `D${String(r.sim_day).padStart(3, "0")}`,
        String(r.parcels),
        fmtUsdStr(r.fuel_cost),
        fmtUsdStr(r.driver_cost),
      ]),
    };
  } else if (brand.sector === "real_estate") {
    const pRows = supPrimaryRows as Array<{
      sim_day: number;
      property_code: string;
      maintenance_type: string;
      category: string;
      vendor_name: string;
      cost: number;
      status: string;
    }>;
    const sRows = supSecondaryRows as Array<{
      sim_day: number;
      sale_code: string;
      buyer_name: string;
      unit_label: string;
      sale_price: number;
      cost_of_sales: number;
      development_profit: number;
    }>;
    supplyTables = {
      primaryTitle: `Property Maintenance & Facility Expenses (Recent ${pRows.length})`,
      primarySubtitle: "Preventive, corrective, security & utilities posted to property ledger",
      primaryHeaders: ["Day", "Property", "Maintenance Activity", "Category", "Vendor", "Cost", "Status"],
      primaryRows: pRows.map((r) => [
        `D${r.sim_day}`,
        r.property_code,
        r.maintenance_type,
        r.category.toUpperCase(),
        r.vendor_name,
        fmtUsdStr(r.cost),
        r.status.toUpperCase(),
      ]),
      secondaryTitle: `Completed Property Sales (${sRows.length})`,
      secondaryHeaders: ["Day", "Sale #", "Unit", "Buyer", "Price", "Dev Profit"],
      secondaryRows: sRows.map((r) => [
        `D${r.sim_day}`,
        r.sale_code,
        r.unit_label,
        r.buyer_name,
        fmtUsdStr(r.sale_price, 0),
        fmtUsdStr(r.development_profit, 0),
      ]),
    };
  } else {
    const pRows = supPrimaryRows as Array<{
      application_code: string;
      sim_day: number;
      applicant_name: string;
      risk_tier: string;
      credit_score: number;
      dscr: number;
      ltv_pct: number;
      requested_amount: number;
      decision: string;
      rejection_reason: string | null;
    }>;
    const sRows = supSecondaryRows as Array<{
      sim_day: number;
      loan_code: string;
      tx_type: string;
      amount: number;
      memo: string;
    }>;
    supplyTables = {
      primaryTitle: `SME Credit Underwriting Decision Funnel (Recent ${pRows.length})`,
      primarySubtitle: "Automated DSCR, Credit Score, LTV & Liquidity LDR gatechecks",
      primaryHeaders: ["App #", "Day", "Applicant", "Tier · Score", "DSCR / LTV", "Amount", "Decision"],
      primaryRows: pRows.map((r) => [
        r.application_code,
        `D${r.sim_day}`,
        r.applicant_name,
        `${r.risk_tier} (${r.credit_score})`,
        `${r.dscr.toFixed(2)}x / ${r.ltv_pct.toFixed(0)}%`,
        fmtUsdStr(r.requested_amount, 0),
        r.decision === "approved"
          ? "APPROVED"
          : `REJECTED (${r.rejection_reason ?? "policy"})`,
      ]),
      secondaryTitle: `Credit Provisions & Recoveries (${sRows.length})`,
      secondaryHeaders: ["Day", "Loan", "Event Type", "Amount"],
      secondaryRows: sRows.map((r) => [
        `D${String(r.sim_day).padStart(3, "0")}`,
        r.loan_code,
        r.tx_type === "loan_recovery" ? "RECOVERY" : "PROVISION",
        fmtUsdStr(r.amount),
      ]),
    };
  }

  // Customers / Accounts Directory
  const typedCustomers = (
    custRows as Array<{
      code: string;
      name: string;
      segment: string;
      state: string;
      score_a: number;
      score_b: number;
      risk_pct: number;
      volume: number;
      total_value: number;
    }>
  ).map((r) => ({
    code: r.code,
    name: r.name,
    segment: r.segment.replace(/_/g, " "),
    state: r.state,
    score_a: isRetailFnb
      ? r.score_a.toFixed(2)
      : brand.sector === "logistics"
      ? `${r.score_a.toFixed(1)}m`
      : `${r.score_a.toFixed(2)}%`,
    score_b: isRetailFnb
      ? r.score_b.toFixed(2)
      : brand.sector === "logistics"
      ? `${r.score_b.toFixed(1)}%`
      : `${r.score_b.toFixed(0)}% LTV`,
    risk_pct:
      brand.sector === "banking" ? `${r.risk_pct.toFixed(0)}d DPD` : `${r.risk_pct.toFixed(1)}%`,
    volume: r.volume,
    total_value: r.total_value,
    is_alert: r.state === "AT RISK" || r.state === "NPL_90" || r.state === "WRITTEN_OFF" || r.state === "SLA WATCH",
  }));

  const cc = (custCountRows[0] as { active_cnt: number; risk_cnt: number } | undefined) ?? {
    active_cnt: 0,
    risk_cnt: 0,
  };

  let sixthKpi: { label: string; value: string; sub: string };
  if (brand.sector === "banking") {
    const r = (extraStatRows[0] as
      | { nim_pct: number; ldr_pct: number; npl_ratio_pct: number }
      | undefined) ?? { nim_pct: 0, ldr_pct: 0, npl_ratio_pct: 0 };
    sixthKpi = {
      label: "Bank Health (LDR / NPL)",
      value: `${r.ldr_pct.toFixed(1)}% LDR`,
      sub: `NIM ${r.nim_pct.toFixed(2)}% · NPL ${r.npl_ratio_pct.toFixed(2)}%`,
    };
  } else if (brand.sector === "logistics") {
    const f = (extraStatRows[0] as
      | { active_drivers: number; max_deliveries_per_day: number; on_time_rate_pct: number }
      | undefined) ?? { active_drivers: 15, max_deliveries_per_day: 360, on_time_rate_pct: 92 };
    sixthKpi = {
      label: "Fleet & SLA Health",
      value: `${f.on_time_rate_pct.toFixed(1)}% SLA`,
      sub: `${f.active_drivers} drivers · ${f.max_deliveries_per_day}/day cap`,
    };
  } else {
    sixthKpi = {
      label: "Customer Health",
      value: `${cc.active_cnt} active`,
      sub: `${cc.risk_cnt} at-risk`,
    };
  }

  return {
    latestSignal: (signalRows[0] as BrandOpsExtras["latestSignal"]) ?? null,
    transactions,
    inventoryTables,
    supplyTables,
    decisionsLog: decisionRows as OpsDecisionEventRow[],
    macroSignals: macroRows as OpsMacroSignalRow[],
    ledgerEntries: ledgerRows as BrandOpsExtras["ledgerEntries"],
    customers: typedCustomers,
    activeCustomersCount: isRetailFnb ? cc.active_cnt : typedCustomers.length,
    atRiskCustomersCount: isRetailFnb ? cc.risk_cnt : typedCustomers.filter((c) => c.is_alert).length,
    sixthKpi,
    teamUsers: teamRows as AuthUser[],
  };
}

export async function loadBrandDecisionsData(
  ctx: BrandBaseContext
): Promise<DecisionEvaluation[]> {
  return loadEvaluatedDecisions({ sector: ctx.brand.sector });
}

export interface BrandDecisionsExtras {
  products: Array<{
    id: number;
    sku: string;
    name: string;
    category: string;
    base_price: number;
    unit_cost: number;
    is_active: boolean;
  }>;
  ingredients: Array<{
    id: number;
    code: string;
    name: string;
    unit: string;
    unit_cost: number;
    shelf_life_days: number;
    reorder_point: number;
    par_level: number;
    qty_on_hand: number;
  }>;
  clothingVariants: Array<{
    id: number;
    product_id: number;
    product_name: string;
    product_sku: string;
    variant_sku: string;
    size_label: string;
    color_name: string;
    qty_on_hand: number;
    last_restock_day: number;
    days_on_hand: number;
  }>;
  markdowns: Array<{
    id: number;
    product_id: number | null;
    product_name: string;
    title: string;
    discount_pct: number;
    start_day: number;
    end_day: number;
    is_active: boolean;
  }>;
}

export async function loadBrandDecisionsExtras(
  ctx: BrandBaseContext
): Promise<BrandDecisionsExtras> {
  const sql = getSql();
  const [prodRows, ingRows, varRows, mdownRows] = await Promise.all([
    sql`
      SELECT
        p.id::int AS id,
        p.sku,
        p.name,
        p.category,
        p.base_price::float8 AS base_price,
        p.unit_cost::float8 AS unit_cost,
        p.is_active
      FROM products p
      WHERE p.business_id = ${ctx.brand.id}
      ORDER BY p.is_active DESC, p.category ASC, p.name ASC
    `,
    sql`
      SELECT
        i.id::int AS id,
        i.code,
        i.name,
        i.unit,
        i.unit_cost::float8 AS unit_cost,
        i.shelf_life_days,
        i.reorder_point::float8 AS reorder_point,
        i.par_level::float8 AS par_level,
        COALESCE(SUM(CASE WHEN l.qty_remaining > 0 THEN l.qty_remaining ELSE 0 END), 0)::float8 AS qty_on_hand
      FROM ingredients i
      LEFT JOIN inventory_lots l ON l.ingredient_id = i.id
      WHERE i.business_id = ${ctx.brand.id}
      GROUP BY i.id, i.code, i.name, i.unit, i.unit_cost, i.shelf_life_days, i.reorder_point, i.par_level
      ORDER BY i.name ASC
    `,
    sql`
      SELECT
        pv.id::int AS id,
        pv.product_id::int AS product_id,
        p.name AS product_name,
        p.sku AS product_sku,
        pv.variant_sku,
        pv.size_label,
        pv.color_name,
        vi.qty_on_hand,
        vi.last_restock_day,
        vi.days_on_hand
      FROM product_variants pv
      JOIN products p ON p.id = pv.product_id
      JOIN variant_inventory vi ON vi.variant_id = pv.id
      WHERE vi.business_id = ${ctx.brand.id}
      ORDER BY vi.qty_on_hand ASC, p.name ASC, pv.size_label ASC
    `,
    sql`
      SELECT
        m.id::int AS id,
        m.product_id::int AS product_id,
        COALESCE(p.name, 'Storewide') AS product_name,
        m.title,
        m.discount_pct::float8 AS discount_pct,
        m.start_day,
        m.end_day,
        m.is_active
      FROM markdown_campaigns m
      LEFT JOIN products p ON p.id = m.product_id
      WHERE m.business_id = ${ctx.brand.id}
      ORDER BY m.is_active DESC, m.end_day DESC, m.id DESC
    `,
  ]);

  return {
    products: prodRows as BrandDecisionsExtras["products"],
    ingredients: ingRows as BrandDecisionsExtras["ingredients"],
    clothingVariants: varRows as BrandDecisionsExtras["clothingVariants"],
    markdowns: mdownRows as BrandDecisionsExtras["markdowns"],
  };
}

export interface BrandAnalyticsExtras {
  latestSectorSharePct: number | null;
  productBreakdown: Array<{
    sku: string;
    name: string;
    category: string;
    units_sold: number;
    gross_sales: number;
    cogs: number;
  }>;
  channelBreakdown: Array<{
    channel: string;
    orders_count: number;
    revenue: number;
    avg_csat: number;
  }>;
  bankCohorts: Array<{
    risk_tier: string;
    loan_count: number;
    total_outstanding: number;
    avg_apy_pct: number;
    npl_count: number;
    npl_ratio_pct: number;
    written_off_count: number;
    total_recovered: number;
  }>;
  logisticsBreakdown: Array<{
    sender_slug: string;
    total_parcels: number;
    late_parcels: number;
    avg_on_time_pct: number;
    avg_csat: number | null;
  }>;
  decisions: Array<{
    id: number;
    sim_day: number;
    title: string;
    decision_type: string;
  }>;
  walkawaysCount: number;
  hourlyDemand: Array<{
    sim_hour: number;
    day_type: string;
    order_count: number;
    net_revenue: number;
  }>;
  dayTypeSummary: Array<{
    dayType: string;
    orders: number;
    rev: number;
    aov: number;
  }>;
  categoryBreakdown: Array<{
    category: string;
    units: number;
    net_rev: number;
    cogs: number;
    gp: number;
  }>;
  cohortRetention: Array<{
    cohort_week: number;
    cohort_size: number;
    week_offset: number;
    active_customers: number;
    retention_rate_pct: number;
    cohort_revenue: number;
  }>;
  segmentLtv: Array<{
    segment: string;
    agents: number;
    at_risk: number;
    total_orders: number;
    avg_orders: number;
    avg_ltv: number;
    total_rev: number;
  }>;
  frequencyBuckets: Array<{
    label: string;
    count: number;
    share_pct?: number;
    total_revenue?: number;
    revenue_share_pct?: number;
  }>;
  rfmSegments: Array<{
    rfm_segment: string;
    customer_count: number;
    avg_orders: number;
    avg_ltv: number;
    total_revenue: number;
    revenue_share_pct: number;
    avg_recency_days: number;
    at_risk_pct: number;
  }>;
  weeklyAcquisition: Array<{
    cohort_week: number;
    new_customers: number;
    cumulative_customers: number;
  }>;
  bankCashflowSummary: Array<{
    tx_type: string;
    tx_count: number;
    total_amount: number;
  }>;
  productProfitability: Array<{
    sku: string;
    product_name: string;
    category: string;
    base_price: number;
    unit_cost: number;
    units_sold: number;
    gross_sales: number;
    total_cogs: number;
    contribution_profit: number;
    realized_margin_pct: number;
    revenue_share_pct: number;
  }>;
  retentionSummary: {
    totalTracked: number;
    activeCount: number;
    atRiskCount: number;
    retentionPct: number;
  };
  fnbWasteRows: Array<{
    code: string;
    name: string;
    unit: string;
    unit_cost: number;
    shelf_life_days: number;
    total_received_qty: number;
    qty_on_hand: number;
    spoiled_qty: number;
    spoiled_cost: number;
    spoilage_rate_pct: number;
    par_level: number;
    reorder_point: number;
  }>;
  clothingSizeRows: Array<{
    product_sku: string;
    product_name: string;
    size_label: string;
    color_name: string;
    qty_on_hand: number;
    days_on_hand: number;
    units_sold: number;
    gross_sales: number;
    return_count: number;
    refund_total: number;
    write_off_total: number;
    return_rate_pct: number;
  }>;
  returnReasons: Array<{
    reason: string;
    return_count: number;
    refund_total: number;
    write_off_total: number;
    restocked_count: number;
  }>;
  fleetHistory: Array<{
    sim_day: number;
    active_drivers: number;
    max_deliveries_per_day: number;
    total_dispatched: number;
    on_time_rate_pct: number;
  }>;
  routeCostHistory: Array<{
    sim_day: number;
    parcels: number;
    shipping_rev: number;
    fuel_cost: number;
    driver_cost: number;
    avg_min: number;
  }>;
  underwritingFunnel: Array<{
    risk_tier: string;
    applied: number;
    approved: number;
    rejected: number;
    approval_pct: number;
    avg_score: number;
    avg_dscr: number;
    avg_ltv: number;
    requested_total: number;
  }>;
  underwritingApps: Array<{
    application_code: string;
    sim_day: number;
    applicant_name: string;
    risk_tier: string;
    credit_score: number;
    dscr: number;
    collateral_ltv_pct: number;
    requested_amount: number;
    decision: string;
    rejection_reason: string | null;
  }>;
  bankLoanBook: Array<{
    loan_code: string;
    borrower_name: string;
    loan_scope: string;
    risk_tier: string;
    principal: number;
    outstanding_balance: number;
    apy_pct: number;
    days_past_due: number;
    status: string;
    recovered_amount: number;
  }>;
  bankLatestRatios: {
    nim_pct: number;
    ldr_pct: number;
    npl_ratio_pct: number;
    fee_income_share_pct: number;
    total_deposits: number;
    total_loans: number;
  } | null;
  bankFeeMetrics: {
    mdr_income: number;
    origination_fees: number;
    loan_interest: number;
    deposit_interest: number;
    provisions: number;
    recoveries: number;
  };
  supplierReliability: Array<{
    supplier_code: string;
    supplier_name: string;
    category: string;
    lead_time_days: number;
    po_count: number;
    actual_on_time_pct: number;
    avg_fill_rate_pct: number;
    total_procurement_spend: number;
    avg_delay_days: number;
  }>;
  variantMovements: Array<{
    movement_type: string;
    events: number;
    total_units: number;
    total_value: number;
  }>;
  logisticsRoutes: Array<{
    route_code: string;
    zone_name: string;
    avg_distance_km: number;
    shipment_count: number;
    on_time_rate_pct: number;
    avg_actual_min: number;
    total_shipping_revenue: number;
    route_margin: number;
  }>;
  logisticsContracts: Array<{
    contract_code: string;
    client_name: string;
    industry: string;
    monthly_min_shipments: number;
    rate_per_parcel: number;
    sla_target_pct: number;
    status: string;
  }>;
  fleetMaintenance: Array<{
    sim_day: number;
    vehicle_code: string;
    maintenance_type: string;
    downtime_hours: number;
    cost: number;
    status: string;
  }>;
  bankBranches: Array<{
    branch_code: string;
    branch_name: string;
    district: string;
    manager_name: string;
    account_count: number;
    total_deposits: number;
    loan_count: number;
    total_loan_balance: number;
    branch_ldr_pct: number;
    branch_npl_pct: number;
  }>;
  bankScheduleHealth: Array<{
    risk_tier: string;
    schedule_status: string;
    installment_count: number;
    total_scheduled_principal: number;
    total_scheduled_interest: number;
    total_paid_amount: number;
    collection_rate_pct: number;
  }>;
}

export async function loadBrandAnalyticsExtras(
  ctx: BrandBaseContext
): Promise<BrandAnalyticsExtras> {
  const sql = getSql();
  const { brand } = ctx;
  const isCommerce =
    brand.sector === "coffee" ||
    brand.sector === "restaurant" ||
    brand.sector === "clothing";
  const isFnb = brand.sector === "coffee" || brand.sector === "restaurant";

  const [
    shareRows,
    prodRows,
    channelRows,
    bankCohortRows,
    slaRows,
    decisionRows,
    walkawayRows,
    hourlyRows,
    cohortRows,
    segRows,
    freqRows,
    fnbWasteRaw,
    clothingRows,
    returnReasonRows,
    fleetHistRows,
    routeCostRows,
    uwFunnelRows,
    uwAppsRows,
    loanBookRows,
    bankRatioRows,
    bankTxMixRows,
    bankDayTypeRows,
    supRelRows,
    varMoveRows,
    logRouteRows,
    logContractRows,
    fleetMaintRows,
    bankBranchRows,
    bankSchedRows,
    rfmRows,
    prodProfRows,
    bankCashflowRows,
  ] = await Promise.all([
    sql`
      SELECT
        sim_day,
        sector_revenue_share_pct::float8 AS share_pct
      FROM v_market_share_daily
      WHERE slug = ${brand.slug}
      ORDER BY sim_day DESC
      LIMIT 1
    `,
    sql`
      SELECT
        p.sku,
        p.name,
        p.category,
        COALESCE(SUM(oi.quantity), 0)::int AS units_sold,
        ROUND(COALESCE(SUM(oi.line_total), 0), 2)::float8 AS gross_sales,
        ROUND(COALESCE(SUM(oi.unit_cost * oi.quantity), 0), 2)::float8 AS cogs
      FROM products p
      LEFT JOIN order_items oi ON oi.product_id = p.id
      WHERE p.business_id = ${brand.id}
      GROUP BY p.id, p.sku, p.name, p.category
      ORDER BY gross_sales DESC
    `,
    brand.sector === "banking"
      ? sql`
          SELECT
            tx_type AS channel,
            COUNT(*)::int AS orders_count,
            ROUND(COALESCE(SUM(amount), 0), 2)::float8 AS revenue,
            5.0::float8 AS avg_csat
          FROM bank_daily_transactions
          WHERE bank_business_id = ${brand.id}
          GROUP BY tx_type
          ORDER BY revenue DESC
        `
      : brand.sector === "logistics"
      ? sql`
          SELECT
            CASE
              WHEN s.is_intercompany THEN 'intercompany_group'
              ELSE 'external_3pl'
            END AS channel,
            COUNT(*)::int AS orders_count,
            ROUND(COALESCE(SUM(s.shipping_fee), 0), 2)::float8 AS revenue,
            ROUND(COALESCE(AVG(COALESCE(o.satisfaction_score, CASE WHEN s.is_late THEN 2.5 ELSE 5.0 END)), 0), 2)::float8 AS avg_csat
          FROM shipments s
          LEFT JOIN orders o ON o.id = s.source_order_id
          WHERE s.courier_business_id = ${brand.id}
          GROUP BY 1
          ORDER BY revenue DESC
        `
      : sql`
          SELECT
            channel,
            COUNT(*)::int AS orders_count,
            ROUND(COALESCE(SUM(total_paid), 0), 2)::float8 AS revenue,
            ROUND(COALESCE(AVG(satisfaction_score), 0), 2)::float8 AS avg_csat
          FROM orders
          WHERE business_id = ${brand.id}
          GROUP BY channel
          ORDER BY revenue DESC
        `,
    brand.sector === "banking"
      ? sql`
          SELECT
            risk_tier, loan_count,
            total_outstanding::float8 AS total_outstanding,
            avg_apy_pct::float8 AS avg_apy_pct,
            npl_count, npl_ratio_pct::float8 AS npl_ratio_pct,
            written_off_count,
            total_recovered::float8 AS total_recovered
          FROM v_bank_credit_risk_cohorts
          WHERE loan_scope = 'external_sme'
          ORDER BY risk_tier
        `
      : Promise.resolve([]),
    brand.sector === "logistics"
      ? sql`
          SELECT
            COALESCE(sender_slug, 'External 3PL') AS sender_slug,
            SUM(delivery_shipments)::int AS total_parcels,
            SUM(late_shipments)::int AS late_parcels,
            ROUND(AVG(on_time_pct), 2)::float8 AS avg_on_time_pct,
            ROUND(AVG(avg_sender_satisfaction), 2)::float8 AS avg_csat
          FROM v_courier_sla_customer_impact
          GROUP BY sender_slug
          ORDER BY total_parcels DESC
        `
      : Promise.resolve([]),
    sql`
      SELECT id::int AS id, sim_day, title, decision_type
      FROM management_decisions
      WHERE business_id = ${brand.id}
      ORDER BY sim_day DESC, id DESC
      LIMIT 10
    `,
    isFnb
      ? sql`
          SELECT COALESCE(SUM(abandoned), 0)::int AS walkaways
          FROM hourly_queue_metrics
          WHERE business_id = ${brand.id}
        `
      : Promise.resolve([{ walkaways: 0 }]),
    isCommerce
      ? sql`
          SELECT
            o.order_hour AS sim_hour,
            CASE WHEN COALESCE(d.is_weekend, false) THEN 'Weekend' ELSE 'Weekday' END AS day_type,
            COUNT(*)::int AS order_count,
            ROUND(COALESCE(SUM(o.total_paid), 0), 2)::float8 AS net_revenue
          FROM orders o
          LEFT JOIN dim_date d ON d.sim_day = o.sim_day
          WHERE o.business_id = ${brand.id}
          GROUP BY 1, 2
          ORDER BY 1
        `
      : brand.sector === "logistics"
      ? sql`
          SELECT
            s.dispatch_hour AS sim_hour,
            CASE WHEN COALESCE(d.is_weekend, false) THEN 'Weekend' ELSE 'Weekday' END AS day_type,
            COUNT(*)::int AS order_count,
            ROUND(COALESCE(SUM(s.shipping_fee), 0), 2)::float8 AS net_revenue
          FROM shipments s
          LEFT JOIN dim_date d ON d.sim_day = s.sim_day
          WHERE s.courier_business_id = ${brand.id}
          GROUP BY 1, 2
          ORDER BY 1
        `
      : Promise.resolve([]),
    isCommerce
      ? sql`
          SELECT
            cohort_week::int AS cohort_week,
            cohort_size::int AS cohort_size,
            week_offset::int AS week_offset,
            active_customers::int AS active_customers,
            retention_rate_pct::float8 AS retention_rate_pct,
            cohort_revenue::float8 AS cohort_revenue
          FROM v_brand_cohort_retention
          WHERE business_id = ${brand.id}
          ORDER BY cohort_week, week_offset
        `
      : brand.sector === "logistics"
      ? sql`
          WITH ship_wk AS (
            SELECT
              COALESCE(source_business_id, 0) AS sender_id,
              ((sim_day - 1) / 7) + 1 AS act_week,
              shipping_fee
            FROM shipments
            WHERE courier_business_id = ${brand.id} AND sim_day >= 1
          ),
          first_seen AS (
            SELECT sender_id, MIN(act_week) AS cohort_week
            FROM ship_wk
            GROUP BY sender_id
          ),
          cohort_sizes AS (
            SELECT cohort_week, COUNT(*)::int AS cohort_size
            FROM first_seen
            GROUP BY cohort_week
          )
          SELECT
            f.cohort_week::int AS cohort_week,
            cs.cohort_size::int AS cohort_size,
            (sw.act_week - f.cohort_week)::int AS week_offset,
            COUNT(DISTINCT sw.sender_id)::int AS active_customers,
            ROUND(100.0 * COUNT(DISTINCT sw.sender_id) / GREATEST(1, cs.cohort_size), 1)::float8 AS retention_rate_pct,
            ROUND(COALESCE(SUM(sw.shipping_fee), 0), 2)::float8 AS cohort_revenue
          FROM ship_wk sw
          JOIN first_seen f ON f.sender_id = sw.sender_id
          JOIN cohort_sizes cs ON cs.cohort_week = f.cohort_week
          WHERE (sw.act_week - f.cohort_week) BETWEEN 0 AND 8
          GROUP BY f.cohort_week, cs.cohort_size, (sw.act_week - f.cohort_week)
          ORDER BY f.cohort_week, week_offset
        `
      : Promise.resolve([]),
    isCommerce
      ? sql`
          WITH brand_rev AS (
            SELECT
              customer_id,
              COUNT(*)::int AS ord_cnt,
              COALESCE(SUM(total_paid), 0)::numeric AS rev_sum
            FROM orders
            WHERE business_id = ${brand.id} AND customer_id IS NOT NULL
            GROUP BY customer_id
          )
          SELECT
            mc.customer_segment AS segment,
            COUNT(*)::int AS agents,
            SUM(CASE WHEN cba.churn_risk >= 0.45 THEN 1 ELSE 0 END)::int AS at_risk,
            COALESCE(SUM(br.ord_cnt), 0)::int AS total_orders,
            ROUND(COALESCE(AVG(COALESCE(br.ord_cnt, 0)), 0)::numeric, 1)::float8 AS avg_orders,
            ROUND(COALESCE(AVG(COALESCE(br.rev_sum, 0)), 0)::numeric, 2)::float8 AS avg_ltv,
            ROUND(COALESCE(SUM(COALESCE(br.rev_sum, 0)), 0)::numeric, 2)::float8 AS total_rev
          FROM customer_brand_affinity cba
          JOIN market_customers mc ON mc.id = cba.customer_id
          JOIN brand_rev br ON br.customer_id = cba.customer_id
          WHERE cba.business_id = ${brand.id}
          GROUP BY mc.customer_segment
          ORDER BY total_rev DESC
        `
      : Promise.resolve([]),
    isCommerce
      ? sql`
          SELECT
            bucket_label AS label,
            customer_count::int AS count,
            customer_share_pct::float8 AS share_pct,
            total_revenue::float8 AS total_revenue,
            revenue_share_pct::float8 AS revenue_share_pct
          FROM v_brand_purchase_frequency
          WHERE business_id = ${brand.id}
          ORDER BY bucket_order
        `
      : brand.sector === "logistics"
      ? sql`
          WITH bucketed AS (
            SELECT
              CASE
                WHEN actual_min < 25 THEN '<25 min'
                WHEN actual_min < 35 THEN '25–34 min'
                WHEN actual_min < 45 THEN '35–44 min'
                ELSE '45+ min'
              END AS label,
              CASE
                WHEN actual_min < 25 THEN 1
                WHEN actual_min < 35 THEN 2
                WHEN actual_min < 45 THEN 3
                ELSE 4
              END AS ord_sort
            FROM shipments
            WHERE courier_business_id = ${brand.id}
          )
          SELECT label, COUNT(*)::int AS count, ord_sort
          FROM bucketed
          GROUP BY label, ord_sort
          ORDER BY ord_sort
        `
      : sql`
          SELECT status AS label, COUNT(*)::int AS count, 1 AS ord_sort
          FROM bank_loans
          WHERE bank_business_id = ${brand.id}
          GROUP BY status
          ORDER BY count DESC
        `,
    isFnb
      ? sql`
          SELECT
            w.code,
            w.name,
            w.unit,
            w.unit_cost::float8 AS unit_cost,
            w.shelf_life_days,
            w.total_received_qty::float8 AS total_received_qty,
            w.qty_on_hand::float8 AS qty_on_hand,
            w.spoiled_qty::float8 AS spoiled_qty,
            w.spoiled_cost::float8 AS spoiled_cost,
            w.spoilage_rate_pct::float8 AS spoilage_rate_pct,
            i.par_level::float8 AS par_level,
            i.reorder_point::float8 AS reorder_point
          FROM v_fnb_inventory_waste w
          JOIN ingredients i ON i.code = w.code AND i.business_id = ${brand.id}
          WHERE w.slug = ${brand.slug}
          ORDER BY w.spoiled_cost DESC, w.code ASC
        `
      : Promise.resolve([]),
    brand.sector === "clothing"
      ? sql`
          SELECT
            product_sku, product_name, size_label, color_name,
            qty_on_hand, days_on_hand, units_sold,
            gross_sales::float8 AS gross_sales,
            return_count,
            refund_total::float8 AS refund_total,
            write_off_total::float8 AS write_off_total,
            return_rate_pct::float8 AS return_rate_pct
          FROM v_clothing_size_performance
          WHERE slug = ${brand.slug}
          ORDER BY product_sku, size_label
        `
      : Promise.resolve([]),
    brand.sector === "clothing"
      ? sql`
          SELECT
            reason,
            COUNT(*)::int AS return_count,
            ROUND(COALESCE(SUM(refund_amount), 0), 2)::float8 AS refund_total,
            ROUND(COALESCE(SUM(write_off_cost), 0), 2)::float8 AS write_off_total,
            SUM(CASE WHEN restockable THEN 1 ELSE 0 END)::int AS restocked_count
          FROM order_returns
          WHERE business_id = ${brand.id}
          GROUP BY reason
          ORDER BY return_count DESC
        `
      : Promise.resolve([]),
    brand.sector === "logistics"
      ? sql`
          SELECT
            sim_day, active_drivers, max_deliveries_per_day,
            total_dispatched, on_time_rate_pct::float8 AS on_time_rate_pct
          FROM fleet_daily_capacity
          WHERE business_id = ${brand.id}
          ORDER BY sim_day DESC
          LIMIT 30
        `
      : Promise.resolve([]),
    brand.sector === "logistics"
      ? sql`
          SELECT
            sim_day,
            COUNT(*)::int AS parcels,
            ROUND(COALESCE(SUM(shipping_fee), 0), 2)::float8 AS shipping_rev,
            ROUND(COALESCE(SUM(fuel_cost), 0), 2)::float8 AS fuel_cost,
            ROUND(COALESCE(SUM(driver_cost), 0), 2)::float8 AS driver_cost,
            ROUND(COALESCE(AVG(actual_min), 0), 1)::float8 AS avg_min
          FROM shipments
          WHERE courier_business_id = ${brand.id}
          GROUP BY sim_day
          ORDER BY sim_day DESC
          LIMIT 20
        `
      : Promise.resolve([]),
    brand.sector === "banking"
      ? sql`
          SELECT
            risk_tier,
            COUNT(*)::int AS applied,
            SUM(CASE WHEN decision = 'approved' THEN 1 ELSE 0 END)::int AS approved,
            SUM(CASE WHEN decision = 'rejected' THEN 1 ELSE 0 END)::int AS rejected,
            ROUND(100.0 * AVG(CASE WHEN decision = 'approved' THEN 1 ELSE 0 END), 1)::float8 AS approval_pct,
            ROUND(AVG(credit_score), 0)::float8 AS avg_score,
            ROUND(AVG(dscr), 2)::float8 AS avg_dscr,
            ROUND(AVG(collateral_ltv_pct), 1)::float8 AS avg_ltv,
            ROUND(COALESCE(SUM(requested_amount), 0), 0)::float8 AS requested_total
          FROM bank_loan_applications
          WHERE bank_business_id = ${brand.id}
          GROUP BY risk_tier
          ORDER BY risk_tier
        `
      : Promise.resolve([]),
    brand.sector === "banking"
      ? sql`
          SELECT
            application_code, sim_day, applicant_name, risk_tier,
            credit_score, dscr::float8 AS dscr,
            collateral_ltv_pct::float8 AS collateral_ltv_pct,
            requested_amount::float8 AS requested_amount,
            decision, rejection_reason
          FROM bank_loan_applications
          WHERE bank_business_id = ${brand.id}
          ORDER BY sim_day DESC, id DESC
          LIMIT 25
        `
      : Promise.resolve([]),
    brand.sector === "banking"
      ? sql`
          SELECT
            loan_code, borrower_name, loan_scope, risk_tier,
            principal::float8 AS principal,
            outstanding_balance::float8 AS outstanding_balance,
            apy_pct::float8 AS apy_pct,
            days_past_due, status,
            recovered_amount::float8 AS recovered_amount
          FROM v_bank_credit_lifecycle
          ORDER BY originated_day ASC, loan_code ASC
          LIMIT 30
        `
      : Promise.resolve([]),
    brand.sector === "banking"
      ? sql`
          SELECT
            nim_pct::float8 AS nim_pct,
            ldr_pct::float8 AS ldr_pct,
            npl_ratio_pct::float8 AS npl_ratio_pct,
            fee_income_share_pct::float8 AS fee_income_share_pct,
            total_deposits::float8 AS total_deposits,
            total_loans::float8 AS total_loans
          FROM bank_daily_ratios
          WHERE bank_business_id = ${brand.id}
          ORDER BY sim_day DESC
          LIMIT 1
        `
      : Promise.resolve([]),
    brand.sector === "banking"
      ? sql`
          SELECT
            COALESCE(SUM(CASE WHEN tx_type = 'mdr_fee_income' THEN amount ELSE 0 END), 0)::float8 AS mdr_income,
            COALESCE(SUM(CASE WHEN tx_type = 'origination_fee_income' THEN amount ELSE 0 END), 0)::float8 AS origination_fees,
            COALESCE(SUM(CASE WHEN tx_type = 'loan_interest_income' THEN amount ELSE 0 END), 0)::float8 AS loan_interest,
            COALESCE(SUM(CASE WHEN tx_type = 'deposit_interest_expense' THEN amount ELSE 0 END), 0)::float8 AS deposit_interest,
            COALESCE(SUM(CASE WHEN tx_type = 'loan_loss_provision' THEN amount ELSE 0 END), 0)::float8 AS provisions,
            COALESCE(SUM(CASE WHEN tx_type = 'loan_recovery' THEN amount ELSE 0 END), 0)::float8 AS recoveries
          FROM bank_daily_transactions
          WHERE bank_business_id = ${brand.id}
        `
      : Promise.resolve([]),
    brand.sector === "banking"
      ? sql`
          SELECT
            CASE WHEN COALESCE(d.is_weekend, false) THEN 'Weekend' ELSE 'Weekday' END AS day_type,
            COUNT(*)::int AS orders_count,
            ROUND(COALESCE(SUM(t.amount), 0), 2)::float8 AS revenue
          FROM bank_daily_transactions t
          LEFT JOIN dim_date d ON d.sim_day = t.sim_day
          WHERE t.bank_business_id = ${brand.id}
          GROUP BY 1
        `
      : Promise.resolve([]),
    isCommerce
      ? sql`
          SELECT
            supplier_code,
            supplier_name,
            category,
            lead_time_days,
            po_count,
            actual_on_time_pct::float8 AS actual_on_time_pct,
            avg_fill_rate_pct::float8 AS avg_fill_rate_pct,
            total_procurement_spend::float8 AS total_procurement_spend,
            avg_delay_days::float8 AS avg_delay_days
          FROM v_supplier_reliability_summary
          WHERE business_id = ${brand.id}
          ORDER BY total_procurement_spend DESC
        `
      : Promise.resolve([]),
    brand.sector === "clothing"
      ? sql`
          SELECT
            movement_type,
            COUNT(*)::int AS events,
            COALESCE(SUM(ABS(qty_delta)), 0)::int AS total_units,
            ROUND(COALESCE(SUM(ABS(qty_delta) * unit_cost), 0), 2)::float8 AS total_value
          FROM variant_stock_movements
          WHERE business_id = ${brand.id}
          GROUP BY movement_type
          ORDER BY total_units DESC
        `
      : Promise.resolve([]),
    brand.sector === "logistics"
      ? sql`
          SELECT
            route_code,
            zone_name,
            avg_distance_km::float8 AS avg_distance_km,
            shipment_count,
            on_time_rate_pct::float8 AS on_time_rate_pct,
            avg_actual_min::float8 AS avg_actual_min,
            total_shipping_revenue::float8 AS total_shipping_revenue,
            route_margin::float8 AS route_margin
          FROM v_logistics_route_contract_perf
          WHERE business_id = ${brand.id}
          ORDER BY route_code
        `
      : Promise.resolve([]),
    brand.sector === "logistics"
      ? sql`
          SELECT
            contract_code,
            client_name,
            industry,
            monthly_min_shipments,
            rate_per_parcel::float8 AS rate_per_parcel,
            sla_target_pct::float8 AS sla_target_pct,
            status
          FROM logistics_contracts
          WHERE business_id = ${brand.id}
          ORDER BY monthly_min_shipments DESC
        `
      : Promise.resolve([]),
    brand.sector === "logistics"
      ? sql`
          SELECT
            sim_day,
            vehicle_code,
            maintenance_type,
            downtime_hours::float8 AS downtime_hours,
            cost::float8 AS cost,
            status
          FROM fleet_maintenance_events
          WHERE business_id = ${brand.id}
          ORDER BY sim_day DESC, id DESC
          LIMIT 15
        `
      : Promise.resolve([]),
    brand.sector === "banking"
      ? sql`
          SELECT
            branch_code,
            branch_name,
            district,
            manager_name,
            account_count,
            total_deposits::float8 AS total_deposits,
            loan_count,
            total_loan_balance::float8 AS total_loan_balance,
            branch_ldr_pct::float8 AS branch_ldr_pct,
            branch_npl_pct::float8 AS branch_npl_pct
          FROM v_bank_branch_performance
          WHERE bank_business_id = ${brand.id}
          ORDER BY branch_code
        `
      : Promise.resolve([]),
    brand.sector === "banking"
      ? sql`
          SELECT
            risk_tier,
            schedule_status,
            SUM(installment_count)::int AS installment_count,
            ROUND(COALESCE(SUM(total_scheduled_principal), 0), 2)::float8 AS total_scheduled_principal,
            ROUND(COALESCE(SUM(total_scheduled_interest), 0), 2)::float8 AS total_scheduled_interest,
            ROUND(COALESCE(SUM(total_paid_amount), 0), 2)::float8 AS total_paid_amount,
            ROUND(
              COALESCE(
                100.0 * SUM(total_paid_amount) / NULLIF(SUM(total_scheduled_principal + total_scheduled_interest), 0),
                0
              )::numeric,
              2
            )::float8 AS collection_rate_pct
          FROM v_bank_repayment_schedule_health
          WHERE bank_business_id = ${brand.id}
          GROUP BY risk_tier, schedule_status
          ORDER BY risk_tier, schedule_status
        `
      : Promise.resolve([]),
    isCommerce
      ? sql`
          SELECT
            rfm_segment,
            customer_count,
            avg_orders::float8 AS avg_orders,
            avg_ltv::float8 AS avg_ltv,
            total_revenue::float8 AS total_revenue,
            revenue_share_pct::float8 AS revenue_share_pct,
            avg_recency_days::float8 AS avg_recency_days,
            at_risk_pct::float8 AS at_risk_pct
          FROM v_brand_customer_rfm
          WHERE business_id = ${brand.id}
          ORDER BY total_revenue DESC
        `
      : Promise.resolve([]),
    isCommerce
      ? sql`
          SELECT
            sku,
            product_name,
            category,
            base_price::float8 AS base_price,
            unit_cost::float8 AS unit_cost,
            units_sold,
            gross_sales::float8 AS gross_sales,
            total_cogs::float8 AS total_cogs,
            contribution_profit::float8 AS contribution_profit,
            realized_margin_pct::float8 AS realized_margin_pct,
            revenue_share_pct::float8 AS revenue_share_pct
          FROM v_brand_product_profitability
          WHERE business_id = ${brand.id}
          ORDER BY contribution_profit DESC
        `
      : Promise.resolve([]),
    brand.sector === "banking"
      ? sql`
          SELECT
            tx_type,
            COUNT(*)::int AS tx_count,
            ROUND(COALESCE(SUM(amount), 0), 2)::float8 AS total_amount
          FROM bank_daily_transactions
          WHERE bank_business_id = ${brand.id}
          GROUP BY tx_type
          ORDER BY total_amount DESC
        `
      : Promise.resolve([]),
  ]);

  const productBreakdown = prodRows as BrandAnalyticsExtras["productBreakdown"];
  const hourlyDemand = hourlyRows as BrandAnalyticsExtras["hourlyDemand"];
  const logisticsBreakdown = slaRows as BrandAnalyticsExtras["logisticsBreakdown"];
  const segmentLtv = segRows as BrandAnalyticsExtras["segmentLtv"];

  const categoryMap = new Map<
    string,
    { category: string; units: number; net_rev: number; cogs: number; gp: number }
  >();
  for (const p of productBreakdown) {
    const cur = categoryMap.get(p.category) ?? {
      category: p.category,
      units: 0,
      net_rev: 0,
      cogs: 0,
      gp: 0,
    };
    cur.units += p.units_sold;
    cur.net_rev += p.gross_sales;
    cur.cogs += p.cogs;
    cur.gp += p.gross_sales - p.cogs;
    categoryMap.set(p.category, cur);
  }
  const categoryBreakdown = Array.from(categoryMap.values()).sort(
    (a, b) => b.net_rev - a.net_rev
  );

  const dayTypeSummary =
    brand.sector === "banking"
      ? (
          bankDayTypeRows as Array<{
            day_type: string;
            orders_count: number;
            revenue: number;
          }>
        ).map((r) => ({
          dayType: r.day_type,
          orders: r.orders_count,
          rev: r.revenue,
          aov: r.orders_count > 0 ? r.revenue / r.orders_count : 0,
        }))
      : ["Weekday", "Weekend"].map((dt) => {
          const rows = hourlyDemand.filter((h) => h.day_type === dt);
          const orders = rows.reduce((s, r) => s + r.order_count, 0);
          const rev = rows.reduce((s, r) => s + r.net_revenue, 0);
          return {
            dayType: dt,
            orders,
            rev,
            aov: orders > 0 ? rev / orders : 0,
          };
        });

  let retentionSummary: BrandAnalyticsExtras["retentionSummary"];
  if (brand.sector === "logistics") {
    const totalP = logisticsBreakdown.reduce((s, l) => s + l.total_parcels, 0);
    const lateP = logisticsBreakdown.reduce((s, l) => s + l.late_parcels, 0);
    const onTimeP = Math.max(0, totalP - lateP);
    retentionSummary = {
      totalTracked: totalP,
      activeCount: onTimeP,
      atRiskCount: lateP,
      retentionPct: totalP > 0 ? (onTimeP / totalP) * 100 : 100,
    };
  } else if (brand.sector === "banking") {
    const r = (bankRatioRows[0] as
      | { ldr_pct: number; npl_ratio_pct: number }
      | undefined) ?? { ldr_pct: 0, npl_ratio_pct: 0 };
    retentionSummary = {
      totalTracked: (loanBookRows as unknown[]).length,
      activeCount: (loanBookRows as Array<{ status: string }>).filter(
        (l) => l.status === "active"
      ).length,
      atRiskCount: (loanBookRows as Array<{ status: string }>).filter(
        (l) => l.status === "npl_90" || l.status === "delinquent_30"
      ).length,
      retentionPct: Math.max(0, 100 - r.npl_ratio_pct),
    };
  } else {
    const totalA = segmentLtv.reduce((s, r) => s + r.agents, 0);
    const riskA = segmentLtv.reduce((s, r) => s + r.at_risk, 0);
    const actA = Math.max(0, totalA - riskA);
    retentionSummary = {
      totalTracked: totalA,
      activeCount: actA,
      atRiskCount: riskA,
      retentionPct: totalA > 0 ? (actA / totalA) * 100 : 100,
    };
  }

  const feeRow = (bankTxMixRows[0] as
    | {
        mdr_income: number;
        origination_fees: number;
        loan_interest: number;
        deposit_interest: number;
        provisions: number;
        recoveries: number;
      }
    | undefined) ?? {
    mdr_income: 0,
    origination_fees: 0,
    loan_interest: 0,
    deposit_interest: 0,
    provisions: 0,
    recoveries: 0,
  };

  const cohortRetention = cohortRows as BrandAnalyticsExtras["cohortRetention"];
  const acqRows = cohortRetention.filter((c) => c.week_offset === 0);
  let cumCust = 0;
  const weeklyAcquisition = acqRows
    .sort((a, b) => a.cohort_week - b.cohort_week)
    .map((r) => {
      cumCust += r.cohort_size;
      return {
        cohort_week: r.cohort_week,
        new_customers: r.cohort_size,
        cumulative_customers: cumCust,
      };
    });

  return {
    latestSectorSharePct:
      (shareRows[0] as { share_pct: number } | undefined)?.share_pct ?? null,
    productBreakdown,
    channelBreakdown: channelRows as BrandAnalyticsExtras["channelBreakdown"],
    bankCohorts: bankCohortRows as BrandAnalyticsExtras["bankCohorts"],
    logisticsBreakdown,
    decisions: decisionRows as BrandAnalyticsExtras["decisions"],
    walkawaysCount:
      (walkawayRows[0] as { walkaways: number } | undefined)?.walkaways ?? 0,
    hourlyDemand,
    dayTypeSummary,
    categoryBreakdown,
    cohortRetention,
    segmentLtv,
    frequencyBuckets: (
      freqRows as Array<{
        label: string;
        count: number;
        share_pct?: number;
        total_revenue?: number;
        revenue_share_pct?: number;
      }>
    ).map((r) => ({
      label: r.label,
      count: r.count,
      share_pct: r.share_pct,
      total_revenue: r.total_revenue,
      revenue_share_pct: r.revenue_share_pct,
    })),
    rfmSegments: rfmRows as BrandAnalyticsExtras["rfmSegments"],
    weeklyAcquisition,
    bankCashflowSummary:
      bankCashflowRows as BrandAnalyticsExtras["bankCashflowSummary"],
    productProfitability:
      prodProfRows as BrandAnalyticsExtras["productProfitability"],
    retentionSummary,
    fnbWasteRows: fnbWasteRaw as BrandAnalyticsExtras["fnbWasteRows"],
    clothingSizeRows: clothingRows as BrandAnalyticsExtras["clothingSizeRows"],
    returnReasons: returnReasonRows as BrandAnalyticsExtras["returnReasons"],
    fleetHistory: fleetHistRows as BrandAnalyticsExtras["fleetHistory"],
    routeCostHistory: routeCostRows as BrandAnalyticsExtras["routeCostHistory"],
    underwritingFunnel:
      uwFunnelRows as BrandAnalyticsExtras["underwritingFunnel"],
    underwritingApps: uwAppsRows as BrandAnalyticsExtras["underwritingApps"],
    bankLoanBook: loanBookRows as BrandAnalyticsExtras["bankLoanBook"],
    bankLatestRatios:
      (bankRatioRows[0] as BrandAnalyticsExtras["bankLatestRatios"]) ?? null,
    bankFeeMetrics: feeRow,
    supplierReliability: supRelRows as BrandAnalyticsExtras["supplierReliability"],
    variantMovements: varMoveRows as BrandAnalyticsExtras["variantMovements"],
    logisticsRoutes: logRouteRows as BrandAnalyticsExtras["logisticsRoutes"],
    logisticsContracts: logContractRows as BrandAnalyticsExtras["logisticsContracts"],
    fleetMaintenance: fleetMaintRows as BrandAnalyticsExtras["fleetMaintenance"],
    bankBranches: bankBranchRows as BrandAnalyticsExtras["bankBranches"],
    bankScheduleHealth: bankSchedRows as BrandAnalyticsExtras["bankScheduleHealth"],
  };
}

const EXCLUDED_TABLES = new Set([
  "users",
  "user_sessions",
  "schema_migrations",
  "user_preferences",
  "system_configuration",
  "system_activity_log",
]);

export async function loadSqlTablesMeta(): Promise<SqlTableMeta[]> {
  const sql = getSql();
  const rows = await sql`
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

  return Array.from(grouped.values());
}
