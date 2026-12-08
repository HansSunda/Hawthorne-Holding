import { getSql } from "@/lib/db";

export interface SectorAuditMetrics {
  before_avg_gross_profit: number;
  after_avg_gross_profit: number;
  before_avg_aov: number;
  after_avg_aov: number;
  // Banking (Sterling & Vale)
  before_avg_nii?: number;
  after_avg_nii?: number;
  before_avg_fee_income?: number;
  after_avg_fee_income?: number;
  before_avg_npl_pct?: number;
  after_avg_npl_pct?: number;
  // Logistics (Cairn Courier)
  before_avg_on_time_pct?: number;
  after_avg_on_time_pct?: number;
  before_avg_util_pct?: number;
  after_avg_util_pct?: number;
  before_avg_delivery_cost?: number;
  after_avg_delivery_cost?: number;
  // Real Estate (Hawthorne Properties Group)
  before_avg_occupancy_pct?: number;
  after_avg_occupancy_pct?: number;
  before_avg_noi?: number;
  after_avg_noi?: number;
  before_avg_rental_rev?: number;
  after_avg_rental_rev?: number;
  before_avg_prop_opex?: number;
  after_avg_prop_opex?: number;
  before_avg_ocf?: number;
  after_avg_ocf?: number;
}

export interface DecisionEvaluation {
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
  before_days: number;
  after_days: number;
  before_avg_rev: number;
  after_avg_rev: number;
  before_avg_profit: number;
  after_avg_profit: number;
  before_avg_orders: number;
  after_avg_orders: number;
  before_avg_waste: number;
  after_avg_waste: number;
  sector_metrics: SectorAuditMetrics;
  spillovers: Array<{
    slug: string;
    brand_name: string;
    before_avg_rev: number;
    after_avg_rev: number;
    delta_pct: number;
  }>;
}

function roundAvg(arr: number[]): number {
  if (arr.length === 0) return 0;
  return Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 100) / 100;
}

