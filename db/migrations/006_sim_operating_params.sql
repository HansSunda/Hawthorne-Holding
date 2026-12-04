CREATE TABLE IF NOT EXISTS business_operating_params (
  business_id INT PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  price_multiplier NUMERIC(6, 4) NOT NULL DEFAULT 1.0000,
  promo_discount_pct NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
  staff_per_shift INT NOT NULL DEFAULT 3 CHECK (staff_per_shift BETWEEN 1 AND 25),
  hourly_wage NUMERIC(8, 2) NOT NULL DEFAULT 18.00,
  daily_marketing_budget NUMERIC(10, 2) NOT NULL DEFAULT 35.00,
  daily_rent_overhead NUMERIC(10, 2) NOT NULL DEFAULT 180.00,
  delivery_fee_charged NUMERIC(8, 2) NOT NULL DEFAULT 4.50,
  mdr_rate NUMERIC(5, 4) NOT NULL DEFAULT 0.0180,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO business_operating_params (
  business_id,
  price_multiplier,
  promo_discount_pct,
  staff_per_shift,
  hourly_wage,
  daily_marketing_budget,
  daily_rent_overhead,
  delivery_fee_charged,
  mdr_rate
)
SELECT
  b.id,
  1.0000,
  0.00,
  CASE b.slug
    WHEN 'alder-roast' THEN 3
    WHEN 'birch-steam' THEN 4
    WHEN 'rowan-house' THEN 3
    WHEN 'hearth-sage' THEN 6
    WHEN 'bramble-bowl' THEN 4
    WHEN 'linen-loom' THEN 3
    WHEN 'wren-stitch' THEN 3
    WHEN 'cairn-courier' THEN 12
    WHEN 'sterling-vale' THEN 6
    ELSE 3
  END,
  CASE b.slug
    WHEN 'alder-roast' THEN 19.00
    WHEN 'birch-steam' THEN 17.00
    WHEN 'rowan-house' THEN 21.00
    WHEN 'hearth-sage' THEN 22.00
    WHEN 'bramble-bowl' THEN 18.00
    WHEN 'linen-loom' THEN 20.00
    WHEN 'wren-stitch' THEN 21.00
    WHEN 'cairn-courier' THEN 19.00
    WHEN 'sterling-vale' THEN 32.00
    ELSE 18.00
  END,
  CASE b.slug
    WHEN 'alder-roast' THEN 40.00
    WHEN 'birch-steam' THEN 35.00
    WHEN 'rowan-house' THEN 45.00
    WHEN 'hearth-sage' THEN 75.00
    WHEN 'bramble-bowl' THEN 55.00
    WHEN 'linen-loom' THEN 65.00
    WHEN 'wren-stitch' THEN 85.00
    WHEN 'cairn-courier' THEN 30.00
    WHEN 'sterling-vale' THEN 60.00
    ELSE 35.00
  END,
  CASE b.slug
    WHEN 'alder-roast' THEN 185.00
    WHEN 'birch-steam' THEN 155.00
    WHEN 'rowan-house' THEN 220.00
    WHEN 'hearth-sage' THEN 340.00
    WHEN 'bramble-bowl' THEN 210.00
    WHEN 'linen-loom' THEN 240.00
    WHEN 'wren-stitch' THEN 260.00
    WHEN 'cairn-courier' THEN 190.00
    WHEN 'sterling-vale' THEN 420.00
    ELSE 180.00
  END,
  CASE b.slug
    WHEN 'alder-roast' THEN 4.50
    WHEN 'birch-steam' THEN 3.50
    WHEN 'rowan-house' THEN 5.00
    WHEN 'hearth-sage' THEN 6.50
    WHEN 'bramble-bowl' THEN 4.00
    WHEN 'linen-loom' THEN 6.00
    WHEN 'wren-stitch' THEN 7.50
    ELSE 0.00
  END,
  0.0180
FROM businesses b
ON CONFLICT (business_id) DO NOTHING;

CREATE OR REPLACE VIEW v_cannibalization_matrix AS
WITH customer_sector_orders AS (
  SELECT
    o.customer_id,
    b.sector,
    b.slug,
    COUNT(*)::INT AS orders_in_brand
  FROM orders o
  JOIN businesses b ON b.id = o.business_id
  WHERE o.customer_id IS NOT NULL
    AND b.sector IN ('coffee', 'restaurant', 'clothing')
  GROUP BY o.customer_id, b.sector, b.slug
),
customer_sector_summary AS (
  SELECT
    customer_id,
    sector,
    COUNT(*)::INT AS distinct_brands_bought,
    SUM(orders_in_brand)::INT AS total_sector_orders
  FROM customer_sector_orders
  GROUP BY customer_id, sector
)
SELECT
  cso.sector,
  cso.slug,
  COUNT(DISTINCT cso.customer_id)::INT AS active_customers,
  SUM(cso.orders_in_brand)::INT AS brand_orders,
  COUNT(DISTINCT CASE WHEN css.distinct_brands_bought > 1 THEN cso.customer_id END)::INT AS multi_brand_switchers,
  ROUND(
    COALESCE(
      100.0 * COUNT(DISTINCT CASE WHEN css.distinct_brands_bought > 1 THEN cso.customer_id END)
      / NULLIF(COUNT(DISTINCT cso.customer_id), 0),
      0
    ),
    2
  ) AS cross_shop_rate_pct
FROM customer_sector_orders cso
JOIN customer_sector_summary css
  ON css.customer_id = cso.customer_id
 AND css.sector = cso.sector
GROUP BY cso.sector, cso.slug
ORDER BY cso.sector, cso.slug;

DROP VIEW IF EXISTS v_holding_accounting_reconciliation;

CREATE VIEW v_holding_accounting_reconciliation AS
WITH ledger_daily AS (
  SELECT
    business_id,
    sim_day,
    ROUND(COALESCE(SUM(debit), 0), 4) AS ledger_debit_total,
    ROUND(COALESCE(SUM(credit), 0), 4) AS ledger_credit_total,
    ROUND(ABS(COALESCE(SUM(debit), 0) - COALESCE(SUM(credit), 0)), 4) AS ledger_imbalance
  FROM ledger_entries
  GROUP BY business_id, sim_day
)
SELECT
  p.sim_day,
  b.slug,
  b.brand_name,
  p.net_profit,
  p.ending_cash,
  p.accounting_drift,
  COALESCE(l.ledger_debit_total, 0) AS ledger_debit_total,
  COALESCE(l.ledger_credit_total, 0) AS ledger_credit_total,
  COALESCE(l.ledger_imbalance, 0) AS ledger_imbalance,
  CASE
    WHEN ABS(p.accounting_drift) <= 0.0001
     AND COALESCE(l.ledger_imbalance, 0) <= 0.0001
      THEN 'RECONCILED'
    ELSE 'DRIFT_DETECTED'
  END AS audit_status
FROM daily_business_pnl p
JOIN businesses b ON b.id = p.business_id
LEFT JOIN ledger_daily l
  ON l.business_id = p.business_id
 AND l.sim_day = p.sim_day;
