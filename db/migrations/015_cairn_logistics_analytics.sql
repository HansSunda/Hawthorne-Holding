-- Cairn Courier Advanced Logistics Analytics: Schema Linkages & 6 Star Schema Views
-- Preserves all 111,634 existing shipments and zero accounting drift.

ALTER TABLE shipments
  ADD COLUMN IF NOT EXISTS contract_id INT REFERENCES logistics_contracts(id) ON DELETE SET NULL;

ALTER TABLE shipments
  ADD COLUMN IF NOT EXISTS route_id INT REFERENCES delivery_routes(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_shipments_contract_day
  ON shipments(contract_id, sim_day)
  WHERE contract_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_shipments_route_day
  ON shipments(route_id, sim_day)
  WHERE route_id IS NOT NULL;

-- Update route performance view to use direct route_id linkage seamlessly
CREATE OR REPLACE VIEW v_logistics_route_contract_perf AS
WITH route_slots AS (
  SELECT
    r.id,
    r.business_id,
    r.route_code,
    r.zone_name,
    r.avg_distance_km,
    r.congestion_factor,
    r.base_sla_min,
    (ROW_NUMBER() OVER (PARTITION BY r.business_id ORDER BY r.id) - 1)::BIGINT AS slot_idx,
    COUNT(*) OVER (PARTITION BY r.business_id)::BIGINT AS route_cnt
  FROM delivery_routes r
  WHERE r.is_active = true
)
SELECT
  rs.business_id,
  b.slug,
  rs.route_code,
  rs.zone_name,
  ROUND(rs.avg_distance_km::numeric, 2) AS avg_distance_km,
  ROUND(rs.congestion_factor::numeric, 3) AS congestion_factor,
  rs.base_sla_min,
  COUNT(sh.id)::INT AS shipment_count,
  COALESCE(SUM(CASE WHEN sh.is_late THEN 1 ELSE 0 END), 0)::INT AS late_count,
  ROUND(
    COALESCE(
      100.0 * SUM(CASE WHEN NOT sh.is_late THEN 1 ELSE 0 END) / NULLIF(COUNT(sh.id), 0),
      100.0
    )::numeric,
    2
  ) AS on_time_rate_pct,
  ROUND(COALESCE(AVG(sh.actual_min), rs.base_sla_min)::numeric, 2) AS avg_actual_min,
  ROUND(COALESCE(SUM(sh.shipping_fee), 0)::numeric, 2) AS total_shipping_revenue,
  ROUND(COALESCE(SUM(sh.driver_cost + sh.fuel_cost), 0)::numeric, 2) AS total_route_cost,
  ROUND(COALESCE(SUM(sh.shipping_fee - (sh.driver_cost + sh.fuel_cost)), 0)::numeric, 2) AS route_margin
FROM route_slots rs
JOIN businesses b ON b.id = rs.business_id
LEFT JOIN shipments sh
  ON sh.courier_business_id = rs.business_id
 AND (
   sh.route_id = rs.id
   OR (sh.route_id IS NULL AND MOD(sh.id, rs.route_cnt) = rs.slot_idx)
 )
GROUP BY
  rs.id, rs.business_id, b.slug, rs.route_code, rs.zone_name,
  rs.avg_distance_km, rs.congestion_factor, rs.base_sla_min
ORDER BY rs.route_code;

-- 1. Unified Sender Scorecard (Inter-Company Subsidiaries + External 3PL Contract Accounts)
CREATE OR REPLACE VIEW v_cairn_sender_scorecard AS
WITH bounds AS (
  SELECT COALESCE(MAX(sim_day), 0)::INT AS max_day FROM shipments
),
raw_agg AS (
  SELECT
    CASE
      WHEN sh.is_intercompany AND src.slug IS NOT NULL THEN 'ic:' || src.slug
      WHEN lc.contract_code IS NOT NULL THEN '3pl:' || lc.contract_code
      ELSE '3pl:UNASSIGNED'
    END AS sender_key,
    CASE
      WHEN sh.is_intercompany AND src.brand_name IS NOT NULL THEN src.brand_name
      WHEN lc.client_name IS NOT NULL THEN lc.client_name
      ELSE 'Spot External 3PL Shippers'
    END AS sender_name,
    CASE
      WHEN sh.is_intercompany THEN 'Inter-Company'
      ELSE 'External 3PL'
    END AS sender_type,
    CASE
      WHEN sh.is_intercompany THEN COALESCE(src.sector, 'internal')
      ELSE COALESCE(lc.industry, 'General Commercial 3PL')
    END AS industry_or_sector,
    COALESCE(lc.sla_target_pct, 92.00)::NUMERIC(5, 2) AS contract_sla_target_pct,
    COALESCE(lc.status, 'active') AS account_status,
    COUNT(*)::INT AS total_shipments,
    SUM(CASE WHEN sh.status = 'delivered' THEN 1 ELSE 0 END)::INT AS delivered_shipments,
    SUM(CASE WHEN sh.status = 'failed' THEN 1 ELSE 0 END)::INT AS failed_shipments,
    SUM(CASE WHEN sh.is_late THEN 1 ELSE 0 END)::INT AS late_shipments,
    ROUND(
      COALESCE(100.0 * AVG(CASE WHEN NOT sh.is_late THEN 1.0 ELSE 0.0 END), 100.0)::numeric,
      2
    ) AS on_time_pct,
    ROUND(COALESCE(AVG(sh.actual_min), 0)::numeric, 1) AS avg_delivery_min,
    ROUND(COALESCE(AVG(sh.sla_target_min), 0)::numeric, 1) AS avg_sla_target_min,
    ROUND(
      COALESCE(
        AVG(CASE WHEN sh.is_late THEN GREATEST(0, sh.actual_min - sh.sla_target_min) ELSE NULL END),
        0
      )::numeric,
      1
    ) AS avg_delay_when_late_min,
    ROUND(COALESCE(SUM(sh.shipping_fee), 0)::numeric, 2) AS total_revenue,
    ROUND(COALESCE(SUM(sh.driver_cost + sh.fuel_cost), 0)::numeric, 2) AS total_direct_cost,
    ROUND(COALESCE(SUM(sh.shipping_fee - (sh.driver_cost + sh.fuel_cost)), 0)::numeric, 2) AS direct_margin,
    ROUND(COALESCE(AVG(sh.shipping_fee), 0)::numeric, 2) AS rev_per_shipment,
    MIN(sh.sim_day)::INT AS first_day,
    MAX(sh.sim_day)::INT AS last_day,
    COUNT(DISTINCT sh.sim_day)::INT AS active_days,
    ROUND(AVG(o.satisfaction_score)::numeric, 2) AS avg_sender_csat
  FROM shipments sh
  LEFT JOIN businesses src ON src.id = sh.source_business_id
  LEFT JOIN logistics_contracts lc ON lc.id = sh.contract_id
  LEFT JOIN orders o ON o.id = sh.source_order_id
  GROUP BY 1, 2, 3, 4, 5, 6
)
SELECT
  r.sender_key,
  r.sender_name,
  r.sender_type,
  r.industry_or_sector,
  r.contract_sla_target_pct,
  r.account_status,
  r.total_shipments,
  r.delivered_shipments,
  r.failed_shipments,
  r.late_shipments,
  r.on_time_pct,
  r.avg_delivery_min,
  r.avg_sla_target_min,
  r.avg_delay_when_late_min,
  r.total_revenue,
  r.total_direct_cost,
  r.direct_margin,
  r.rev_per_shipment,
  r.first_day,
  r.last_day,
  r.active_days,
  ROUND((r.total_shipments::numeric / GREATEST(1, r.active_days)), 1) AS avg_daily_volume,
  r.avg_sender_csat,
  CASE
    WHEN r.on_time_pct >= 98.0 THEN 'Excellent'
    WHEN r.on_time_pct >= 95.0 THEN 'Good'
    WHEN r.on_time_pct >= 90.0 THEN 'Moderate'
    ELSE 'Poor'
  END AS sla_tier,
  CASE
    WHEN (b.max_day - r.last_day) > 14 OR r.account_status = 'paused' THEN 'At-Risk Account'
    WHEN r.first_day >= GREATEST(1, b.max_day - 45) THEN 'Recently Acquired'
    WHEN r.total_shipments >= 10000 THEN 'Enterprise Sender'
    WHEN r.total_shipments >= 3000 THEN 'High-Volume Sender'
    WHEN r.total_shipments >= 1000 THEN 'Growth Account'
    ELSE 'Regular Sender'
  END AS sender_segment
FROM raw_agg r
CROSS JOIN bounds b
ORDER BY r.total_shipments DESC;

-- 2. Weekly Repeat Shipper Cohort Retention Matrix (Distinct Sender Keys)
CREATE OR REPLACE VIEW v_cairn_shipper_cohort_retention AS
WITH ship_wk AS (
  SELECT
    CASE
      WHEN sh.is_intercompany AND src.slug IS NOT NULL THEN 'ic:' || src.slug
      WHEN lc.contract_code IS NOT NULL THEN '3pl:' || lc.contract_code
      ELSE '3pl:UNASSIGNED'
    END AS sender_key,
    (((sh.sim_day - 1) / 7) + 1)::INT AS act_week,
    sh.shipping_fee
  FROM shipments sh
  LEFT JOIN businesses src ON src.id = sh.source_business_id
  LEFT JOIN logistics_contracts lc ON lc.id = sh.contract_id
  WHERE sh.sim_day >= 1
),
first_seen AS (
  SELECT sender_key, MIN(act_week)::INT AS cohort_week
  FROM ship_wk
  GROUP BY sender_key
),
wk_bounds AS (
  SELECT MAX(act_week)::INT AS max_week FROM ship_wk
),
cohort_sizes AS (
  SELECT cohort_week, COUNT(*)::INT AS cohort_size
  FROM first_seen
  GROUP BY cohort_week
),
cohort_act AS (
  SELECT
    f.cohort_week,
    (sw.act_week - f.cohort_week)::INT AS week_offset,
    COUNT(DISTINCT sw.sender_key)::INT AS active_senders,
    ROUND(COALESCE(SUM(sw.shipping_fee), 0)::numeric, 2) AS cohort_revenue
  FROM ship_wk sw
  JOIN first_seen f ON f.sender_key = sw.sender_key
  WHERE (sw.act_week - f.cohort_week) BETWEEN 0 AND 12
  GROUP BY f.cohort_week, (sw.act_week - f.cohort_week)
)
SELECT
  cs.cohort_week,
  cs.cohort_size,
  gs.week_offset::INT AS week_offset,
  COALESCE(ca.active_senders, 0)::INT AS active_senders,
  ROUND(
    COALESCE(100.0 * COALESCE(ca.active_senders, 0) / NULLIF(cs.cohort_size, 0), 0)::numeric,
    1
  ) AS retention_rate_pct,
  COALESCE(ca.cohort_revenue, 0.00)::NUMERIC(14, 2) AS cohort_revenue
FROM cohort_sizes cs
CROSS JOIN wk_bounds wb
CROSS JOIN generate_series(0, 12) AS gs(week_offset)
LEFT JOIN cohort_act ca
  ON ca.cohort_week = cs.cohort_week
 AND ca.week_offset = gs.week_offset
WHERE (cs.cohort_week + gs.week_offset) <= wb.max_week
ORDER BY cs.cohort_week, gs.week_offset;

-- 3. Delivery Latency & SLA Breakdown (Overall, By Service Type, By Route Zone)
-- Explicitly separates actual delivery duration from lateness delay beyond SLA deadline.
CREATE OR REPLACE VIEW v_cairn_delivery_latency_stats AS
WITH base AS (
  SELECT
    sh.id,
    sh.actual_min,
    sh.sla_target_min,
    sh.is_late,
    (sh.actual_min > 0 AND sh.sla_target_min > 0) AS is_valid_ts,
    CASE
      WHEN NOT sh.is_intercompany THEN 'External 3PL Linehaul (90m SLA)'
      WHEN sh.sla_target_min <= 45 THEN 'F&B Express (35m SLA)'
      ELSE 'Apparel Standard (120m SLA)'
    END AS service_type,
    COALESCE(dr.zone_name, 'Unassigned Zone') AS route_zone
  FROM shipments sh
  LEFT JOIN delivery_routes dr ON dr.id = sh.route_id
),
unioned AS (
  SELECT 'overall'::TEXT AS dimension_type, 'All Cairn Courier Shipments'::TEXT AS dimension_label, * FROM base
  UNION ALL
  SELECT 'service_type'::TEXT AS dimension_type, service_type AS dimension_label, * FROM base
  UNION ALL
  SELECT 'route_zone'::TEXT AS dimension_type, route_zone AS dimension_label, * FROM base
)
SELECT
  dimension_type,
  dimension_label,
  COUNT(*)::INT AS shipment_count,
  SUM(CASE WHEN is_valid_ts THEN 1 ELSE 0 END)::INT AS valid_duration_count,
  SUM(CASE WHEN NOT is_valid_ts THEN 1 ELSE 0 END)::INT AS excluded_invalid_count,
  SUM(CASE WHEN is_late THEN 1 ELSE 0 END)::INT AS late_count,
  ROUND(COALESCE(100.0 * AVG(CASE WHEN is_late THEN 1.0 ELSE 0.0 END), 0)::numeric, 2) AS late_pct,
  ROUND(COALESCE(100.0 * AVG(CASE WHEN NOT is_late THEN 1.0 ELSE 0.0 END), 100.0)::numeric, 2) AS on_time_pct,
  ROUND(AVG(CASE WHEN is_valid_ts THEN sla_target_min END)::numeric, 1) AS avg_sla_target_min,
  ROUND(AVG(CASE WHEN is_valid_ts THEN actual_min END)::numeric, 1) AS avg_duration_min,
  ROUND((PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY CASE WHEN is_valid_ts THEN actual_min END))::numeric, 1) AS p50_duration_min,
  ROUND((PERCENTILE_CONT(0.90) WITHIN GROUP (ORDER BY CASE WHEN is_valid_ts THEN actual_min END))::numeric, 1) AS p90_duration_min,
  ROUND((PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY CASE WHEN is_valid_ts THEN actual_min END))::numeric, 1) AS p95_duration_min,
  ROUND(
    COALESCE(
      AVG(CASE WHEN is_valid_ts AND is_late THEN GREATEST(0, actual_min - sla_target_min) ELSE NULL END),
      0
    )::numeric,
    1
  ) AS avg_delay_when_late_min
