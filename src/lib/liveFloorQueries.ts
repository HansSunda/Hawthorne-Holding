import { getSql } from "@/lib/db";
import type { LiveEventRow, StockHealthItem } from "@/lib/brandQueries";
import type { BusinessSummary, HoldingClock } from "@/lib/types";

export interface LiveFloorEntity {
  brand: BusinessSummary;
  cumNetRevenue: number;
  cumNetProfit: number;
  totalVolume: number;
  events: LiveEventRow[];
  stockItems: StockHealthItem[];
}

export interface LiveFloorData {
  clock: HoldingClock | null;
  consolidatedCash: number;
  entities: LiveFloorEntity[];
}

export async function loadAllSubsidiariesLiveFloor(): Promise<LiveFloorData> {
  const sql = getSql();

  const [
    clockRows,
    bizRows,
    perfRows,
    commerceEventRows,
    shipmentRows,
    fleetRows,
    bankTxRows,
    bankRatioRows,
    fnbStockRows,
    clothingSizeRows,
    propTxRows,
    propSummaryRows,
  ] = await Promise.all([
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
      SELECT
        id, slug, brand_name, sector, sub_sector, tagline, status,
        current_sim_day,
        opening_cash::float8 AS opening_cash,
        cash_balance::float8 AS cash_balance,
        credit_limit::float8 AS credit_limit,
        is_auto_running
      FROM businesses
      ORDER BY id ASC
    `,
    sql`
      SELECT
        business_id,
        COALESCE(SUM(orders_count), 0)::int AS total_volume,
        COALESCE(SUM(net_revenue), 0)::float8 AS cum_net_revenue,
        COALESCE(SUM(net_profit), 0)::float8 AS cum_net_profit
      FROM daily_business_pnl
      GROUP BY business_id
    `,
    sql`
      WITH ranked_orders AS (
        SELECT
          o.id::int AS id,
          o.business_id,
          b.sector,
          o.sim_day,
          o.order_hour AS hour,
          COALESCE(c.full_name, 'Guest') AS actor,
          COALESCE(c.customer_segment, 'loyal') AS segment,
          o.total_paid::float8 AS amount,
          o.discount::float8 AS discount,
          o.satisfaction_score::float8 AS rating,
          ROW_NUMBER() OVER (
            PARTITION BY o.business_id
            ORDER BY o.sim_day DESC, o.id DESC
          ) AS rn
        FROM orders o
        JOIN businesses b ON b.id = o.business_id
        LEFT JOIN market_customers c ON c.id = o.customer_id
        WHERE b.sector IN ('coffee', 'restaurant', 'clothing')
      ),
      top_orders AS (
        SELECT * FROM ranked_orders WHERE rn <= 18
      )
      SELECT
        t.id,
        t.business_id,
        t.sector,
        t.sim_day,
        t.hour,
        t.actor,
        t.segment,
        t.amount,
        t.discount,
        t.rating,
        COALESCE(
          STRING_AGG(
            CASE
              WHEN t.sector = 'clothing' THEN p.name || ' (' || COALESCE(pv.size_label, 'Std') || ')'
              ELSE oi.quantity || '× ' || p.name
            END,
            ', '
          ),
          'Order'
        ) AS detail
      FROM top_orders t
      LEFT JOIN order_items oi ON oi.order_id = t.id
      LEFT JOIN products p ON p.id = oi.product_id
      LEFT JOIN product_variants pv ON pv.id = oi.variant_id
      GROUP BY
        t.id, t.business_id, t.sector, t.sim_day, t.hour,
        t.actor, t.segment, t.amount, t.discount, t.rating
      ORDER BY t.business_id ASC, t.sim_day DESC, t.id DESC
    `,
    sql`
      SELECT
        s.id::int AS id,
        s.courier_business_id,
        s.sim_day,
        s.dispatch_hour AS hour,
        s.is_intercompany,
        COALESCE(src.slug, 'ext-3pl') AS sender_slug,
        s.distance_km::float8 AS distance_km,
        s.shipping_fee::float8 AS shipping_fee,
        s.sla_target_min,
        s.actual_min,
        s.is_late
      FROM shipments s
      LEFT JOIN businesses src ON src.id = s.source_business_id
      ORDER BY s.sim_day DESC, s.id DESC
      LIMIT 18
    `,
    sql`
      SELECT
        business_id,
        active_drivers,
        max_deliveries_per_day,
        total_dispatched,
        on_time_rate_pct::float8 AS on_time_rate_pct
      FROM fleet_daily_capacity
      ORDER BY sim_day DESC
      LIMIT 1
    `,
    sql`
      SELECT
        t.id::int AS id,
        t.bank_business_id,
        t.sim_day,
        t.tx_type,
        t.is_intercompany,
        COALESCE(cp.slug, l.risk_tier, 'Treasury') AS actor,
        t.amount::float8 AS amount,
        COALESCE(t.memo, t.tx_type) AS detail
      FROM bank_daily_transactions t
      LEFT JOIN businesses cp ON cp.id = t.counterparty_business_id
      LEFT JOIN bank_loans l ON l.id = t.loan_id
      ORDER BY t.sim_day DESC, t.id DESC
      LIMIT 18
    `,
    sql`
      SELECT
        bank_business_id,
        total_deposits::float8 AS total_deposits,
        total_loans::float8 AS total_loans,
        nim_pct::float8 AS nim_pct,
        ldr_pct::float8 AS ldr_pct,
        npl_ratio_pct::float8 AS npl_ratio_pct
      FROM bank_daily_ratios
      ORDER BY sim_day DESC
      LIMIT 1
    `,
    sql`
      SELECT
        i.business_id,
        i.code,
        i.name,
        i.unit,
        i.par_level::float8 AS par_level,
        i.reorder_point::float8 AS reorder_point,
        COALESCE(SUM(l.qty_remaining), 0)::float8 AS qty_on_hand
      FROM ingredients i
      LEFT JOIN inventory_lots l ON l.ingredient_id = i.id AND l.qty_remaining > 0
      GROUP BY i.business_id, i.id, i.code, i.name, i.unit, i.par_level, i.reorder_point
      ORDER BY i.business_id ASC, i.id ASC
    `,
    sql`
      SELECT
        slug,
        size_label,
        COALESCE(SUM(qty_on_hand), 0)::int AS qty_on_hand
      FROM v_clothing_size_performance
      GROUP BY slug, size_label
    `,
    sql`
      SELECT
        rt.id::int AS id,
        rt.business_id,
        rt.sim_day,
        p.property_code,
        t.tenant_name,
        rt.amount_collected::float8 AS amount,
        rt.payment_status
      FROM property_rental_transactions rt
      JOIN properties p ON p.id = rt.property_id
      LEFT JOIN property_tenants t ON t.id = rt.tenant_id
      ORDER BY rt.sim_day DESC, rt.id DESC
      LIMIT 18
    `,
    sql`
      SELECT
        COALESCE(SUM(occupied_units), 0)::int AS occupied_units,
        COALESCE(SUM(total_units), 0)::int AS total_units,
        ROUND(COALESCE(AVG(occupancy_rate_pct), 0), 2)::float8 AS avg_occ_pct,
        ROUND(COALESCE(SUM(arrears_balance), 0), 2)::float8 AS total_arrears
      FROM v_property_portfolio_summary
    `,
  ]);

  const clock = (clockRows[0] as HoldingClock | undefined) ?? null;
  const businesses = bizRows as BusinessSummary[];
  const consolidatedCash = businesses.reduce((sum, b) => sum + b.cash_balance, 0);

  const perfMap = new Map<
    number,
    { total_volume: number; cum_net_revenue: number; cum_net_profit: number }
  >();
  for (const r of perfRows as Array<{
    business_id: number;
    total_volume: number;
    cum_net_revenue: number;
    cum_net_profit: number;
  }>) {
    perfMap.set(r.business_id, r);
  }

  const commerceEventsByBiz = new Map<number, LiveEventRow[]>();
  for (const r of commerceEventRows as Array<{
    id: number;
    business_id: number;
    sector: string;
    sim_day: number;
    hour: number;
    actor: string;
    segment: string;
    amount: number;
    discount: number;
    rating: number | null;
    detail: string;
  }>) {
    const prefix = r.sector === "clothing" ? "APP" : "ORD";
    const list = commerceEventsByBiz.get(r.business_id) ?? [];
    list.push({
      id: r.id,
      sim_day: r.sim_day,
      hour: r.hour,
      label: `${prefix}-D${String(r.sim_day).padStart(3, "0")}-${String(r.id).padStart(4, "0")}`,
      actor: r.actor,
      segment: r.segment,
      detail: r.detail,
      amount: r.amount,
      discount: r.discount,
      rating: r.rating,
      is_alert: false,
    });
    commerceEventsByBiz.set(r.business_id, list);
  }

  const fnbStockByBiz = new Map<number, StockHealthItem[]>();
  for (const r of fnbStockRows as Array<{
    business_id: number;
    code: string;
    name: string;
    unit: string;
    par_level: number;
    reorder_point: number;
    qty_on_hand: number;
  }>) {
    const list = fnbStockByBiz.get(r.business_id) ?? [];
    list.push({
      code: r.code,
      name: r.name,
      unit: r.unit,
      qty_on_hand: r.qty_on_hand,
      par_level: r.par_level,
      reorder_point: r.reorder_point,
      is_low: r.qty_on_hand <= r.reorder_point,
    });
    fnbStockByBiz.set(r.business_id, list);
  }

  const clothingSizeBySlug = new Map<string, Map<string, number>>();
  for (const r of clothingSizeRows as Array<{
    slug: string;
    size_label: string;
    qty_on_hand: number;
  }>) {
    const sizeMap = clothingSizeBySlug.get(r.slug) ?? new Map<string, number>();
    sizeMap.set(r.size_label, r.qty_on_hand);
    clothingSizeBySlug.set(r.slug, sizeMap);
  }

  const latestFleet = (fleetRows[0] as
    | {
        business_id: number;
        active_drivers: number;
        max_deliveries_per_day: number;
        total_dispatched: number;
        on_time_rate_pct: number;
      }
    | undefined) ?? {
    business_id: 0,
    active_drivers: 15,
    max_deliveries_per_day: 330,
    total_dispatched: 0,
    on_time_rate_pct: 96,
  };

  const logisticsEvents: LiveEventRow[] = (
    shipmentRows as Array<{
      id: number;
      sim_day: number;
      hour: number;
      is_intercompany: boolean;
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
    segment: r.is_intercompany ? "loyal" : "craft_enthusiast",
    detail: `${r.is_intercompany ? "Internal" : "3PL"} ${r.distance_km}km (${r.actual_min}m / ${r.sla_target_min}m)`,
    amount: r.shipping_fee,
    discount: 0,
    rating: r.is_late ? 2.5 : 5.0,
    is_alert: r.is_late,
  }));

  const latestBankRatio = (bankRatioRows[0] as
    | {
        bank_business_id: number;
        total_deposits: number;
        total_loans: number;
        nim_pct: number;
        ldr_pct: number;
        npl_ratio_pct: number;
      }
    | undefined) ?? {
    bank_business_id: 0,
    total_deposits: 0,
    total_loans: 0,
    nim_pct: 0,
    ldr_pct: 0,
    npl_ratio_pct: 0,
  };

  const bankEvents: LiveEventRow[] = (
    bankTxRows as Array<{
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
    segment:
      r.tx_type === "loan_loss_provision"
        ? "at_risk"
        : r.is_intercompany
        ? "loyal"
        : "sme_owner",
    detail: r.detail,
    amount: r.amount,
    discount: 0,
    rating: null,
    is_alert: r.tx_type === "loan_loss_provision",
  }));

  const propSummary = (propSummaryRows[0] as
    | {
        occupied_units: number;
        total_units: number;
        avg_occ_pct: number;
        total_arrears: number;
      }
    | undefined) ?? {
    occupied_units: 0,
    total_units: 0,
    avg_occ_pct: 0,
    total_arrears: 0,
  };

  const propEvents: LiveEventRow[] = (
    propTxRows as Array<{
      id: number;
      sim_day: number;
      property_code: string;
      tenant_name: string | null;
      amount: number;
      payment_status: string;
    }>
  ).map((r, idx) => ({
    id: r.id,
    sim_day: r.sim_day,
    hour: 8 + (idx % 10),
    label: `PRP-D${String(r.sim_day).padStart(3, "0")}-${String(r.id).padStart(4, "0")}`,
    actor: r.tenant_name ?? r.property_code,
    segment: r.payment_status === "overdue" ? "at_risk" : "premium_lounge",
    detail: `${r.property_code} · Rent Settlement`,
    amount: r.amount,
    discount: 0,
    rating: r.payment_status === "paid" ? 5.0 : 3.2,
    is_alert: r.payment_status === "overdue",
  }));

  const entities: LiveFloorEntity[] = businesses.map((brand) => {
    const perf = perfMap.get(brand.id);
    let events: LiveEventRow[] = [];
    let stockItems: StockHealthItem[] = [];

    if (brand.sector === "coffee" || brand.sector === "restaurant") {
      events = commerceEventsByBiz.get(brand.id) ?? [];
      stockItems = fnbStockByBiz.get(brand.id) ?? [];
    } else if (brand.sector === "clothing") {
      events = commerceEventsByBiz.get(brand.id) ?? [];
      const sizeMap = clothingSizeBySlug.get(brand.slug) ?? new Map<string, number>();
      stockItems = (["S", "M", "L", "XL"] as const).map((sz) => {
        const qty = sizeMap.get(sz) ?? 0;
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
    } else if (brand.sector === "logistics") {
      events = logisticsEvents;
      stockItems = [
        {
          code: "SLA",
          name: "On-Time SLA",
          unit: "%",
          qty_on_hand: latestFleet.on_time_rate_pct,
          par_level: 100,
          reorder_point: 90,
          is_low: latestFleet.on_time_rate_pct < 90,
        },
        {
          code: "FLEET",
          name: "Active Drivers",
          unit: "vans",
          qty_on_hand: latestFleet.active_drivers,
          par_level: 20,
          reorder_point: 10,
          is_low: latestFleet.active_drivers <= 10,
        },
        {
          code: "LOAD",
          name: "Daily Utilization",
          unit: "parcels",
          qty_on_hand: latestFleet.total_dispatched,
          par_level: latestFleet.max_deliveries_per_day,
          reorder_point: Math.round(latestFleet.max_deliveries_per_day * 0.9),
          is_low: false,
        },
      ];
    } else if (brand.sector === "real_estate") {
      events = propEvents;
      stockItems = [
        {
          code: "OCC",
          name: "Portfolio Occupancy",
          unit: "%",
          qty_on_hand: propSummary.avg_occ_pct,
          par_level: 100,
          reorder_point: 80,
          is_low: propSummary.avg_occ_pct < 80,
        },
        {
          code: "UNITS",
          name: "Leased Units",
          unit: "units",
          qty_on_hand: propSummary.occupied_units,
          par_level: Math.max(1, propSummary.total_units),
          reorder_point: Math.round(propSummary.total_units * 0.75),
          is_low: propSummary.occupied_units < propSummary.total_units * 0.75,
        },
        {
          code: "ARR",
          name: "Tenant Arrears",
          unit: "$",
          qty_on_hand: propSummary.total_arrears,
          par_level: 15000,
          reorder_point: 5000,
          is_low: propSummary.total_arrears > 5000,
        },
      ];
    } else {
      events = bankEvents;
      stockItems = [
        {
          code: "LDR",
          name: "Loan-to-Deposit",
          unit: "%",
          qty_on_hand: latestBankRatio.ldr_pct,
          par_level: 100,
          reorder_point: 85,
          is_low: latestBankRatio.ldr_pct > 85,
        },
        {
          code: "NIM",
          name: "Net Interest Margin",
          unit: "%",
          qty_on_hand: latestBankRatio.nim_pct,
          par_level: 10,
          reorder_point: 2,
          is_low: latestBankRatio.nim_pct < 2,
        },
        {
          code: "NPL",
          name: "Non-Performing Loans",
          unit: "%",
          qty_on_hand: latestBankRatio.npl_ratio_pct,
          par_level: 15,
          reorder_point: 5,
          is_low: latestBankRatio.npl_ratio_pct > 5,
        },
      ];
    }

    return {
      brand,
      cumNetRevenue: perf?.cum_net_revenue ?? 0,
      cumNetProfit: perf?.cum_net_profit ?? 0,
      totalVolume: perf?.total_volume ?? 0,
      events,
      stockItems,
    };
  });

  return {
    clock,
    consolidatedCash,
    entities,
  };
}
