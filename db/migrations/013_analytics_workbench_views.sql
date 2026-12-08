-- Analytics Workbench Enhancement: Indexes & Reusable Star Schema Analytical Views
-- Preserves all existing financial records and simulation data.

CREATE INDEX IF NOT EXISTS idx_orders_biz_cust_day
  ON orders(business_id, customer_id, sim_day)
  WHERE customer_id IS NOT NULL;

-- 1. Weekly Acquisition Cohort Retention Matrix (All eligible cohorts, Week +0..+12)
-- Excludes future weeks that have not occurred yet while preserving genuine 0% retention cells.
CREATE OR REPLACE VIEW v_brand_cohort_retention AS
WITH cust_orders AS (
  SELECT
    o.business_id,
    o.customer_id,
    (((o.sim_day - 1) / 7) + 1)::INT AS act_week,
    o.total_paid
  FROM orders o
  WHERE o.customer_id IS NOT NULL
    AND o.sim_day >= 1
),
first_seen AS (
  SELECT
    business_id,
    customer_id,
    MIN(act_week)::INT AS cohort_week
  FROM cust_orders
  GROUP BY business_id, customer_id
),
biz_bounds AS (
  SELECT
    business_id,
    MAX(act_week)::INT AS max_week
  FROM cust_orders
  GROUP BY business_id
),
cohort_sizes AS (
  SELECT
    business_id,
    cohort_week,
    COUNT(*)::INT AS cohort_size
  FROM first_seen
  GROUP BY business_id, cohort_week
),
cohort_activity AS (
  SELECT
    co.business_id,
    f.cohort_week,
    (co.act_week - f.cohort_week)::INT AS week_offset,
    COUNT(DISTINCT co.customer_id)::INT AS active_customers,
    ROUND(COALESCE(SUM(co.total_paid), 0)::numeric, 2) AS cohort_revenue
  FROM cust_orders co
  JOIN first_seen f
    ON f.business_id = co.business_id
   AND f.customer_id = co.customer_id
  WHERE (co.act_week - f.cohort_week) BETWEEN 0 AND 12
  GROUP BY co.business_id, f.cohort_week, (co.act_week - f.cohort_week)
)
SELECT
  cs.business_id,
  b.slug,
  b.brand_name,
  b.sector,
  cs.cohort_week,
  cs.cohort_size,
  gs.week_offset::INT AS week_offset,
  COALESCE(ca.active_customers, 0)::INT AS active_customers,
  ROUND(
    COALESCE(
      100.0 * COALESCE(ca.active_customers, 0) / NULLIF(cs.cohort_size, 0),
      0
    )::numeric,
    1
  ) AS retention_rate_pct,
  COALESCE(ca.cohort_revenue, 0.00)::NUMERIC(14, 2) AS cohort_revenue
FROM cohort_sizes cs
JOIN businesses b ON b.id = cs.business_id
JOIN biz_bounds bb ON bb.business_id = cs.business_id
CROSS JOIN generate_series(0, 12) AS gs(week_offset)
LEFT JOIN cohort_activity ca
  ON ca.business_id = cs.business_id
 AND ca.cohort_week = cs.cohort_week
 AND ca.week_offset = gs.week_offset
WHERE (cs.cohort_week + gs.week_offset) <= bb.max_week
ORDER BY b.slug, cs.cohort_week, gs.week_offset;

-- 2. Behavioral RFM Customer Segmentation per Subsidiary
CREATE OR REPLACE VIEW v_brand_customer_rfm AS
WITH biz_max AS (
  SELECT business_id, MAX(sim_day)::INT AS max_day
  FROM orders
  GROUP BY business_id
),
cust_stats AS (
  SELECT
    o.business_id,
    o.customer_id,
    COUNT(*)::INT AS order_count,
    COALESCE(SUM(o.total_paid), 0) AS total_spend,
    MIN(o.sim_day)::INT AS first_order_day,
    MAX(o.sim_day)::INT AS last_order_day,
    (bm.max_day - MAX(o.sim_day))::INT AS recency_days,
    bm.max_day
  FROM orders o
  JOIN biz_max bm ON bm.business_id = o.business_id
  WHERE o.customer_id IS NOT NULL
  GROUP BY o.business_id, o.customer_id, bm.max_day
),
segmented AS (
  SELECT
    business_id,
    customer_id,
    order_count,
    total_spend,
    recency_days,
    CASE
      WHEN recency_days > 45 THEN 'Inactive / Churned'
      WHEN recency_days BETWEEN 22 AND 45 THEN 'At-Risk'
      WHEN first_order_day >= max_day - 28 AND order_count <= 5 THEN 'New Acquired'
      WHEN recency_days <= 21 AND order_count >= 20 THEN 'VIP / High-Value'
      WHEN recency_days <= 21 AND order_count BETWEEN 6 AND 19 THEN 'Frequent Loyal'
      ELSE 'Growing Repeat'
    END AS rfm_segment
  FROM cust_stats
),
biz_totals AS (
  SELECT
    business_id,
    COUNT(*)::INT AS total_customers,
    COALESCE(SUM(total_spend), 0) AS grand_revenue
  FROM segmented
  GROUP BY business_id
)
SELECT
  s.business_id,
  b.slug,
  b.brand_name,
  s.rfm_segment,
  COUNT(*)::INT AS customer_count,
  ROUND(AVG(s.order_count)::numeric, 1) AS avg_orders,
  ROUND(AVG(s.total_spend)::numeric, 2) AS avg_ltv,
  ROUND(SUM(s.total_spend)::numeric, 2) AS total_revenue,
  ROUND(
    COALESCE(100.0 * SUM(s.total_spend) / NULLIF(bt.grand_revenue, 0), 0)::numeric,
    2
  ) AS revenue_share_pct,
  ROUND(AVG(s.recency_days)::numeric, 1) AS avg_recency_days,
  ROUND(
    COALESCE(
      100.0 * SUM(CASE WHEN s.recency_days > 21 THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0),
      0
    )::numeric,
    1
  ) AS at_risk_pct
