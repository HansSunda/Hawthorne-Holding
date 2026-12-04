-- 008_credit_lifecycle_and_analytic_exports.sql
-- Adds full 6-stage bank credit lifecycle schema (underwriting -> disbursement ->
-- repayment -> delinquency -> default -> recovery), right-sizes Sterling & Vale overhead,
-- adds macro/weather calendar columns to dim_date, and exposes granular analytics views.

CREATE TABLE IF NOT EXISTS bank_loan_applications (
  id BIGSERIAL PRIMARY KEY,
  bank_business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  application_code TEXT NOT NULL UNIQUE,
  sim_day INT NOT NULL,
  applicant_scope TEXT NOT NULL CHECK (applicant_scope IN ('internal_credit_line', 'external_sme')),
  borrower_business_id INT REFERENCES businesses(id) ON DELETE SET NULL,
  applicant_name TEXT NOT NULL,
  sector_industry TEXT NOT NULL,
  risk_tier TEXT NOT NULL CHECK (risk_tier IN ('Prime', 'Standard', 'Subprime')),
  credit_score INT NOT NULL,
  requested_amount NUMERIC(14, 4) NOT NULL,
  annual_ebitda NUMERIC(14, 4) NOT NULL,
  dscr NUMERIC(6, 2) NOT NULL,
  collateral_ltv_pct NUMERIC(6, 2) NOT NULL,
  proposed_apy NUMERIC(6, 4) NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('approved', 'rejected')),
  rejection_reason TEXT,
  disbursed_loan_id BIGINT REFERENCES bank_loans(id) ON DELETE SET NULL,
  origination_fee NUMERIC(12, 4) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bank_loan_apps_day_decision
  ON bank_loan_applications(sim_day, decision);

