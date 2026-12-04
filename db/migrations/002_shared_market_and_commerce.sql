CREATE TABLE IF NOT EXISTS market_customers (
  id BIGSERIAL PRIMARY KEY,
  customer_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  customer_segment TEXT NOT NULL CHECK (
    customer_segment IN (
      'commuter',
      'craft_enthusiast',
      'premium_lounge',
      'family_diner',
      'style_minimalist',
      'drop_collector',
      'sme_owner'
    )
  ),
  price_sensitivity NUMERIC(5, 4) NOT NULL,
  wait_tolerance_min INT NOT NULL,
  delivery_preference NUMERIC(5, 4) NOT NULL,
  apparel_size_pref TEXT NOT NULL CHECK (apparel_size_pref IN ('S', 'M', 'L', 'XL')),
  credit_score_tier TEXT NOT NULL CHECK (credit_score_tier IN ('Prime', 'Standard', 'Subprime')),
  acquired_day INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS customer_brand_affinity (
  customer_id BIGINT NOT NULL REFERENCES market_customers(id) ON DELETE CASCADE,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  affinity_score NUMERIC(6, 4) NOT NULL DEFAULT 0.5000,
  satisfaction_ema NUMERIC(5, 4) NOT NULL DEFAULT 4.2000,
  total_orders INT NOT NULL DEFAULT 0,
  last_visit_day INT,
  churn_risk NUMERIC(5, 4) NOT NULL DEFAULT 0.1500,
  PRIMARY KEY (customer_id, business_id)
);

CREATE TABLE IF NOT EXISTS products (
  id BIGSERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  base_price NUMERIC(12, 4) NOT NULL,
  unit_cost NUMERIC(12, 4) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS orders (
  id BIGSERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  customer_id BIGINT REFERENCES market_customers(id) ON DELETE SET NULL,
  sim_day INT NOT NULL,
  order_hour INT NOT NULL CHECK (order_hour BETWEEN 0 AND 23),
  channel TEXT NOT NULL CHECK (
    channel IN (
      'in_store',
      'dine_in',
      'pickup',
      'delivery',
      'online',
      'internal_b2b',
      'external_3pl',
      'bank_service'
    )
  ),
  payment_method TEXT NOT NULL CHECK (
    payment_method IN ('cash', 'card', 'digital_wallet', 'bank_transfer')
  ),
  subtotal NUMERIC(12, 4) NOT NULL DEFAULT 0,
  discount NUMERIC(12, 4) NOT NULL DEFAULT 0,
  tax NUMERIC(12, 4) NOT NULL DEFAULT 0,
  shipping_fee NUMERIC(12, 4) NOT NULL DEFAULT 0,
  mdr_fee NUMERIC(12, 4) NOT NULL DEFAULT 0,
  total_paid NUMERIC(12, 4) NOT NULL DEFAULT 0,
  cogs_total NUMERIC(12, 4) NOT NULL DEFAULT 0,
  is_intercompany BOOLEAN NOT NULL DEFAULT false,
  counterparty_business_id INT REFERENCES businesses(id) ON DELETE SET NULL,
  satisfaction_score NUMERIC(4, 2),
  created_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS order_items (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  variant_id BIGINT,
  quantity INT NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12, 4) NOT NULL,
  unit_cost NUMERIC(12, 4) NOT NULL,
  line_total NUMERIC(12, 4) NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_business_pnl (
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  sim_day INT NOT NULL,
  sim_date DATE NOT NULL,
  orders_count INT NOT NULL DEFAULT 0,
  gross_revenue NUMERIC(14, 4) NOT NULL DEFAULT 0,
  discounts NUMERIC(14, 4) NOT NULL DEFAULT 0,
  net_revenue NUMERIC(14, 4) NOT NULL DEFAULT 0,
  intercompany_revenue NUMERIC(14, 4) NOT NULL DEFAULT 0,
  cogs NUMERIC(14, 4) NOT NULL DEFAULT 0,
  waste_and_returns_cost NUMERIC(14, 4) NOT NULL DEFAULT 0,
  labor_cost NUMERIC(14, 4) NOT NULL DEFAULT 0,
  rent_and_overhead NUMERIC(14, 4) NOT NULL DEFAULT 0,
  marketing_cost NUMERIC(14, 4) NOT NULL DEFAULT 0,
  shipping_expense NUMERIC(14, 4) NOT NULL DEFAULT 0,
  bank_fees_and_interest NUMERIC(14, 4) NOT NULL DEFAULT 0,
  intercompany_expense NUMERIC(14, 4) NOT NULL DEFAULT 0,
  net_profit NUMERIC(14, 4) NOT NULL DEFAULT 0,
  ending_cash NUMERIC(14, 4) NOT NULL DEFAULT 0,
  accounting_drift NUMERIC(14, 4) NOT NULL DEFAULT 0,
  PRIMARY KEY (business_id, sim_day)
);

CREATE TABLE IF NOT EXISTS ledger_entries (
  id BIGSERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  sim_day INT NOT NULL,
  account_code TEXT NOT NULL,
  account_name TEXT NOT NULL,
  debit NUMERIC(14, 4) NOT NULL DEFAULT 0,
  credit NUMERIC(14, 4) NOT NULL DEFAULT 0,
  is_intercompany BOOLEAN NOT NULL DEFAULT false,
  counterparty_business_id INT REFERENCES businesses(id) ON DELETE SET NULL,
  elimination_category TEXT,
  memo TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_business_sim_day ON orders(business_id, sim_day);
CREATE INDEX IF NOT EXISTS idx_ledger_entries_business_sim_day ON ledger_entries(business_id, sim_day);
CREATE INDEX IF NOT EXISTS idx_customer_brand_affinity_business_id ON customer_brand_affinity(business_id);