FROM unioned
GROUP BY dimension_type, dimension_label
ORDER BY dimension_type, shipment_count DESC;

-- 4. Daily Volume, Fleet Utilization & SLA Correlation View
CREATE OR REPLACE VIEW v_cairn_sla_volume_correlation AS
WITH day_ship AS (
  SELECT
    sim_day,
    COUNT(*)::INT AS total_shipments,
    SUM(CASE WHEN is_intercompany THEN 1 ELSE 0 END)::INT AS ic_shipments,
    SUM(CASE WHEN NOT is_intercompany THEN 1 ELSE 0 END)::INT AS ext_3pl_shipments,
    SUM(CASE WHEN is_late THEN 1 ELSE 0 END)::INT AS late_shipments,
    ROUND(COALESCE(AVG(actual_min), 0)::numeric, 1) AS avg_delivery_min,
    ROUND(
      COALESCE(
        AVG(CASE WHEN is_late THEN GREATEST(0, actual_min - sla_target_min) ELSE NULL END),
        0
      )::numeric,
      1
    ) AS avg_delay_when_late_min,
    ROUND(COALESCE(SUM(shipping_fee), 0)::numeric, 2) AS shipping_revenue,
    ROUND(COALESCE(SUM(fuel_cost), 0)::numeric, 2) AS fuel_cost,
    ROUND(COALESCE(SUM(driver_cost), 0)::numeric, 2) AS driver_cost
  FROM shipments
  WHERE sim_day >= 1
  GROUP BY sim_day
)
SELECT
  ds.sim_day,
  d.sim_date::text AS sim_date,
  COALESCE(d.is_weekend, false) AS is_weekend,
  ds.total_shipments,
  ds.ic_shipments,
  ds.ext_3pl_shipments,
  COALESCE(f.active_drivers, 0)::INT AS active_drivers,
  COALESCE(f.max_deliveries_per_day, 0)::INT AS max_deliveries_per_day,
  ROUND(
    COALESCE(
      100.0 * ds.total_shipments / NULLIF(f.max_deliveries_per_day, 0),
      0
    )::numeric,
    2
  ) AS utilization_pct,
  ds.late_shipments,
  ROUND(
    COALESCE(100.0 * (ds.total_shipments - ds.late_shipments) / NULLIF(ds.total_shipments, 0), 100.0)::numeric,
    2
  ) AS on_time_pct,
  ds.avg_delivery_min,
  ds.avg_delay_when_late_min,
  ds.shipping_revenue,
  ds.fuel_cost,
  ds.driver_cost,
  ROUND((ds.shipping_revenue - ds.fuel_cost - ds.driver_cost)::numeric, 2) AS direct_margin