FROM segmented s
JOIN businesses b ON b.id = s.business_id
JOIN biz_totals bt ON bt.business_id = s.business_id
GROUP BY s.business_id, b.slug, b.brand_name, s.rfm_segment, bt.grand_revenue
ORDER BY b.slug, total_revenue DESC;

-- 3. Canonical 5-Bucket Purchase Frequency Distribution per Brand
CREATE OR REPLACE VIEW v_brand_purchase_frequency AS
WITH cust_counts AS (
  SELECT
    business_id,
    customer_id,
    COUNT(*)::INT AS ord_cnt,
    COALESCE(SUM(total_paid), 0) AS cust_rev
  FROM orders
  WHERE customer_id IS NOT NULL
  GROUP BY business_id, customer_id
),
bucket_defs AS (
  SELECT * FROM (
    VALUES
      (1, '1 order', 1, 1),
      (2, '2–5 orders', 2, 5),
      (3, '6–10 orders', 6, 10),
      (4, '11–20 orders', 11, 20),
      (5, '20+ orders', 21, 9999999)
  ) AS v(bucket_order, bucket_label, min_o, max_o)
),
biz_list AS (
  SELECT id AS business_id, slug
  FROM businesses
  WHERE sector IN ('coffee', 'restaurant', 'clothing')
),
biz_totals AS (
  SELECT
    business_id,
    COUNT(*)::INT AS total_customers,
    COALESCE(SUM(cust_rev), 0) AS total_rev
  FROM cust_counts
  GROUP BY business_id
),
agg AS (
  SELECT
    cc.business_id,
    bd.bucket_order,
    COUNT(*)::INT AS customer_count,
    COALESCE(SUM(cc.cust_rev), 0) AS total_revenue
  FROM cust_counts cc
  JOIN bucket_defs bd
    ON cc.ord_cnt BETWEEN bd.min_o AND bd.max_o
  GROUP BY cc.business_id, bd.bucket_order
)
SELECT
  bl.business_id,
  bl.slug,
  bd.bucket_order,
  bd.bucket_label,
  COALESCE(a.customer_count, 0)::INT AS customer_count,
  ROUND(
    COALESCE(100.0 * COALESCE(a.customer_count, 0) / NULLIF(bt.total_customers, 0), 0)::numeric,
    2
  ) AS customer_share_pct,
  ROUND(COALESCE(a.total_revenue, 0)::numeric, 2) AS total_revenue,
  ROUND(
    COALESCE(100.0 * COALESCE(a.total_revenue, 0) / NULLIF(bt.total_rev, 0), 0)::numeric,
    2
  ) AS revenue_share_pct
FROM biz_list bl
CROSS JOIN bucket_defs bd
LEFT JOIN agg a
  ON a.business_id = bl.business_id
 AND a.bucket_order = bd.bucket_order
LEFT JOIN biz_totals bt
  ON bt.business_id = bl.business_id
ORDER BY bl.slug, bd.bucket_order;

-- 4. Product Profitability & Revenue Contribution View
CREATE OR REPLACE VIEW v_brand_product_profitability AS
WITH prod_sales AS (
  SELECT
    p.id AS product_id,
    p.business_id,
    p.sku,
    p.name AS product_name,
    p.category,
    p.base_price,
    p.unit_cost,
    COALESCE(SUM(oi.quantity), 0)::INT AS units_sold,
    COALESCE(SUM(oi.line_total), 0) AS gross_sales,
    COALESCE(SUM(oi.unit_cost * oi.quantity), 0) AS total_cogs
  FROM products p
  LEFT JOIN order_items oi ON oi.product_id = p.id
  GROUP BY p.id, p.business_id, p.sku, p.name, p.category, p.base_price, p.unit_cost
),
biz_rev AS (
  SELECT business_id, COALESCE(SUM(gross_sales), 0) AS total_brand_sales
  FROM prod_sales
  GROUP BY business_id
)
SELECT
  ps.business_id,
  b.slug,
  ps.sku,
  ps.product_name,
  ps.category,
  ROUND(ps.base_price::numeric, 2) AS base_price,
  ROUND(ps.unit_cost::numeric, 2) AS unit_cost,
  ps.units_sold,
  ROUND(ps.gross_sales::numeric, 2) AS gross_sales,
  ROUND(ps.total_cogs::numeric, 2) AS total_cogs,
  ROUND((ps.gross_sales - ps.total_cogs)::numeric, 2) AS contribution_profit,
  ROUND(
    COALESCE(
      100.0 * (ps.gross_sales - ps.total_cogs) / NULLIF(ps.gross_sales, 0),
      0
    )::numeric,
    2
  ) AS realized_margin_pct,
  ROUND(
    COALESCE(100.0 * ps.gross_sales / NULLIF(br.total_brand_sales, 0), 0)::numeric,
    2
  ) AS revenue_share_pct
FROM prod_sales ps
JOIN businesses b ON b.id = ps.business_id
JOIN biz_rev br ON br.business_id = ps.business_id
ORDER BY b.slug, contribution_profit DESC;
