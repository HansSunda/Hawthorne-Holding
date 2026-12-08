-- Phase 3: Operational Data Depth Across Subsidiaries & Analytical Views
-- Preserves all existing Day 366 records without altering daily_business_pnl or ledger_entries.

-- 1. Suppliers & Purchase Orders (Coffee, Restaurant, Clothing)
CREATE TABLE IF NOT EXISTS suppliers (
  id SERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  supplier_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  lead_time_days INT NOT NULL DEFAULT 2,
  reliability_pct NUMERIC(5, 2) NOT NULL DEFAULT 94.00,
  unit_price_index NUMERIC(6, 4) NOT NULL DEFAULT 1.0000,
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id BIGSERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  supplier_id INT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  po_code TEXT NOT NULL UNIQUE,
  sim_day INT NOT NULL,
  expected_day INT NOT NULL,
  received_day INT NOT NULL,
  items_count INT NOT NULL DEFAULT 1,
  total_cost NUMERIC(14, 4) NOT NULL DEFAULT 0,
  on_time BOOLEAN NOT NULL DEFAULT true,
  fill_rate_pct NUMERIC(5, 2) NOT NULL DEFAULT 100.00,
  status TEXT NOT NULL DEFAULT 'received'
);

CREATE INDEX IF NOT EXISTS idx_po_biz_day ON purchase_orders(business_id, sim_day);

-- 2. Clothing Variant Stock Movements Ledger
CREATE TABLE IF NOT EXISTS variant_stock_movements (
  id BIGSERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  variant_id INT NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  sim_day INT NOT NULL,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('restock', 'sale', 'return_restock', 'write_off')),
  qty_delta INT NOT NULL,
  unit_cost NUMERIC(12, 4) NOT NULL DEFAULT 0,
  note TEXT
);

CREATE INDEX IF NOT EXISTS idx_vsm_biz_day ON variant_stock_movements(business_id, sim_day);

-- 3. Logistics Routes, External 3PL Contracts & Fleet Maintenance
CREATE TABLE IF NOT EXISTS delivery_routes (
  id SERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  route_code TEXT NOT NULL UNIQUE,
  zone_name TEXT NOT NULL,
  avg_distance_km NUMERIC(6, 2) NOT NULL DEFAULT 5.00,
  congestion_factor NUMERIC(5, 3) NOT NULL DEFAULT 1.000,
  base_sla_min INT NOT NULL DEFAULT 45,
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS logistics_contracts (
  id SERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  contract_code TEXT NOT NULL UNIQUE,
  client_name TEXT NOT NULL,
  industry TEXT NOT NULL,
  monthly_min_shipments INT NOT NULL DEFAULT 300,
  rate_per_parcel NUMERIC(10, 4) NOT NULL DEFAULT 7.5000,
  sla_target_pct NUMERIC(5, 2) NOT NULL DEFAULT 94.00,
  start_day INT NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS fleet_maintenance_events (
  id BIGSERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  sim_day INT NOT NULL,
  vehicle_code TEXT NOT NULL,
  maintenance_type TEXT NOT NULL,
  downtime_hours NUMERIC(6, 2) NOT NULL DEFAULT 4.00,
  cost NUMERIC(12, 4) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'completed'
);

CREATE INDEX IF NOT EXISTS idx_fme_biz_day ON fleet_maintenance_events(business_id, sim_day);

-- 4. Banking Branches, Loan Repayment Schedules & Expanded Customer Tx Types
CREATE TABLE IF NOT EXISTS bank_branches (
  id SERIAL PRIMARY KEY,
  bank_business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  branch_code TEXT NOT NULL UNIQUE,
  branch_name TEXT NOT NULL,
  district TEXT NOT NULL,
  manager_name TEXT NOT NULL,
  opening_deposits NUMERIC(14, 4) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true
);

ALTER TABLE bank_accounts
  ADD COLUMN IF NOT EXISTS branch_id INT REFERENCES bank_branches(id) ON DELETE SET NULL;

ALTER TABLE bank_loans
  ADD COLUMN IF NOT EXISTS branch_id INT REFERENCES bank_branches(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS bank_loan_schedules (
  id BIGSERIAL PRIMARY KEY,
  loan_id BIGINT NOT NULL REFERENCES bank_loans(id) ON DELETE CASCADE,
  installment_no INT NOT NULL,
  due_day INT NOT NULL,
  scheduled_principal NUMERIC(14, 4) NOT NULL,
  scheduled_interest NUMERIC(14, 4) NOT NULL,
  paid_amount NUMERIC(14, 4) NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('paid', 'due', 'overdue', 'defaulted')),
  UNIQUE(loan_id, installment_no)
);

CREATE INDEX IF NOT EXISTS idx_bls_loan ON bank_loan_schedules(loan_id, due_day);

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
      'loan_recovery',
      'deposit_inflow',
      'withdrawal_outflow',
      'treasury_transfer'
    )
  );