export async function loadEvaluatedDecisions(filter?: {
  businessId?: number;
  sector?: string;
}): Promise<DecisionEvaluation[]> {
  const sql = getSql();

  const decRows = filter?.sector
    ? await sql`
        SELECT
          d.id::int AS id, d.business_id, b.slug, b.brand_name, b.sector,
          d.sim_day, d.decision_type, d.title, d.description,
          d.parameter_before, d.parameter_after, d.actor_email,
          d.created_at::text AS created_at
        FROM management_decisions d
        JOIN businesses b ON b.id = d.business_id
        WHERE b.sector = ${filter.sector}
        ORDER BY d.sim_day DESC, d.id DESC
      `
    : filter?.businessId
      ? await sql`
          SELECT
            d.id::int AS id, d.business_id, b.slug, b.brand_name, b.sector,
            d.sim_day, d.decision_type, d.title, d.description,
            d.parameter_before, d.parameter_after, d.actor_email,
            d.created_at::text AS created_at
          FROM management_decisions d
          JOIN businesses b ON b.id = d.business_id
          WHERE d.business_id = ${filter.businessId}
          ORDER BY d.sim_day DESC, d.id DESC
        `
      : await sql`
          SELECT
            d.id::int AS id, d.business_id, b.slug, b.brand_name, b.sector,
            d.sim_day, d.decision_type, d.title, d.description,
            d.parameter_before, d.parameter_after, d.actor_email,
            d.created_at::text AS created_at
          FROM management_decisions d
          JOIN businesses b ON b.id = d.business_id
          ORDER BY d.sim_day DESC, d.id DESC
        `;

  const decisions = decRows as Array<{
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
  }>;

  if (decisions.length === 0) {
    return [];
  }

  const hasBanking = decisions.some((d) => d.sector === "banking");
  const hasLogistics = decisions.some((d) => d.sector === "logistics");
  const hasRealEstate = decisions.some((d) => d.sector === "real_estate");

  const [pnlRows, bankRatioRows, bankTxRows, fleetRows, shipCostRows, propMetricsRows, propBsRows] =
    await Promise.all([
      sql`
        SELECT
          p.business_id,
          b.slug,
          b.brand_name,
          b.sector,
          p.sim_day,
          p.orders_count,
          p.net_revenue::float8 AS net_revenue,
          p.cogs::float8 AS cogs,
          COALESCE(p.waste_and_returns_cost, 0)::float8 AS waste_and_returns_cost,
          p.net_profit::float8 AS net_profit
        FROM daily_business_pnl p
        JOIN businesses b ON b.id = p.business_id
      `,
      hasBanking
        ? sql`
            SELECT
              sim_day,
              npl_ratio_pct::float8 AS npl_ratio_pct
            FROM bank_daily_ratios
          `
        : Promise.resolve([]),
      hasBanking
        ? sql`
            SELECT
              sim_day,
              COALESCE(SUM(CASE WHEN tx_type = 'loan_interest_income' THEN amount WHEN tx_type = 'deposit_interest_expense' THEN -amount ELSE 0 END), 0)::float8 AS nii,
              COALESCE(SUM(CASE WHEN tx_type IN ('mdr_fee_income', 'origination_fee_income') THEN amount ELSE 0 END), 0)::float8 AS fee_income
            FROM bank_daily_transactions
            GROUP BY sim_day
          `
        : Promise.resolve([]),
      hasLogistics
        ? sql`
            SELECT
              sim_day,
              on_time_rate_pct::float8 AS on_time_rate_pct,
              CASE
                WHEN max_deliveries_per_day > 0
                  THEN ROUND(((100.0 * total_dispatched) / max_deliveries_per_day)::numeric, 2)::float8
                ELSE 0
              END AS util_pct
            FROM fleet_daily_capacity
          `
        : Promise.resolve([]),
      hasLogistics
        ? sql`
            SELECT
              sim_day,
              COALESCE(SUM(driver_cost + fuel_cost), 0)::float8 AS delivery_cost
            FROM shipments
            GROUP BY sim_day
          `
        : Promise.resolve([]),
      hasRealEstate
        ? sql`
            SELECT
              sim_day,
              ROUND(AVG(occupancy_rate_pct), 2)::float8 AS occupancy_rate_pct,
              ROUND(SUM(rental_revenue + service_and_parking_revenue), 2)::float8 AS rental_rev,
              ROUND(SUM(operating_expenses + maintenance_cost), 2)::float8 AS prop_opex,
              ROUND(SUM(noi), 2)::float8 AS noi
            FROM property_daily_metrics
            GROUP BY sim_day
          `
        : Promise.resolve([]),
      hasRealEstate
        ? sql`
            SELECT
              sim_day,
              operating_cash_flow::float8 AS ocf
            FROM property_balance_sheet_daily
          `
        : Promise.resolve([]),
    ]);

  type PnlEntry = {
    business_id: number;
    slug: string;
    brand_name: string;
    sector: string;
    sim_day: number;
    orders_count: number;
    net_revenue: number;
    cogs: number;
    waste_and_returns_cost: number;
    net_profit: number;
  };
  const allPnl = pnlRows as PnlEntry[];

  const bankRatioByDay = new Map<number, number>();
  for (const r of bankRatioRows as Array<{ sim_day: number; npl_ratio_pct: number }>) {
    bankRatioByDay.set(r.sim_day, r.npl_ratio_pct);
  }
  const bankTxByDay = new Map<number, { nii: number; fee_income: number }>();
  for (const r of bankTxRows as Array<{ sim_day: number; nii: number; fee_income: number }>) {
    bankTxByDay.set(r.sim_day, { nii: r.nii, fee_income: r.fee_income });
  }
  const fleetByDay = new Map<number, { on_time_rate_pct: number; util_pct: number }>();
  for (const r of fleetRows as Array<{ sim_day: number; on_time_rate_pct: number; util_pct: number }>) {
    fleetByDay.set(r.sim_day, {
      on_time_rate_pct: r.on_time_rate_pct,
      util_pct: r.util_pct,
    });
  }
  const shipCostByDay = new Map<number, number>();
  for (const r of shipCostRows as Array<{ sim_day: number; delivery_cost: number }>) {
    shipCostByDay.set(r.sim_day, r.delivery_cost);
  }
  const propMetricsByDay = new Map<
    number,
    { occupancy_rate_pct: number; rental_rev: number; prop_opex: number; noi: number }
  >();
  for (const r of propMetricsRows as Array<{
    sim_day: number;
    occupancy_rate_pct: number;
    rental_rev: number;
    prop_opex: number;
    noi: number;
  }>) {
    propMetricsByDay.set(r.sim_day, r);
  }
  const propOcfByDay = new Map<number, number>();
  for (const r of propBsRows as Array<{ sim_day: number; ocf: number }>) {
    propOcfByDay.set(r.sim_day, r.ocf);
  }

  return decisions.map((d) => {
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
      const bRev = roundAvg(pBefore.map((x) => x.net_revenue));
      const aRev = roundAvg(pAfter.map((x) => x.net_revenue));
      return {
        slug: peerSlug,
        brand_name: pBefore[0]?.brand_name ?? pAfter[0]?.brand_name ?? peerSlug,
        before_avg_rev: bRev,
        after_avg_rev: aRev,
        delta_pct:
          bRev > 0 ? Math.round(((aRev - bRev) / bRev) * 10000) / 100 : 0,
      };
    });

    const beforeRevTotal = tBefore.reduce((s, x) => s + x.net_revenue, 0);
    const beforeOrdTotal = tBefore.reduce((s, x) => s + x.orders_count, 0);
    const afterRevTotal = tAfter.reduce((s, x) => s + x.net_revenue, 0);
    const afterOrdTotal = tAfter.reduce((s, x) => s + x.orders_count, 0);

    const sectorMetrics: SectorAuditMetrics = {
      before_avg_gross_profit: roundAvg(
        tBefore.map((x) => x.net_revenue - x.cogs)
      ),
      after_avg_gross_profit: roundAvg(
        tAfter.map((x) => x.net_revenue - x.cogs)
      ),
      before_avg_aov:
        beforeOrdTotal > 0
          ? Math.round((beforeRevTotal / beforeOrdTotal) * 100) / 100
          : 0,
      after_avg_aov:
        afterOrdTotal > 0
          ? Math.round((afterRevTotal / afterOrdTotal) * 100) / 100
          : 0,
    };

    if (d.sector === "banking") {
      const bDays = tBefore.map((x) => x.sim_day);
      const aDays = tAfter.map((x) => x.sim_day);
      sectorMetrics.before_avg_nii = roundAvg(
        bDays.map((day) => bankTxByDay.get(day)?.nii ?? 0)
      );
      sectorMetrics.after_avg_nii = roundAvg(
        aDays.map((day) => bankTxByDay.get(day)?.nii ?? 0)
      );
      sectorMetrics.before_avg_fee_income = roundAvg(
        bDays.map((day) => bankTxByDay.get(day)?.fee_income ?? 0)
      );
      sectorMetrics.after_avg_fee_income = roundAvg(
        aDays.map((day) => bankTxByDay.get(day)?.fee_income ?? 0)
      );
      sectorMetrics.before_avg_npl_pct = roundAvg(
        bDays.map((day) => bankRatioByDay.get(day) ?? 0)
      );
      sectorMetrics.after_avg_npl_pct = roundAvg(
        aDays.map((day) => bankRatioByDay.get(day) ?? 0)
      );
    }

    if (d.sector === "logistics") {
      const bDays = tBefore.map((x) => x.sim_day);
      const aDays = tAfter.map((x) => x.sim_day);
      sectorMetrics.before_avg_on_time_pct = roundAvg(
        bDays.map((day) => fleetByDay.get(day)?.on_time_rate_pct ?? 100)
      );
      sectorMetrics.after_avg_on_time_pct = roundAvg(
        aDays.map((day) => fleetByDay.get(day)?.on_time_rate_pct ?? 100)
      );
      sectorMetrics.before_avg_util_pct = roundAvg(
        bDays.map((day) => fleetByDay.get(day)?.util_pct ?? 0)
      );
      sectorMetrics.after_avg_util_pct = roundAvg(
        aDays.map((day) => fleetByDay.get(day)?.util_pct ?? 0)
      );
      sectorMetrics.before_avg_delivery_cost = roundAvg(
        bDays.map((day) => shipCostByDay.get(day) ?? 0)
      );
      sectorMetrics.after_avg_delivery_cost = roundAvg(
        aDays.map((day) => shipCostByDay.get(day) ?? 0)
      );
    }

    if (d.sector === "real_estate") {
      const bDays = tBefore.map((x) => x.sim_day);
      const aDays = tAfter.map((x) => x.sim_day);
      sectorMetrics.before_avg_occupancy_pct = roundAvg(
        bDays.map((day) => propMetricsByDay.get(day)?.occupancy_rate_pct ?? 0)
      );
      sectorMetrics.after_avg_occupancy_pct = roundAvg(
        aDays.map((day) => propMetricsByDay.get(day)?.occupancy_rate_pct ?? 0)
      );
      sectorMetrics.before_avg_rental_rev = roundAvg(
        bDays.map((day) => propMetricsByDay.get(day)?.rental_rev ?? 0)
      );
      sectorMetrics.after_avg_rental_rev = roundAvg(
        aDays.map((day) => propMetricsByDay.get(day)?.rental_rev ?? 0)
      );
      sectorMetrics.before_avg_prop_opex = roundAvg(
        bDays.map((day) => propMetricsByDay.get(day)?.prop_opex ?? 0)
      );
      sectorMetrics.after_avg_prop_opex = roundAvg(
        aDays.map((day) => propMetricsByDay.get(day)?.prop_opex ?? 0)
      );
      sectorMetrics.before_avg_noi = roundAvg(
        bDays.map((day) => propMetricsByDay.get(day)?.noi ?? 0)
      );
      sectorMetrics.after_avg_noi = roundAvg(
        aDays.map((day) => propMetricsByDay.get(day)?.noi ?? 0)
      );
      sectorMetrics.before_avg_ocf = roundAvg(
        bDays.map((day) => propOcfByDay.get(day) ?? 0)
      );
      sectorMetrics.after_avg_ocf = roundAvg(
        aDays.map((day) => propOcfByDay.get(day) ?? 0)
      );
    }

    return {
      ...d,
      before_days: tBefore.length,
      after_days: tAfter.length,
      before_avg_rev: roundAvg(tBefore.map((x) => x.net_revenue)),
      after_avg_rev: roundAvg(tAfter.map((x) => x.net_revenue)),
      before_avg_profit: roundAvg(tBefore.map((x) => x.net_profit)),
      after_avg_profit: roundAvg(tAfter.map((x) => x.net_profit)),
      before_avg_orders: roundAvg(tBefore.map((x) => x.orders_count)),
      after_avg_orders: roundAvg(tAfter.map((x) => x.orders_count)),
      before_avg_waste: roundAvg(tBefore.map((x) => x.waste_and_returns_cost)),
      after_avg_waste: roundAvg(tAfter.map((x) => x.waste_and_returns_cost)),
      sector_metrics: sectorMetrics,
      spillovers,
    };
  });
}
