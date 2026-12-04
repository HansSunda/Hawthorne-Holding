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
        mdr_rate::float8 AS mdr_rate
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

export async function loadBrandOpsExtras(ctx: BrandBaseContext) {
  const sql = getSql();
  const { brand } = ctx;

  const [ledgerRows, secondaryRows, teamRows] = await Promise.all([
    sql`
      SELECT
        id::int AS id, sim_day, account_code, account_name,
        debit::float8 AS debit, credit::float8 AS credit,
        is_intercompany, elimination_category, memo
      FROM ledger_entries
      WHERE business_id = ${brand.id}
      ORDER BY sim_day DESC, id DESC
      LIMIT 60
    `,
    brand.sector === "coffee" || brand.sector === "restaurant"
      ? sql`
          SELECT
            i.code AS col1, i.name AS col2,
            ROUND(COALESCE(SUM(l.qty_remaining), 0), 2)::text || ' ' || i.unit AS col3,
            ROUND(COALESCE(SUM(l.spoiled_qty), 0), 2)::text || ' ' || i.unit AS col4,
            i.shelf_life_days::text || 'd' AS col5
          FROM ingredients i
          LEFT JOIN inventory_lots l ON l.ingredient_id = i.id
          WHERE i.business_id = ${brand.id}
          GROUP BY i.id, i.code, i.name, i.unit, i.shelf_life_days
          ORDER BY i.id ASC
        `
      : brand.sector === "clothing"
      ? sql`
          SELECT
            variant_sku AS col1,
            product_name || ' (' || size_label || ')' AS col2,
            qty_on_hand::text || ' pcs' AS col3,
            units_sold::text || ' sold' AS col4,
            return_rate_pct::text || '% ret' AS col5
          FROM v_clothing_size_performance
          WHERE slug = ${brand.slug}
          ORDER BY product_sku, size_label
        `
      : brand.sector === "logistics"
      ? sql`
          SELECT
            'D' || LPAD(sim_day::text, 3, '0') AS col1,
            COALESCE(sender_brand, 'External 3PL') AS col2,
            delivery_shipments::text || ' parcels' AS col3,
            on_time_pct::text || '% SLA' AS col4,
            COALESCE(avg_sender_satisfaction::text, '-') AS col5
          FROM v_courier_sla_customer_impact
          ORDER BY sim_day DESC, delivery_shipments DESC
          LIMIT 40
        `
      : sql`
          SELECT
            loan_code AS col1,
            borrower_name AS col2,
            risk_tier AS col3,
            '$' || ROUND(outstanding_balance, 0)::text AS col4,
            UPPER(status) AS col5
          FROM bank_loans
          WHERE bank_business_id = ${brand.id}
          ORDER BY risk_tier, outstanding_balance DESC
        `,
    sql`
      SELECT id::text AS id, email, display_name, role, created_at::text AS created_at
      FROM users
      ORDER BY created_at ASC
    `,
  ]);

  return {
    ledgerEntries: ledgerRows as Array<{
      id: number;
      sim_day: number;
      account_code: string;
      account_name: string;
      debit: number;
      credit: number;
      is_intercompany: boolean;
      elimination_category: string | null;
      memo: string | null;
    }>,
    secondaryRows: secondaryRows as Array<{
      col1: string;
      col2: string;
      col3: string;
      col4: string;
      col5: string;
    }>,
    teamUsers: teamRows as AuthUser[],
  };
}

export async function loadBrandDecisionsData(
  ctx: BrandBaseContext
): Promise<DecisionEvaluation[]> {
  const sql = getSql();
  const [decRows, pnlRows] = await Promise.all([
    sql`
      SELECT
        d.id::int AS id, d.business_id, b.slug, b.brand_name, b.sector,
        d.sim_day, d.decision_type, d.title, d.description,
        d.parameter_before, d.parameter_after, d.actor_email,
        d.created_at::text AS created_at
      FROM management_decisions d
      JOIN businesses b ON b.id = d.business_id
      WHERE d.business_id = ${ctx.brand.id} OR b.sector = ${ctx.brand.sector}
      ORDER BY d.sim_day DESC, d.id DESC
    `,
    sql`
      SELECT
        p.business_id, b.slug, b.brand_name, b.sector, p.sim_day,
        p.orders_count, p.net_revenue::float8 AS net_revenue,
        p.net_profit::float8 AS net_profit
      FROM daily_business_pnl p
      JOIN businesses b ON b.id = p.business_id
    `,
  ]);

  type PnlEntry = {
    business_id: number;
    slug: string;
    brand_name: string;
    sector: string;
    sim_day: number;
    orders_count: number;
    net_revenue: number;
    net_profit: number;
  };
  const allPnl = pnlRows as PnlEntry[];
  const avg = (arr: number[]) =>
    arr.length > 0
      ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 100) / 100
      : 0;

  return (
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
        p.sim_day > Math.max(0, d.sim_day - 5) &&
        p.sim_day <= d.sim_day
    );
    const tAfter = allPnl.filter(
      (p) =>
        p.business_id === d.business_id &&
        p.sim_day > d.sim_day &&
        p.sim_day <= d.sim_day + 5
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
          p.sim_day > Math.max(0, d.sim_day - 5) &&
          p.sim_day <= d.sim_day
      );
      const pAfter = allPnl.filter(
        (p) =>
          p.slug === peerSlug &&
          p.sim_day > d.sim_day &&
          p.sim_day <= d.sim_day + 5
      );
      const bRev = avg(pBefore.map((x) => x.net_revenue));
      const aRev = avg(pAfter.map((x) => x.net_revenue));
      return {
        slug: peerSlug,
        brand_name: pBefore[0]?.brand_name ?? pAfter[0]?.brand_name ?? peerSlug,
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
      spillovers,
    };
  });
}

export async function loadBrandAnalyticsExtras(ctx: BrandBaseContext) {
  const sql = getSql();
  const { brand } = ctx;

  const [shareRows, prodRows, channelRows, bankCohortRows, slaRows] =
    await Promise.all([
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
    ]);

  return {
    latestSectorSharePct:
      (shareRows[0] as { share_pct: number } | undefined)?.share_pct ?? null,
    productBreakdown: prodRows as Array<{
      sku: string;
      name: string;
      category: string;
      units_sold: number;
      gross_sales: number;
      cogs: number;
    }>,
    channelBreakdown: channelRows as Array<{
      channel: string;
      orders_count: number;
      revenue: number;
      avg_csat: number;
    }>,
    bankCohorts: bankCohortRows as Array<{
      risk_tier: string;
      loan_count: number;
      total_outstanding: number;
      avg_apy_pct: number;
      npl_count: number;
      npl_ratio_pct: number;
      written_off_count: number;
      total_recovered: number;
    }>,
    logisticsBreakdown: slaRows as Array<{
      sender_slug: string;
      total_parcels: number;
      late_parcels: number;
      avg_on_time_pct: number;
      avg_csat: number | null;
    }>,
  };
}

const EXCLUDED_TABLES = new Set([
  "users",
  "user_sessions",
  "schema_migrations",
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
