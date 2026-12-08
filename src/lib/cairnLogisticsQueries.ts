import { getSql } from "@/lib/db";
import type { BrandBaseContext } from "@/lib/brandQueries";
import { loadEvaluatedDecisions, type DecisionEvaluation } from "@/lib/decisionEval";

export interface CairnSenderScorecardRow {
  sender_key: string;
  sender_name: string;
  sender_type: "Inter-Company" | "External 3PL";
  industry_or_sector: string;
  contract_sla_target_pct: number;
  account_status: string;
  total_shipments: number;
  delivered_shipments: number;
  failed_shipments: number;
  late_shipments: number;
  on_time_pct: number;
  avg_delivery_min: number;
  avg_sla_target_min: number;
  avg_delay_when_late_min: number;
  total_revenue: number;
  total_direct_cost: number;
  direct_margin: number;
  rev_per_shipment: number;
  first_day: number;
  last_day: number;
  active_days: number;
  avg_daily_volume: number;
  avg_sender_csat: number | null;
  sla_tier: string;
  sender_segment: string;
}

export interface CairnShipperCohortRow {
  cohort_week: number;
  cohort_size: number;
  week_offset: number;
  active_senders: number;
  retention_rate_pct: number;
  cohort_revenue: number;
}

export interface CairnLatencyStatsRow {
  dimension_type: "overall" | "service_type" | "route_zone";
  dimension_label: string;
  shipment_count: number;
  valid_duration_count: number;
  excluded_invalid_count: number;
  late_count: number;
  late_pct: number;
  on_time_pct: number;
  avg_sla_target_min: number;
  avg_duration_min: number;
  p50_duration_min: number;
  p90_duration_min: number;
  p95_duration_min: number;
  avg_delay_when_late_min: number;
}

export interface CairnDailyCorrRow {
  sim_day: number;
  sim_date: string;
  is_weekend: boolean;
  total_shipments: number;
  ic_shipments: number;
  ext_3pl_shipments: number;
  active_drivers: number;
  max_deliveries_per_day: number;
  utilization_pct: number;
  late_shipments: number;
  on_time_pct: number;
  avg_delivery_min: number;
  avg_delay_when_late_min: number;
  shipping_revenue: number;
  fuel_cost: number;
  driver_cost: number;
  direct_margin: number;
}

export interface CairnChannelEconRow {
  channel_type: string;
  shipment_count: number;
  volume_share_pct: number;
  total_revenue: number;
  rev_per_shipment: number;
  total_fuel_cost: number;
  total_driver_cost: number;
  direct_cost_per_shipment: number;
  direct_margin: number;
  direct_margin_pct: number;
  on_time_pct: number;
  avg_delivery_min: number;
  avg_distance_km: number;
  avg_delay_when_late_min: number;
}

export interface CairnFleetMonthRow {
  month_idx: number;
  days_in_month: number;
  total_shipments: number;
  total_capacity: number;
  utilization_pct: number;
  idle_capacity: number;
  avg_active_drivers: number;
  shipments_per_driver_day: number;
  fuel_cost: number;
  fuel_cost_per_shipment: number;
  driver_cost: number;
  maint_events: number;
  maint_downtime_hrs: number;
  maint_cost: number;
  shipping_revenue: number;
  on_time_pct: number;
}

export interface CairnRoutePerfRow {
  route_code: string;
  zone_name: string;
  avg_distance_km: number;
  congestion_factor: number;
  base_sla_min: number;
  shipment_count: number;
  late_count: number;
  on_time_rate_pct: number;
  avg_actual_min: number;
  total_shipping_revenue: number;
  total_route_cost: number;
  route_margin: number;
}

export interface CairnMaintenanceRow {
  id: number;
  sim_day: number;
  vehicle_code: string;
  maintenance_type: string;
  downtime_hours: number;
  cost: number;
  status: string;
}

export interface CairnHourlyRow {
  dispatch_hour: number;
  day_type: "Weekday" | "Weekend";
  parcels: number;
  revenue: number;
  late_parcels: number;
}

export interface CairnBandRow {
  band_order: number;
  label: string;
  count: number;
  pct: number;
}