-- 5. Four New Star Schema Analytical Views
CREATE OR REPLACE VIEW v_supplier_reliability_summary AS
SELECT
  s.business_id,
  b.slug,
  b.brand_name,
  b.sector,
  s.supplier_code,
  s.name AS supplier_name,
  s.category,
  s.lead_time_days,
  ROUND(s.reliability_pct::numeric, 2) AS target_reliability_pct,
  COUNT(po.id)::INT AS po_count,
  COALESCE(SUM(CASE WHEN po.on_time THEN 1 ELSE 0 END), 0)::INT AS on_time_pos,
  ROUND(
    COALESCE(
      100.0 * SUM(CASE WHEN po.on_time THEN 1 ELSE 0 END) / NULLIF(COUNT(po.id), 0),
      s.reliability_pct
    )::numeric,
    2
  ) AS actual_on_time_pct,
  ROUND(COALESCE(AVG(po.fill_rate_pct), 100.0)::numeric, 2) AS avg_fill_rate_pct,
  ROUND(COALESCE(SUM(po.total_cost), 0)::numeric, 2) AS total_procurement_spend,
  ROUND(COALESCE(AVG(GREATEST(0, po.received_day - po.expected_day)), 0)::numeric, 2) AS avg_delay_days
FROM suppliers s
JOIN businesses b ON b.id = s.business_id
LEFT JOIN purchase_orders po ON po.supplier_id = s.id
GROUP BY
  s.id, s.business_id, b.slug, b.brand_name, b.sector,
  s.supplier_code, s.name, s.category, s.lead_time_days, s.reliability_pct
ORDER BY b.slug, s.supplier_code;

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
 AND MOD(sh.id, rs.route_cnt) = rs.slot_idx
GROUP BY
  rs.id, rs.business_id, b.slug, rs.route_code, rs.zone_name,
  rs.avg_distance_km, rs.congestion_factor, rs.base_sla_min
ORDER BY rs.route_code;

CREATE OR REPLACE VIEW v_bank_branch_performance AS
WITH acc_agg AS (
  SELECT
    branch_id,
    COUNT(*)::INT AS account_count,
    COALESCE(SUM(balance), 0) AS total_deposits
  FROM bank_accounts
  WHERE branch_id IS NOT NULL
  GROUP BY branch_id
),
loan_agg AS (
  SELECT
    branch_id,
    COUNT(*)::INT AS loan_count,
    SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END)::INT AS active_loans,
    SUM(CASE WHEN status = 'npl_90' THEN 1 ELSE 0 END)::INT AS npl_loans,
    COALESCE(SUM(outstanding_balance), 0) AS total_loan_balance,
    COALESCE(SUM(CASE WHEN status = 'npl_90' THEN outstanding_balance ELSE 0 END), 0) AS npl_balance,
    COALESCE(SUM(cumulative_interest_paid), 0) AS cumulative_interest_earned
  FROM bank_loans
  WHERE branch_id IS NOT NULL
  GROUP BY branch_id
)
SELECT
  br.bank_business_id,
  br.id AS branch_id,
  br.branch_code,
  br.branch_name,
  br.district,
  br.manager_name,
  COALESCE(a.account_count, 0)::INT AS account_count,
  ROUND(COALESCE(a.total_deposits, 0)::numeric, 2) AS total_deposits,
  COALESCE(l.loan_count, 0)::INT AS loan_count,
  COALESCE(l.active_loans, 0)::INT AS active_loans,
  COALESCE(l.npl_loans, 0)::INT AS npl_loans,
  ROUND(COALESCE(l.total_loan_balance, 0)::numeric, 2) AS total_loan_balance,
  ROUND(COALESCE(l.npl_balance, 0)::numeric, 2) AS npl_balance,
  ROUND(
    COALESCE(
      100.0 * COALESCE(l.total_loan_balance, 0) / NULLIF(COALESCE(a.total_deposits, 0), 0),
      0
    )::numeric,
    2
  ) AS branch_ldr_pct,
  ROUND(
    COALESCE(
      100.0 * COALESCE(l.npl_balance, 0) / NULLIF(COALESCE(l.total_loan_balance, 0), 0),
      0
    )::numeric,
    2
  ) AS branch_npl_pct,
  ROUND(COALESCE(l.cumulative_interest_earned, 0)::numeric, 2) AS cumulative_interest_earned
FROM bank_branches br
LEFT JOIN acc_agg a ON a.branch_id = br.id
LEFT JOIN loan_agg l ON l.branch_id = br.id
ORDER BY br.branch_code;

CREATE OR REPLACE VIEW v_bank_repayment_schedule_health AS
SELECT
  l.bank_business_id,
  COALESCE(br.branch_code, 'UNASSIGNED') AS branch_code,
  COALESCE(br.branch_name, 'Central Book') AS branch_name,
  l.risk_tier,
  s.status AS schedule_status,
  COUNT(*)::INT AS installment_count,
  ROUND(COALESCE(SUM(s.scheduled_principal), 0)::numeric, 2) AS total_scheduled_principal,
  ROUND(COALESCE(SUM(s.scheduled_interest), 0)::numeric, 2) AS total_scheduled_interest,
  ROUND(COALESCE(SUM(s.paid_amount), 0)::numeric, 2) AS total_paid_amount,
  ROUND(
    COALESCE(
      100.0 * SUM(s.paid_amount) / NULLIF(SUM(s.scheduled_principal + s.scheduled_interest), 0),
      0
    )::numeric,
    2
  ) AS collection_rate_pct
FROM bank_loan_schedules s
JOIN bank_loans l ON l.id = s.loan_id
LEFT JOIN bank_branches br ON br.id = l.branch_id
GROUP BY l.bank_business_id, br.branch_code, br.branch_name, l.risk_tier, s.status
ORDER BY branch_code, l.risk_tier, s.status;