ALTER TABLE bank_loans
  ADD COLUMN IF NOT EXISTS allowance_balance NUMERIC(14, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cumulative_interest_paid NUMERIC(14, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cumulative_principal_repaid NUMERIC(14, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS defaulted_day INT,
  ADD COLUMN IF NOT EXISTS charged_off_principal NUMERIC(14, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS recovered_amount NUMERIC(14, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS collateral_ltv_pct NUMERIC(6, 2) NOT NULL DEFAULT 70.00;

ALTER TABLE bank_daily_transactions
  DROP CONSTRAINT IF EXISTS bank_daily_transactions_tx_type_check;

ALTER TABLE bank_daily_transactions
  ADD CONSTRAINT bank_daily_transactions_tx_type_check CHECK (
    tx_type IN (
      'loan_disbursement',
      'origination_fee_income',
      'principal_repayment',
      'loan_interest_income',
      'deposit_interest_expense',
      'mdr_fee_income',
      'loan_loss_provision',
      'loan_recovery'
    )
  );

UPDATE business_operating_params
SET daily_rent_overhead = 320.00
WHERE business_id = (SELECT id FROM businesses WHERE slug = 'sterling-vale');

DROP VIEW IF EXISTS dim_date;

CREATE VIEW dim_date AS
SELECT DISTINCT
  p.sim_day,
  p.sim_date,
  EXTRACT(ISODOW FROM p.sim_date)::INT AS day_of_week,
  TO_CHAR(p.sim_date, 'Dy') AS day_name,
  (EXTRACT(ISODOW FROM p.sim_date) IN (6, 7)) AS is_weekend,
  (EXTRACT(DAY FROM p.sim_date)::INT IN (1, 2, 3, 15, 16, 17)) AS is_payday_window,
  CASE
    WHEN ((p.sim_day * 37 + 11) % 100) < 18 THEN 'rainy'
    WHEN ((p.sim_day * 37 + 11) % 100) < 45 THEN 'cloudy'
    ELSE 'sunny'
  END AS weather_condition
FROM daily_business_pnl p;

DROP VIEW IF EXISTS v_bank_credit_risk_cohorts;

CREATE VIEW v_bank_credit_risk_cohorts AS
SELECT
  loan_scope,
  risk_tier,
  COUNT(*)::INT AS loan_count,
  ROUND(SUM(principal), 2) AS total_principal,
  ROUND(SUM(outstanding_balance), 2) AS total_outstanding,
  ROUND(AVG(interest_rate_apy) * 100.0, 2) AS avg_apy_pct,
  SUM(CASE WHEN status = 'npl_90' THEN 1 ELSE 0 END)::INT AS npl_count,
  ROUND(
    COALESCE(
      100.0 * SUM(CASE WHEN status = 'npl_90' THEN outstanding_balance ELSE 0 END)
      / NULLIF(SUM(outstanding_balance), 0),
      0
    ),
    2
  ) AS npl_ratio_pct,
  SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END)::INT AS active_count,
  SUM(CASE WHEN status = 'delinquent_30' THEN 1 ELSE 0 END)::INT AS delinquent_30_count,
  SUM(CASE WHEN status = 'written_off' THEN 1 ELSE 0 END)::INT AS written_off_count,
  ROUND(SUM(allowance_balance), 2) AS total_allowance,
  ROUND(SUM(charged_off_principal), 2) AS total_charged_off,
  ROUND(SUM(recovered_amount), 2) AS total_recovered,
  ROUND(
    COALESCE(
      100.0 * SUM(recovered_amount) / NULLIF(SUM(charged_off_principal), 0),
      0
    ),
    2
  ) AS recovery_rate_pct
FROM bank_loans
GROUP BY loan_scope, risk_tier
ORDER BY loan_scope, risk_tier;

CREATE OR REPLACE VIEW v_bank_credit_lifecycle AS
SELECT
  l.loan_code,
  a.application_code,
  l.loan_scope,
  l.borrower_name,
  l.risk_tier,
  a.credit_score,
  a.dscr,
  l.collateral_ltv_pct,
  l.originated_day,
  l.principal,
  l.outstanding_balance,
  ROUND(l.interest_rate_apy * 100.0, 2) AS apy_pct,
  l.cumulative_principal_repaid,
  l.cumulative_interest_paid,
  l.days_past_due,
  l.status,
  l.allowance_balance,
  l.defaulted_day,
  l.charged_off_principal,
  l.recovered_amount
FROM bank_loans l
LEFT JOIN bank_loan_applications a ON a.disbursed_loan_id = l.id
ORDER BY l.originated_day, l.loan_code;

CREATE OR REPLACE VIEW fact_bank_underwriting AS
SELECT
  id,
  bank_business_id,
  application_code,
  sim_day,
  applicant_scope,
  borrower_business_id,
  applicant_name,
  sector_industry,
  risk_tier,
  credit_score,
  requested_amount,
  annual_ebitda,
  dscr,
  collateral_ltv_pct,
  proposed_apy,
  decision,
  rejection_reason,
  disbursed_loan_id,
  origination_fee,
  created_at
FROM bank_loan_applications
ORDER BY sim_day, id;

CREATE OR REPLACE VIEW fact_bank_transactions AS
SELECT
  t.id,
  t.sim_day,
  t.tx_type,
  t.is_intercompany,
  cp.slug AS counterparty_slug,
  l.loan_code,
  l.risk_tier,
  t.amount,
  t.memo
FROM bank_daily_transactions t
LEFT JOIN bank_loans l ON l.id = t.loan_id
LEFT JOIN businesses cp ON cp.id = t.counterparty_business_id
ORDER BY t.sim_day, t.id;

CREATE OR REPLACE VIEW fact_orders_header AS
SELECT
  o.id AS order_id,
  o.sim_day,
  o.order_hour,
  b.slug,
  b.sector,
  c.customer_code,
  c.customer_segment,
  c.price_sensitivity,
  o.channel,
  o.payment_method,
  o.subtotal,
  o.discount,
  o.shipping_fee,
  o.mdr_fee,
  o.total_paid,
  o.cogs_total,
  o.satisfaction_score
FROM orders o
JOIN businesses b ON b.id = o.business_id
LEFT JOIN market_customers c ON c.id = o.customer_id
ORDER BY o.sim_day, o.id;

CREATE OR REPLACE VIEW fact_shipments_sla AS
SELECT
  s.id AS shipment_id,
  s.sim_day,
  s.dispatch_hour,
  s.is_intercompany,
  COALESCE(src.slug, 'external_3pl') AS sender_slug,
  s.distance_km,
  s.shipping_fee,
  s.driver_cost,
  s.fuel_cost,
  s.sla_target_min,
  s.actual_min,
  s.is_late,
  o.satisfaction_score AS order_csat
FROM shipments s
LEFT JOIN businesses src ON src.id = s.source_business_id
LEFT JOIN orders o ON o.id = s.source_order_id
ORDER BY s.sim_day, s.id;

CREATE OR REPLACE VIEW v_fnb_inventory_waste AS
SELECT
  b.slug,
  b.brand_name,
  b.sector,
  i.code,
  i.name,
  i.unit,
  i.unit_cost,
  i.shelf_life_days,
  ROUND(COALESCE(SUM(l.qty_received), 0), 4) AS total_received_qty,
  ROUND(COALESCE(SUM(l.qty_remaining), 0), 4) AS qty_on_hand,
  ROUND(COALESCE(SUM(l.spoiled_qty), 0), 4) AS spoiled_qty,
  ROUND(COALESCE(SUM(l.spoiled_qty * l.unit_cost), 0), 2) AS spoiled_cost,
  CASE
    WHEN COALESCE(SUM(l.qty_received), 0) > 0
      THEN ROUND(100.0 * COALESCE(SUM(l.spoiled_qty), 0) / SUM(l.qty_received), 2)
    ELSE 0.00
  END AS spoilage_rate_pct
FROM ingredients i
JOIN businesses b ON b.id = i.business_id
LEFT JOIN inventory_lots l ON l.ingredient_id = i.id
GROUP BY b.slug, b.brand_name, b.sector, i.code, i.name, i.unit, i.unit_cost, i.shelf_life_days
ORDER BY b.slug, i.code;