export interface CairnLogisticsDataset {
  senderScorecard: CairnSenderScorecardRow[];
  shipperCohorts: CairnShipperCohortRow[];
  latencyStats: CairnLatencyStatsRow[];
  dailyCorr: CairnDailyCorrRow[];
  channelEcon: CairnChannelEconRow[];
  fleetMonthly: CairnFleetMonthRow[];
  routePerf: CairnRoutePerfRow[];
  maintenanceRecent: CairnMaintenanceRow[];
  maintenanceTotals: {
    events: number;
    downtime_hrs: number;
    total_cost: number;
  };
  hourlyDispatch: CairnHourlyRow[];
  durationBands: CairnBandRow[];
  latenessBands: CairnBandRow[];
  statusBreakdown: Array<{ status: string; count: number }>;
  icRevByDay: Array<{ sim_day: number; intercompany_revenue: number }>;
  decisions: DecisionEvaluation[];
}

export async function loadCairnLogisticsDataset(
  ctx: BrandBaseContext
): Promise<CairnLogisticsDataset> {
  const sql = getSql();
  const cairnId = ctx.brand.id;

  const [
    scorecardRows,
    cohortRows,
    latencyRows,
    dailyCorrRows,
    channelEconRows,
    fleetMonthRows,
    routeRows,
    maintRecentRows,
    maintTotRows,
    hourlyRows,
    durationBandRows,
    latenessBandRows,
    statusRows,
    icRevRows,
    decisions,
  ] = await Promise.all([
    sql`
      SELECT
        sender_key, sender_name, sender_type, industry_or_sector,
        contract_sla_target_pct::float8 AS contract_sla_target_pct,
        account_status, total_shipments, delivered_shipments,
        failed_shipments, late_shipments,
        on_time_pct::float8 AS on_time_pct,
        avg_delivery_min::float8 AS avg_delivery_min,
        avg_sla_target_min::float8 AS avg_sla_target_min,
        avg_delay_when_late_min::float8 AS avg_delay_when_late_min,
        total_revenue::float8 AS total_revenue,
        total_direct_cost::float8 AS total_direct_cost,
        direct_margin::float8 AS direct_margin,
        rev_per_shipment::float8 AS rev_per_shipment,
        first_day, last_day, active_days,
        avg_daily_volume::float8 AS avg_daily_volume,
        avg_sender_csat::float8 AS avg_sender_csat,
        sla_tier, sender_segment
      FROM v_cairn_sender_scorecard
      ORDER BY total_shipments DESC
    `,
    sql`
      SELECT
        cohort_week, cohort_size, week_offset, active_senders,
        retention_rate_pct::float8 AS retention_rate_pct,
        cohort_revenue::float8 AS cohort_revenue
      FROM v_cairn_shipper_cohort_retention
      ORDER BY cohort_week, week_offset
    `,
    sql`
      SELECT
        dimension_type, dimension_label, shipment_count,
        valid_duration_count, excluded_invalid_count, late_count,
        late_pct::float8 AS late_pct,
        on_time_pct::float8 AS on_time_pct,
        avg_sla_target_min::float8 AS avg_sla_target_min,
        avg_duration_min::float8 AS avg_duration_min,
        p50_duration_min::float8 AS p50_duration_min,
        p90_duration_min::float8 AS p90_duration_min,
        p95_duration_min::float8 AS p95_duration_min,
        avg_delay_when_late_min::float8 AS avg_delay_when_late_min
      FROM v_cairn_delivery_latency_stats
      ORDER BY dimension_type, shipment_count DESC
    `,
    sql`
      SELECT
        sim_day, sim_date, is_weekend,
        total_shipments, ic_shipments, ext_3pl_shipments,
        active_drivers, max_deliveries_per_day,
        utilization_pct::float8 AS utilization_pct,
        late_shipments,
        on_time_pct::float8 AS on_time_pct,
        avg_delivery_min::float8 AS avg_delivery_min,
        avg_delay_when_late_min::float8 AS avg_delay_when_late_min,
        shipping_revenue::float8 AS shipping_revenue,
        fuel_cost::float8 AS fuel_cost,
        driver_cost::float8 AS driver_cost,
        direct_margin::float8 AS direct_margin
      FROM v_cairn_sla_volume_correlation
      ORDER BY sim_day ASC
    `,
    sql`
      SELECT
        channel_type, shipment_count,
        volume_share_pct::float8 AS volume_share_pct,
        total_revenue::float8 AS total_revenue,
        rev_per_shipment::float8 AS rev_per_shipment,
        total_fuel_cost::float8 AS total_fuel_cost,
        total_driver_cost::float8 AS total_driver_cost,
        direct_cost_per_shipment::float8 AS direct_cost_per_shipment,
        direct_margin::float8 AS direct_margin,
        direct_margin_pct::float8 AS direct_margin_pct,
        on_time_pct::float8 AS on_time_pct,
        avg_delivery_min::float8 AS avg_delivery_min,
        avg_distance_km::float8 AS avg_distance_km,
        avg_delay_when_late_min::float8 AS avg_delay_when_late_min
      FROM v_cairn_3pl_vs_internal_econ
      ORDER BY shipment_count DESC
    `,
    sql`
      SELECT
        month_idx, days_in_month, total_shipments, total_capacity,
        utilization_pct::float8 AS utilization_pct,
        idle_capacity,
        avg_active_drivers::float8 AS avg_active_drivers,
        shipments_per_driver_day::float8 AS shipments_per_driver_day,
        fuel_cost::float8 AS fuel_cost,
        fuel_cost_per_shipment::float8 AS fuel_cost_per_shipment,
        driver_cost::float8 AS driver_cost,
        maint_events,
        maint_downtime_hrs::float8 AS maint_downtime_hrs,
        maint_cost::float8 AS maint_cost,
        shipping_revenue::float8 AS shipping_revenue,
        on_time_pct::float8 AS on_time_pct
      FROM v_cairn_fleet_unit_economics
      ORDER BY month_idx ASC
    `,
    sql`
      SELECT
        route_code, zone_name,
        avg_distance_km::float8 AS avg_distance_km,
        congestion_factor::float8 AS congestion_factor,
        base_sla_min, shipment_count, late_count,
        on_time_rate_pct::float8 AS on_time_rate_pct,
        avg_actual_min::float8 AS avg_actual_min,
        total_shipping_revenue::float8 AS total_shipping_revenue,
        total_route_cost::float8 AS total_route_cost,
        route_margin::float8 AS route_margin
      FROM v_logistics_route_contract_perf
      WHERE business_id = ${cairnId}
      ORDER BY route_code
    `,
    sql`
      SELECT
        id::int AS id, sim_day, vehicle_code, maintenance_type,
        downtime_hours::float8 AS downtime_hours,
        cost::float8 AS cost,
        status
      FROM fleet_maintenance_events
      WHERE business_id = ${cairnId}
      ORDER BY sim_day DESC, id DESC
      LIMIT 25
    `,
    sql`
      SELECT
        COUNT(*)::int AS events,
        ROUND(COALESCE(SUM(downtime_hours), 0)::numeric, 1)::float8 AS downtime_hrs,
        ROUND(COALESCE(SUM(cost), 0)::numeric, 2)::float8 AS total_cost
      FROM fleet_maintenance_events
      WHERE business_id = ${cairnId}
    `,
    sql`
      SELECT
        s.dispatch_hour,
        CASE WHEN COALESCE(d.is_weekend, false) THEN 'Weekend' ELSE 'Weekday' END AS day_type,
        COUNT(*)::int AS parcels,
        ROUND(COALESCE(SUM(s.shipping_fee), 0)::numeric, 2)::float8 AS revenue,
        SUM(CASE WHEN s.is_late THEN 1 ELSE 0 END)::int AS late_parcels
      FROM shipments s
      LEFT JOIN dim_date d ON d.sim_day = s.sim_day
      WHERE s.courier_business_id = ${cairnId}
      GROUP BY 1, 2
      ORDER BY 1
    `,
    sql`
      WITH tot AS (SELECT COUNT(*)::numeric AS n FROM shipments WHERE courier_business_id = ${cairnId}),
      b AS (
        SELECT
          CASE
            WHEN actual_min < 25 THEN 1
            WHEN actual_min < 40 THEN 2
            WHEN actual_min < 60 THEN 3
            WHEN actual_min < 90 THEN 4
            WHEN actual_min < 120 THEN 5
            ELSE 6
          END AS band_order,
          CASE
            WHEN actual_min < 25 THEN '< 25 min'
            WHEN actual_min < 40 THEN '25–39 min'
            WHEN actual_min < 60 THEN '40–59 min'
            WHEN actual_min < 90 THEN '60–89 min'
            WHEN actual_min < 120 THEN '90–119 min'
            ELSE '120+ min'
          END AS label
        FROM shipments
        WHERE courier_business_id = ${cairnId}
      )
      SELECT
        b.band_order,
        b.label,
        COUNT(*)::int AS count,
        ROUND(COALESCE(100.0 * COUNT(*) / NULLIF(t.n, 0), 0)::numeric, 2)::float8 AS pct
      FROM b CROSS JOIN tot t
      GROUP BY b.band_order, b.label, t.n
      ORDER BY b.band_order
    `,
    sql`
      WITH tot AS (SELECT COUNT(*)::numeric AS n FROM shipments WHERE courier_business_id = ${cairnId}),
      b AS (
        SELECT
          CASE
            WHEN NOT is_late OR actual_min <= sla_target_min THEN 1
            WHEN (actual_min - sla_target_min) <= 10 THEN 2
            WHEN (actual_min - sla_target_min) <= 20 THEN 3
            WHEN (actual_min - sla_target_min) <= 30 THEN 4
            ELSE 5
          END AS band_order,
          CASE
            WHEN NOT is_late OR actual_min <= sla_target_min THEN 'On Time (0m delay)'
            WHEN (actual_min - sla_target_min) <= 10 THEN '1–10 min late'
            WHEN (actual_min - sla_target_min) <= 20 THEN '11–20 min late'
            WHEN (actual_min - sla_target_min) <= 30 THEN '21–30 min late'
            ELSE '30+ min late'
          END AS label
        FROM shipments
        WHERE courier_business_id = ${cairnId}
      )
      SELECT
        b.band_order,
        b.label,
        COUNT(*)::int AS count,
        ROUND(COALESCE(100.0 * COUNT(*) / NULLIF(t.n, 0), 0)::numeric, 2)::float8 AS pct
      FROM b CROSS JOIN tot t
      GROUP BY b.band_order, b.label, t.n
      ORDER BY b.band_order
    `,
    sql`
      SELECT status, COUNT(*)::int AS count
      FROM shipments
      WHERE courier_business_id = ${cairnId}
      GROUP BY status
      ORDER BY count DESC
    `,
    sql`
      SELECT sim_day, intercompany_revenue::float8 AS intercompany_revenue
      FROM daily_business_pnl
      WHERE business_id = ${cairnId}
      ORDER BY sim_day ASC
    `,
    loadEvaluatedDecisions({ businessId: cairnId }),
  ]);

  const maintTot = (maintTotRows[0] as CairnLogisticsDataset["maintenanceTotals"] | undefined) ?? {
    events: 0,
    downtime_hrs: 0,
    total_cost: 0,
  };

  return {
    senderScorecard: scorecardRows as CairnSenderScorecardRow[],
    shipperCohorts: cohortRows as CairnShipperCohortRow[],
    latencyStats: latencyRows as CairnLatencyStatsRow[],
    dailyCorr: dailyCorrRows as CairnDailyCorrRow[],
    channelEcon: channelEconRows as CairnChannelEconRow[],
    fleetMonthly: fleetMonthRows as CairnFleetMonthRow[],
    routePerf: routeRows as CairnRoutePerfRow[],
    maintenanceRecent: maintRecentRows as CairnMaintenanceRow[],
    maintenanceTotals: maintTot,
    hourlyDispatch: hourlyRows as CairnHourlyRow[],
    durationBands: durationBandRows as CairnBandRow[],
    latenessBands: latenessBandRows as CairnBandRow[],
    statusBreakdown: statusRows as Array<{ status: string; count: number }>,
    icRevByDay: icRevRows as Array<{ sim_day: number; intercompany_revenue: number }>,
    decisions,
  };
}
