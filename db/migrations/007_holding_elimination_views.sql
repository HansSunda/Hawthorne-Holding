-- Keep internal subsidiary treasury checking accounts at 0% APY so
-- inter-company revenue and expense eliminate 1:1 with zero Holding variance.
UPDATE bank_accounts
SET interest_rate_apy = 0.0000
WHERE account_scope = 'internal_subsidiary';

DROP VIEW IF EXISTS v_holding_consolidated_daily;

CREATE VIEW v_holding_consolidated_daily AS
SELECT
  p.sim_day,
  p.sim_date,
  COUNT(DISTINCT p.business_id)::INT AS active_brands,
  SUM(p.orders_count)::INT AS total_orders,
  ROUND(SUM(p.net_revenue), 2) AS standalone_net_revenue,
  ROUND(SUM(p.intercompany_revenue), 2) AS intercompany_eliminated_revenue,
  ROUND(SUM(p.intercompany_expense), 2) AS intercompany_eliminated_expense,
  ROUND(SUM(p.intercompany_revenue) - SUM(p.intercompany_expense), 4) AS elimination_variance,
  ROUND(SUM(p.net_revenue - p.intercompany_revenue), 2) AS consolidated_net_revenue,
  ROUND(SUM(p.net_profit), 2) AS consolidated_net_profit,
  ROUND(SUM(p.ending_cash), 2) AS consolidated_ending_cash,
  ROUND(SUM(ABS(p.accounting_drift)), 4) AS total_abs_drift
FROM daily_business_pnl p
GROUP BY p.sim_day, p.sim_date
ORDER BY p.sim_day;

CREATE OR REPLACE VIEW v_clothing_size_performance AS
WITH variant_sales AS (
  SELECT
    oi.variant_id,
    SUM(oi.quantity)::INT AS units_sold,
    ROUND(SUM(oi.line_total), 2) AS gross_sales
  FROM order_items oi
  JOIN orders o ON o.id = oi.order_id
  WHERE oi.variant_id IS NOT NULL
  GROUP BY oi.variant_id
),
variant_returns AS (
  SELECT
    variant_id,
    COUNT(*)::INT AS return_count,
    ROUND(SUM(refund_amount), 2) AS refund_total,
    ROUND(SUM(write_off_cost), 2) AS write_off_total
  FROM order_returns
  WHERE variant_id IS NOT NULL
  GROUP BY variant_id
)
SELECT
  b.slug,
  b.brand_name,
  p.sku AS product_sku,
  p.name AS product_name,
  pv.variant_sku,
  pv.size_label,
  pv.color_name,
  vi.qty_on_hand,
  vi.days_on_hand,
  COALESCE(vs.units_sold, 0)::INT AS units_sold,
  COALESCE(vs.gross_sales, 0.00) AS gross_sales,
  COALESCE(vr.return_count, 0)::INT AS return_count,
  COALESCE(vr.refund_total, 0.00) AS refund_total,
  COALESCE(vr.write_off_total, 0.00) AS write_off_total,
  CASE
    WHEN COALESCE(vs.units_sold, 0) > 0
      THEN ROUND(100.0 * COALESCE(vr.return_count, 0) / vs.units_sold, 2)
    ELSE 0.00
  END AS return_rate_pct
FROM product_variants pv
JOIN products p ON p.id = pv.product_id
JOIN businesses b ON b.id = p.business_id
JOIN variant_inventory vi ON vi.variant_id = pv.id
LEFT JOIN variant_sales vs ON vs.variant_id = pv.id
LEFT JOIN variant_returns vr ON vr.variant_id = pv.id
ORDER BY b.slug, p.sku, pv.size_label;