FROM day_ship ds
LEFT JOIN dim_date d ON d.sim_day = ds.sim_day
LEFT JOIN fleet_daily_capacity f
  ON f.sim_day = ds.sim_day
 AND f.business_id = (SELECT id FROM businesses WHERE slug = 'cairn-courier' LIMIT 1)
ORDER BY ds.sim_day;

-- 5. Internal Fleet (Inter-Company) vs External 3PL Economics Comparison
CREATE OR REPLACE VIEW v_cairn_3pl_vs_internal_econ AS
WITH totals AS (
  SELECT COUNT(*)::numeric AS all_shipments FROM shipments
)
SELECT
  CASE
    WHEN sh.is_intercompany THEN 'Inter-Company Fleet'
    ELSE 'External 3PL Commercial'
  END AS channel_type,
  COUNT(*)::INT AS shipment_count,
  ROUND((100.0 * COUNT(*) / NULLIF(t.all_shipments, 0))::numeric, 2) AS volume_share_pct,
  ROUND(COALESCE(SUM(sh.shipping_fee), 0)::numeric, 2) AS total_revenue,
  ROUND(COALESCE(AVG(sh.shipping_fee), 0)::numeric, 2) AS rev_per_shipment,
  ROUND(COALESCE(SUM(sh.fuel_cost), 0)::numeric, 2) AS total_fuel_cost,
  ROUND(COALESCE(SUM(sh.driver_cost), 0)::numeric, 2) AS total_driver_cost,
  ROUND(COALESCE(AVG(sh.fuel_cost + sh.driver_cost), 0)::numeric, 2) AS direct_cost_per_shipment,
  ROUND(COALESCE(SUM(sh.shipping_fee - (sh.fuel_cost + sh.driver_cost)), 0)::numeric, 2) AS direct_margin,
  ROUND(
    COALESCE(
      100.0 * SUM(sh.shipping_fee - (sh.fuel_cost + sh.driver_cost)) / NULLIF(SUM(sh.shipping_fee), 0),
      0
    )::numeric,
    2
  ) AS direct_margin_pct,
  ROUND(COALESCE(100.0 * AVG(CASE WHEN NOT sh.is_late THEN 1.0 ELSE 0.0 END), 100.0)::numeric, 2) AS on_time_pct,
  ROUND(COALESCE(AVG(sh.actual_min), 0)::numeric, 1) AS avg_delivery_min,
  ROUND(COALESCE(AVG(sh.distance_km), 0)::numeric, 2) AS avg_distance_km,
  ROUND(
    COALESCE(
      AVG(CASE WHEN sh.is_late THEN GREATEST(0, sh.actual_min - sh.sla_target_min) ELSE NULL END),
      0
    )::numeric,
    1
  ) AS avg_delay_when_late_min
