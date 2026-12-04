CREATE OR REPLACE VIEW dim_business AS
SELECT
  b.id,
  b.slug,
  b.brand_name,
  b.sector,
  b.sub_sector,
  b.tagline,
  b.status,
  b.current_sim_day,
  b.opening_cash,
  b.cash_balance,
  b.credit_limit,
  b.seed
FROM businesses b;

CREATE OR REPLACE VIEW dim_sector AS
SELECT
  sector,
  COUNT(*)::INT AS subsidiary_count,
  ROUND(SUM(opening_cash), 2) AS total_opening_cash,
  ROUND(SUM(cash_balance), 2) AS total_current_cash
FROM businesses
GROUP BY sector;

CREATE OR REPLACE VIEW dim_date AS
SELECT DISTINCT
  p.sim_day,
  p.sim_date,
  EXTRACT(ISODOW FROM p.sim_date)::INT AS day_of_week,
  TO_CHAR(p.sim_date, 'Dy') AS day_name,
  (EXTRACT(ISODOW FROM p.sim_date) IN (6, 7)) AS is_weekend
FROM daily_business_pnl p;

CREATE OR REPLACE VIEW dim_customer AS
SELECT
  id,
  customer_code,
  full_name,
  customer_segment,
  price_sensitivity,
  wait_tolerance_min,
  delivery_preference,
  apparel_size_pref,
  credit_score_tier,
  acquired_day
FROM market_customers;

CREATE OR REPLACE VIEW dim_product AS
SELECT
  p.id AS product_id,
  p.business_id,
  b.slug AS business_slug,
  b.sector,
  p.sku,
  p.name AS product_name,
  p.category,
  p.base_price,
  p.unit_cost,
  ROUND(p.base_price - p.unit_cost, 4) AS unit_margin,
  p.is_active
FROM products p
JOIN businesses b ON b.id = p.business_id;

CREATE OR REPLACE VIEW fact_holding_daily_pnl AS
SELECT
  p.sim_day,
  p.sim_date,
  p.business_id,
  b.slug,
  b.brand_name,
  b.sector,
  p.orders_count,
  p.gross_revenue,
  p.discounts,
  p.net_revenue,
  p.intercompany_revenue,
  (p.net_revenue - p.intercompany_revenue) AS external_revenue,
  p.cogs,
  p.waste_and_returns_cost,
  p.labor_cost,
  p.rent_and_overhead,
  p.marketing_cost,
  p.shipping_expense,
  p.bank_fees_and_interest,
  p.intercompany_expense,
  p.net_profit,
  p.ending_cash,
  p.accounting_drift
FROM daily_business_pnl p
JOIN businesses b ON b.id = p.business_id;

CREATE OR REPLACE VIEW fact_intercompany_eliminations AS
SELECT
  l.sim_day,
  l.business_id,
  b.slug AS reporting_entity,
  l.counterparty_business_id,
  cp.slug AS counterparty_entity,
  COALESCE(l.elimination_category, 'intercompany_other') AS elimination_category,
  l.account_code,
  l.account_name,
  l.debit,
  l.credit
FROM ledger_entries l
JOIN businesses b ON b.id = l.business_id
LEFT JOIN businesses cp ON cp.id = l.counterparty_business_id
WHERE l.is_intercompany = true;

CREATE OR REPLACE VIEW v_holding_consolidated_daily AS
SELECT
  p.sim_day,
  p.sim_date,
  SUM(p.orders_count)::INT AS total_orders,
  ROUND(SUM(p.net_revenue), 2) AS standalone_net_revenue,
  ROUND(SUM(p.intercompany_revenue), 2) AS intercompany_eliminated_revenue,
  ROUND(SUM(p.net_revenue - p.intercompany_revenue), 2) AS consolidated_net_revenue,
  ROUND(SUM(p.net_profit), 2) AS consolidated_net_profit,
  ROUND(SUM(p.ending_cash), 2) AS consolidated_ending_cash,
  ROUND(SUM(ABS(p.accounting_drift)), 4) AS total_abs_drift
FROM daily_business_pnl p
GROUP BY p.sim_day, p.sim_date
ORDER BY p.sim_day;

CREATE OR REPLACE VIEW v_market_share_daily AS
SELECT
  p.sim_day,
  b.sector,
  b.slug,
  b.brand_name,
  p.orders_count,
  p.net_revenue,
  CASE
    WHEN SUM(p.net_revenue) OVER (PARTITION BY p.sim_day, b.sector) > 0
      THEN ROUND(
        100.0 * p.net_revenue / SUM(p.net_revenue) OVER (PARTITION BY p.sim_day, b.sector),
        2
      )
    ELSE 0
  END AS sector_revenue_share_pct
FROM daily_business_pnl p
JOIN businesses b ON b.id = p.business_id
WHERE b.sector IN ('coffee', 'restaurant', 'clothing');

CREATE OR REPLACE VIEW v_courier_sla_customer_impact AS
SELECT
  s.sim_day,
  src.slug AS sender_slug,
  src.brand_name AS sender_brand,
  COUNT(*)::INT AS delivery_shipments,
  SUM(CASE WHEN s.is_late THEN 1 ELSE 0 END)::INT AS late_shipments,
  ROUND(AVG(s.actual_min), 2) AS avg_delivery_min,
  ROUND(100.0 * AVG(CASE WHEN s.is_late THEN 0 ELSE 1 END), 2) AS on_time_pct,
  ROUND(AVG(o.satisfaction_score), 2) AS avg_sender_satisfaction
FROM shipments s
LEFT JOIN businesses src ON src.id = s.source_business_id
LEFT JOIN orders o ON o.id = s.source_order_id
GROUP BY s.sim_day, src.slug, src.brand_name;

CREATE OR REPLACE VIEW v_bank_credit_risk_cohorts AS
SELECT
  loan_scope,
  risk_tier,
  COUNT(*)::INT AS loan_count,
  ROUND(SUM(principal), 2) AS total_principal,
  ROUND(SUM(outstanding_balance), 2) AS total_outstanding,
  ROUND(AVG(interest_rate_apy) * 100.0, 2) AS avg_apy_pct,
  SUM(CASE WHEN status IN ('npl_90', 'written_off') THEN 1 ELSE 0 END)::INT AS npl_count,
  ROUND(
    COALESCE(
      100.0 * SUM(CASE WHEN status IN ('npl_90', 'written_off') THEN outstanding_balance ELSE 0 END)
      / NULLIF(SUM(outstanding_balance), 0),
      0
    ),
    2
  ) AS npl_ratio_pct
FROM bank_loans
GROUP BY loan_scope, risk_tier
ORDER BY loan_scope, risk_tier;

CREATE OR REPLACE VIEW v_holding_accounting_reconciliation AS
SELECT
  p.sim_day,
  b.slug,
  b.brand_name,
  p.net_profit,
  p.ending_cash,
  p.accounting_drift,
  CASE
    WHEN ABS(p.accounting_drift) <= 0.0001 THEN 'RECONCILED'
    ELSE 'DRIFT_DETECTED'
  END AS audit_status
FROM daily_business_pnl p
JOIN businesses b ON b.id = p.business_id;
