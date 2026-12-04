-- F&B Sector Extension (Coffee & Restaurant)
CREATE TABLE IF NOT EXISTS ingredients (
  id BIGSERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  unit TEXT NOT NULL,
  unit_cost NUMERIC(12, 4) NOT NULL,
  shelf_life_days INT NOT NULL,
  reorder_point NUMERIC(12, 4) NOT NULL,
  par_level NUMERIC(12, 4) NOT NULL
);

CREATE TABLE IF NOT EXISTS product_recipes (
  product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  ingredient_id BIGINT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
  qty_per_unit NUMERIC(12, 4) NOT NULL CHECK (qty_per_unit > 0),
  PRIMARY KEY (product_id, ingredient_id)
);

CREATE TABLE IF NOT EXISTS inventory_lots (
  id BIGSERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  ingredient_id BIGINT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
  lot_code TEXT NOT NULL UNIQUE,
  received_day INT NOT NULL,
  expires_day INT NOT NULL,
  qty_received NUMERIC(12, 4) NOT NULL,
  qty_remaining NUMERIC(12, 4) NOT NULL,
  unit_cost NUMERIC(12, 4) NOT NULL,
  spoiled_qty NUMERIC(12, 4) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS staff_shifts (
  id BIGSERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  sim_day INT NOT NULL,
  shift_name TEXT NOT NULL,
  start_hour INT NOT NULL,
  end_hour INT NOT NULL,
  staff_count INT NOT NULL,
  hourly_wage NUMERIC(10, 4) NOT NULL,
  total_wage_cost NUMERIC(12, 4) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS hourly_queue_metrics (
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  sim_day INT NOT NULL,
  hour_of_day INT NOT NULL CHECK (hour_of_day BETWEEN 0 AND 23),
  arrivals INT NOT NULL DEFAULT 0,
  served INT NOT NULL DEFAULT 0,
  abandoned INT NOT NULL DEFAULT 0,
  avg_wait_min NUMERIC(6, 2) NOT NULL DEFAULT 0,
  seat_utilization_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  PRIMARY KEY (business_id, sim_day, hour_of_day)
);

-- Clothing Sector Extension
CREATE TABLE IF NOT EXISTS product_variants (
  id BIGSERIAL PRIMARY KEY,
  product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  variant_sku TEXT NOT NULL UNIQUE,
  size_label TEXT NOT NULL CHECK (size_label IN ('S', 'M', 'L', 'XL')),
  color_name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS variant_inventory (
  variant_id BIGINT PRIMARY KEY REFERENCES product_variants(id) ON DELETE CASCADE,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  qty_on_hand INT NOT NULL DEFAULT 0,
  last_restock_day INT NOT NULL DEFAULT 0,
  days_on_hand INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS order_returns (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  variant_id BIGINT REFERENCES product_variants(id) ON DELETE SET NULL,
  sim_day INT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('size_mismatch', 'fit_preference', 'defect', 'changed_mind')),
  refund_amount NUMERIC(12, 4) NOT NULL,
  restockable BOOLEAN NOT NULL DEFAULT true,
  write_off_cost NUMERIC(12, 4) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS markdown_campaigns (
  id BIGSERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  product_id BIGINT REFERENCES products(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  discount_pct NUMERIC(5, 2) NOT NULL,
  start_day INT NOT NULL,
  end_day INT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true
);

-- Logistics Sector Extension (Cairn Courier Co.)
CREATE TABLE IF NOT EXISTS shipments (
  id BIGSERIAL PRIMARY KEY,
  courier_business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  source_business_id INT REFERENCES businesses(id) ON DELETE SET NULL,
  source_order_id BIGINT REFERENCES orders(id) ON DELETE SET NULL,
  sim_day INT NOT NULL,
  dispatch_hour INT NOT NULL CHECK (dispatch_hour BETWEEN 0 AND 23),
  is_intercompany BOOLEAN NOT NULL DEFAULT false,
  distance_km NUMERIC(6, 2) NOT NULL,
  shipping_fee NUMERIC(12, 4) NOT NULL,
  driver_cost NUMERIC(12, 4) NOT NULL,
  fuel_cost NUMERIC(12, 4) NOT NULL,
  sla_target_min INT NOT NULL,
  actual_min INT NOT NULL,
  is_late BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'delivered' CHECK (status IN ('queued', 'in_transit', 'delivered', 'failed'))
);

CREATE TABLE IF NOT EXISTS fleet_daily_capacity (
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  sim_day INT NOT NULL,
  active_drivers INT NOT NULL,
  max_deliveries_per_day INT NOT NULL,
  total_dispatched INT NOT NULL DEFAULT 0,
  on_time_rate_pct NUMERIC(5, 2) NOT NULL DEFAULT 100.00,
  PRIMARY KEY (business_id, sim_day)
);

-- Commercial Banking Sector Extension (Sterling & Vale Bank)
CREATE TABLE IF NOT EXISTS bank_accounts (
  id BIGSERIAL PRIMARY KEY,
  bank_business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  account_code TEXT NOT NULL UNIQUE,
  account_scope TEXT NOT NULL CHECK (account_scope IN ('internal_subsidiary', 'external_retail', 'external_sme')),
  owner_business_id INT REFERENCES businesses(id) ON DELETE SET NULL,
  owner_name TEXT NOT NULL,
  balance NUMERIC(14, 4) NOT NULL DEFAULT 0,
  interest_rate_apy NUMERIC(6, 4) NOT NULL DEFAULT 0.0250,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'frozen', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bank_loans (
  id BIGSERIAL PRIMARY KEY,
  bank_business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  loan_code TEXT NOT NULL UNIQUE,
  loan_scope TEXT NOT NULL CHECK (loan_scope IN ('internal_credit_line', 'external_sme')),
  borrower_business_id INT REFERENCES businesses(id) ON DELETE SET NULL,
  borrower_name TEXT NOT NULL,
  risk_tier TEXT NOT NULL CHECK (risk_tier IN ('Prime', 'Standard', 'Subprime')),
  principal NUMERIC(14, 4) NOT NULL,
  outstanding_balance NUMERIC(14, 4) NOT NULL,
  interest_rate_apy NUMERIC(6, 4) NOT NULL,
  originated_day INT NOT NULL DEFAULT 0,
  days_past_due INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'delinquent_30', 'npl_90', 'written_off', 'repaid')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bank_daily_transactions (
  id BIGSERIAL PRIMARY KEY,
  bank_business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  sim_day INT NOT NULL,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('mdr_fee_income', 'loan_interest_income', 'deposit_interest_expense', 'loan_loss_provision', 'principal_repayment')),
  is_intercompany BOOLEAN NOT NULL DEFAULT false,
  counterparty_business_id INT REFERENCES businesses(id) ON DELETE SET NULL,
  loan_id BIGINT REFERENCES bank_loans(id) ON DELETE SET NULL,
  amount NUMERIC(14, 4) NOT NULL,
  memo TEXT
);

CREATE TABLE IF NOT EXISTS bank_daily_ratios (
  bank_business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  sim_day INT NOT NULL,
  total_deposits NUMERIC(14, 4) NOT NULL DEFAULT 0,
  total_loans NUMERIC(14, 4) NOT NULL DEFAULT 0,
  npl_balance NUMERIC(14, 4) NOT NULL DEFAULT 0,
  nim_pct NUMERIC(6, 3) NOT NULL DEFAULT 0,
  ldr_pct NUMERIC(6, 2) NOT NULL DEFAULT 0,
  npl_ratio_pct NUMERIC(6, 3) NOT NULL DEFAULT 0,
  fee_income_share_pct NUMERIC(6, 2) NOT NULL DEFAULT 0,
  PRIMARY KEY (bank_business_id, sim_day)
);

CREATE INDEX IF NOT EXISTS idx_shipments_sim_day_source ON shipments(sim_day, source_business_id);
CREATE INDEX IF NOT EXISTS idx_bank_loans_risk_tier_status ON bank_loans(risk_tier, status);
CREATE INDEX IF NOT EXISTS idx_hourly_queue_metrics_business_day ON hourly_queue_metrics(business_id, sim_day);