FROM shipments sh
CROSS JOIN totals t
GROUP BY 1, t.all_shipments
ORDER BY shipment_count DESC;

-- 6. Monthly Fleet Utilization, Maintenance & Unit Economics
CREATE OR REPLACE VIEW v_cairn_fleet_unit_economics AS
WITH fleet_m AS (
  SELECT
    (((sim_day - 1) / 30) + 1)::INT AS month_idx,
    COUNT(*)::INT AS days_in_month,
    SUM(max_deliveries_per_day)::INT AS total_capacity,
    SUM(total_dispatched)::INT AS total_dispatched,
    ROUND(AVG(active_drivers)::numeric, 1) AS avg_active_drivers
  FROM fleet_daily_capacity
  WHERE sim_day >= 1
  GROUP BY 1
),
ship_m AS (
  SELECT
    (((sim_day - 1) / 30) + 1)::INT AS month_idx,
    COUNT(*)::INT AS total_shipments,
    SUM(CASE WHEN NOT is_late THEN 1 ELSE 0 END)::INT AS on_time_shipments,
    ROUND(COALESCE(SUM(shipping_fee), 0)::numeric, 2) AS shipping_revenue,
    ROUND(COALESCE(SUM(fuel_cost), 0)::numeric, 2) AS fuel_cost,
    ROUND(COALESCE(SUM(driver_cost), 0)::numeric, 2) AS driver_cost
  FROM shipments
  WHERE sim_day >= 1
  GROUP BY 1
),
maint_m AS (
  SELECT
    (((sim_day - 1) / 30) + 1)::INT AS month_idx,
    COUNT(*)::INT AS maint_events,
    ROUND(COALESCE(SUM(downtime_hours), 0)::numeric, 1) AS maint_downtime_hrs,
    ROUND(COALESCE(SUM(cost), 0)::numeric, 2) AS maint_cost
  FROM fleet_maintenance_events
  WHERE sim_day >= 1
  GROUP BY 1
)
SELECT
  fm.month_idx,
  fm.days_in_month,
  COALESCE(sm.total_shipments, fm.total_dispatched)::INT AS total_shipments,
  fm.total_capacity,
  ROUND(
    COALESCE(100.0 * COALESCE(sm.total_shipments, fm.total_dispatched) / NULLIF(fm.total_capacity, 0), 0)::numeric,
    2
  ) AS utilization_pct,
  GREATEST(0, fm.total_capacity - COALESCE(sm.total_shipments, fm.total_dispatched))::INT AS idle_capacity,
  fm.avg_active_drivers,
  ROUND(
    (COALESCE(sm.total_shipments, fm.total_dispatched)::numeric / NULLIF(fm.days_in_month * fm.avg_active_drivers, 0))::numeric,
    1
  ) AS shipments_per_driver_day,
  COALESCE(sm.fuel_cost, 0.00)::NUMERIC(14, 2) AS fuel_cost,
  ROUND(
    COALESCE(sm.fuel_cost / NULLIF(sm.total_shipments, 0), 0)::numeric,
    2
  ) AS fuel_cost_per_shipment,
  COALESCE(sm.driver_cost, 0.00)::NUMERIC(14, 2) AS driver_cost,
  COALESCE(mm.maint_events, 0)::INT AS maint_events,
  COALESCE(mm.maint_downtime_hrs, 0.0)::NUMERIC(10, 1) AS maint_downtime_hrs,
  COALESCE(mm.maint_cost, 0.00)::NUMERIC(14, 2) AS maint_cost,
  COALESCE(sm.shipping_revenue, 0.00)::NUMERIC(14, 2) AS shipping_revenue,
  ROUND(
    COALESCE(100.0 * sm.on_time_shipments / NULLIF(sm.total_shipments, 0), 100.0)::numeric,
    2
  ) AS on_time_pct
FROM fleet_m fm
LEFT JOIN ship_m sm ON sm.month_idx = fm.month_idx
LEFT JOIN maint_m mm ON mm.month_idx = fm.month_idx
ORDER BY fm.month_idx;
