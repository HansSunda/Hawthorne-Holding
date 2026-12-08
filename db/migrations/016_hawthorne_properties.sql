-- 016_hawthorne_properties.sql
-- Phase 1: Hawthorne Properties Group (real_estate) schema & 11 Star Schema / analytics views.
-- Non-destructive to all existing 9 subsidiaries and historical simulation records.

-- 1. Expand businesses sector constraint & operating parameters
ALTER TABLE businesses
  DROP CONSTRAINT IF EXISTS businesses_sector_check;

ALTER TABLE businesses
  ADD CONSTRAINT businesses_sector_check CHECK (
    sector IN ('coffee', 'restaurant', 'clothing', 'logistics', 'banking', 'real_estate')
  );

ALTER TABLE business_operating_params
  ADD COLUMN IF NOT EXISTS rent_rate_multiplier NUMERIC(6, 4) NOT NULL DEFAULT 1.0000,
  ADD COLUMN IF NOT EXISTS sale_price_multiplier NUMERIC(6, 4) NOT NULL DEFAULT 1.0000,
  ADD COLUMN IF NOT EXISTS lease_incentive_pct NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS daily_maintenance_budget NUMERIC(12, 2) NOT NULL DEFAULT 450.00,
  ADD COLUMN IF NOT EXISTS daily_facility_budget NUMERIC(12, 2) NOT NULL DEFAULT 320.00,
  ADD COLUMN IF NOT EXISTS daily_security_budget NUMERIC(12, 2) NOT NULL DEFAULT 220.00,
  ADD COLUMN IF NOT EXISTS occupancy_strategy TEXT NOT NULL DEFAULT 'balanced';

-- 2. Core Real Estate Tables
CREATE TABLE IF NOT EXISTS properties (
  id SERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  property_code TEXT NOT NULL UNIQUE,
  property_name TEXT NOT NULL,
  division TEXT NOT NULL CHECK (division IN ('commercial', 'development', 'residential')),
  property_category TEXT NOT NULL CHECK (
    property_category IN (
      'office_building',
      'shopping_center',
      'retail_space',
      'commercial_complex',
      'industrial_warehouse',
      'apartment',
      'residential_complex',
      'townhouse',
      'land_parcel'
    )
  ),
  location TEXT NOT NULL,
  acquisition_day INT NOT NULL DEFAULT 0,
  acquisition_date DATE NOT NULL DEFAULT '2026-01-01',
  acquisition_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
  land_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  building_cost_basis NUMERIC(14, 2) NOT NULL DEFAULT 0,
  accumulated_depreciation NUMERIC(14, 2) NOT NULL DEFAULT 0,
  current_book_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  estimated_market_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  useful_life_years INT NOT NULL DEFAULT 30,
  total_units INT NOT NULL DEFAULT 1,
  occupied_units INT NOT NULL DEFAULT 0,
  for_sale_units INT NOT NULL DEFAULT 0,
  sold_units INT NOT NULL DEFAULT 0,
  rentable_sqm NUMERIC(12, 2) NOT NULL DEFAULT 0,
  base_monthly_rent_per_unit NUMERIC(12, 2) NOT NULL DEFAULT 0,
  service_charge_per_unit NUMERIC(12, 2) NOT NULL DEFAULT 0,
  monthly_parking_income NUMERIC(12, 2) NOT NULL DEFAULT 0,
  monthly_opex_budget NUMERIC(12, 2) NOT NULL DEFAULT 0,
  asking_sale_price_per_unit NUMERIC(14, 2) NOT NULL DEFAULT 0,
  listing_status TEXT NOT NULL DEFAULT 'leased' CHECK (
    listing_status IN ('leased', 'for_lease', 'for_sale', 'under_development', 'sold', 'held')
  ),
  status TEXT NOT NULL DEFAULT 'active' CHECK (
    status IN ('active', 'under_development', 'sold', 'inactive')
  ),
  is_simulated_assumption BOOLEAN NOT NULL DEFAULT true,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS property_acquisition_market (
  id SERIAL PRIMARY KEY,
  listing_code TEXT NOT NULL UNIQUE,
  property_name TEXT NOT NULL,
  division TEXT NOT NULL CHECK (division IN ('commercial', 'development', 'residential')),
  property_category TEXT NOT NULL CHECK (
    property_category IN (
      'office_building',
      'shopping_center',
      'retail_space',
      'commercial_complex',
      'industrial_warehouse',
      'apartment',
      'residential_complex',
      'townhouse',
      'land_parcel'
    )
  ),
  location TEXT NOT NULL,
  asking_price NUMERIC(14, 2) NOT NULL,
  land_share_pct NUMERIC(5, 2) NOT NULL DEFAULT 30.00,
  total_units INT NOT NULL DEFAULT 1,
  rentable_sqm NUMERIC(12, 2) NOT NULL DEFAULT 0,
  est_monthly_rent_per_unit NUMERIC(12, 2) NOT NULL DEFAULT 0,
  est_monthly_opex NUMERIC(12, 2) NOT NULL DEFAULT 0,
  est_cap_rate_pct NUMERIC(5, 2) NOT NULL DEFAULT 7.00,
  is_available BOOLEAN NOT NULL DEFAULT true,
  acquired_property_id INT REFERENCES properties(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS property_tenants (
  id SERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  tenant_code TEXT NOT NULL UNIQUE,
  tenant_name TEXT NOT NULL,
  tenant_type TEXT NOT NULL CHECK (
    tenant_type IN ('corporate', 'retail', 'industrial', 'residential', 'intercompany')
  ),
  industry TEXT NOT NULL DEFAULT 'Commercial',
  linked_business_id INT REFERENCES businesses(id) ON DELETE SET NULL,
  credit_rating TEXT NOT NULL DEFAULT 'A' CHECK (credit_rating IN ('AAA', 'AA', 'A', 'BBB', 'BB')),
  payment_reliability NUMERIC(5, 4) NOT NULL DEFAULT 0.9600,
  contact_email TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS property_leases (
  id BIGSERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  property_id INT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  tenant_id INT NOT NULL REFERENCES property_tenants(id) ON DELETE CASCADE,
  lease_code TEXT NOT NULL UNIQUE,
  units_leased INT NOT NULL CHECK (units_leased > 0),
  monthly_rent NUMERIC(12, 2) NOT NULL,
  monthly_service_charge NUMERIC(12, 2) NOT NULL DEFAULT 0,
  security_deposit NUMERIC(12, 2) NOT NULL DEFAULT 0,
  start_day INT NOT NULL,
  end_day INT NOT NULL,
  duration_months INT NOT NULL DEFAULT 12,
  is_intercompany BOOLEAN NOT NULL DEFAULT false,
  counterparty_business_id INT REFERENCES businesses(id) ON DELETE SET NULL,
  arrears_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  days_overdue INT NOT NULL DEFAULT 0,
  renewal_count INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (
    status IN ('active', 'expiring_soon', 'expired', 'terminated', 'pending')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS property_rental_transactions (
  id BIGSERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  property_id INT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  lease_id BIGINT REFERENCES property_leases(id) ON DELETE SET NULL,
  tenant_id INT REFERENCES property_tenants(id) ON DELETE SET NULL,
  sim_day INT NOT NULL,
  sim_date DATE NOT NULL,
  rent_billed NUMERIC(12, 4) NOT NULL DEFAULT 0,
  service_charge_billed NUMERIC(12, 4) NOT NULL DEFAULT 0,
  parking_income NUMERIC(12, 4) NOT NULL DEFAULT 0,
  management_fee NUMERIC(12, 4) NOT NULL DEFAULT 0,
  amount_collected NUMERIC(12, 4) NOT NULL DEFAULT 0,
  arrears_delta NUMERIC(12, 4) NOT NULL DEFAULT 0,
  is_intercompany BOOLEAN NOT NULL DEFAULT false,
  payment_status TEXT NOT NULL DEFAULT 'paid' CHECK (payment_status IN ('paid', 'partial', 'overdue'))
);

CREATE TABLE IF NOT EXISTS development_projects (
  id SERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  property_id INT REFERENCES properties(id) ON DELETE SET NULL,
  project_code TEXT NOT NULL UNIQUE,
  project_name TEXT NOT NULL,
  division TEXT NOT NULL CHECK (division IN ('commercial', 'development', 'residential')),
  property_type TEXT NOT NULL,
  location TEXT NOT NULL,
  contractor_name TEXT NOT NULL,
  land_acquisition_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
  construction_budget NUMERIC(14, 2) NOT NULL DEFAULT 0,
  actual_construction_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
  cip_inventory_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
  start_day INT NOT NULL,
  expected_completion_day INT NOT NULL,
  actual_completion_day INT,
  delay_days INT NOT NULL DEFAULT 0,
  construction_progress_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  total_units INT NOT NULL DEFAULT 1,
  units_sold INT NOT NULL DEFAULT 0,
  expected_selling_price NUMERIC(14, 2) NOT NULL DEFAULT 0,
  realized_sales_revenue NUMERIC(14, 2) NOT NULL DEFAULT 0,
  realized_cogs NUMERIC(14, 2) NOT NULL DEFAULT 0,
  expected_roi_pct NUMERIC(6, 2) NOT NULL DEFAULT 0,
  priority_level TEXT NOT NULL DEFAULT 'normal' CHECK (priority_level IN ('high', 'normal', 'low')),
  status TEXT NOT NULL DEFAULT 'planning' CHECK (
    status IN (
      'planning',
      'land_acquisition',
      'under_construction',
      'completed',
      'launched',
      'sold',
      'on_hold'
    )
  ),
  financing_loan_id BIGINT REFERENCES bank_loans(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS property_sales (
  id BIGSERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  property_id INT REFERENCES properties(id) ON DELETE SET NULL,
  project_id INT REFERENCES development_projects(id) ON DELETE SET NULL,
  sale_code TEXT NOT NULL UNIQUE,
  sim_day INT NOT NULL,
  sim_date DATE NOT NULL,
  buyer_name TEXT NOT NULL,
  unit_label TEXT NOT NULL,
  units_count INT NOT NULL DEFAULT 1,
  sale_price NUMERIC(14, 2) NOT NULL,
  cost_of_sales NUMERIC(14, 2) NOT NULL,
  development_profit NUMERIC(14, 2) NOT NULL,
  division TEXT NOT NULL CHECK (division IN ('commercial', 'development', 'residential')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS property_maintenance_logs (
  id BIGSERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  property_id INT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  sim_day INT NOT NULL,
  sim_date DATE NOT NULL,
  maintenance_type TEXT NOT NULL,
  category TEXT NOT NULL CHECK (
    category IN ('preventive', 'corrective', 'capital_improvement', 'facility', 'security', 'utilities')
  ),
  vendor_name TEXT NOT NULL,
  cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('scheduled', 'in_progress', 'completed')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS property_daily_metrics (
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  property_id INT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  sim_day INT NOT NULL,
  sim_date DATE NOT NULL,
  total_units INT NOT NULL DEFAULT 0,
  occupied_units INT NOT NULL DEFAULT 0,
  vacant_units INT NOT NULL DEFAULT 0,
  occupancy_rate_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  rental_revenue NUMERIC(12, 4) NOT NULL DEFAULT 0,
  service_and_parking_revenue NUMERIC(12, 4) NOT NULL DEFAULT 0,
  sales_revenue NUMERIC(14, 4) NOT NULL DEFAULT 0,
  operating_expenses NUMERIC(12, 4) NOT NULL DEFAULT 0,
  maintenance_cost NUMERIC(12, 4) NOT NULL DEFAULT 0,
  noi NUMERIC(14, 4) NOT NULL DEFAULT 0,
  depreciation_expense NUMERIC(12, 4) NOT NULL DEFAULT 0,
  book_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  estimated_market_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  arrears_outstanding NUMERIC(12, 2) NOT NULL DEFAULT 0,
  PRIMARY KEY (property_id, sim_day)
);

CREATE TABLE IF NOT EXISTS property_financing (
  id SERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  property_id INT REFERENCES properties(id) ON DELETE SET NULL,
  project_id INT REFERENCES development_projects(id) ON DELETE SET NULL,
  bank_loan_id BIGINT REFERENCES bank_loans(id) ON DELETE SET NULL,
  facility_code TEXT NOT NULL UNIQUE,
  facility_type TEXT NOT NULL CHECK (
    facility_type IN (
      'acquisition_loan',
      'construction_loan',
      'commercial_mortgage',
      'refinancing',
      'working_capital'
    )
  ),
  lender_name TEXT NOT NULL,
  is_intercompany_bank BOOLEAN NOT NULL DEFAULT true,
  principal_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  outstanding_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
  interest_rate_apy NUMERIC(6, 4) NOT NULL DEFAULT 0.0650,
  collateral_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  ltv_pct NUMERIC(6, 2) NOT NULL DEFAULT 0,
  dscr_at_origination NUMERIC(6, 2) NOT NULL DEFAULT 1.25,
  originated_day INT NOT NULL DEFAULT 0,
  maturity_day INT NOT NULL DEFAULT 1825,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'repaid', 'refinanced')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS property_balance_sheet_daily (
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  sim_day INT NOT NULL,
  sim_date DATE NOT NULL,
  cash_balance NUMERIC(14, 4) NOT NULL DEFAULT 0,
  accounts_receivable NUMERIC(14, 4) NOT NULL DEFAULT 0,
  cip_development_inventory NUMERIC(14, 4) NOT NULL DEFAULT 0,
  gross_property_assets NUMERIC(14, 4) NOT NULL DEFAULT 0,
  accumulated_depreciation NUMERIC(14, 4) NOT NULL DEFAULT 0,
  net_property_assets NUMERIC(14, 4) NOT NULL DEFAULT 0,
  total_assets NUMERIC(14, 4) NOT NULL DEFAULT 0,
  accounts_payable NUMERIC(14, 4) NOT NULL DEFAULT 0,
  security_deposits_liability NUMERIC(14, 4) NOT NULL DEFAULT 0,
  total_debt NUMERIC(14, 4) NOT NULL DEFAULT 0,
  intercompany_bank_debt NUMERIC(14, 4) NOT NULL DEFAULT 0,
  total_liabilities NUMERIC(14, 4) NOT NULL DEFAULT 0,
  paid_in_equity NUMERIC(14, 4) NOT NULL DEFAULT 0,
  retained_earnings NUMERIC(14, 4) NOT NULL DEFAULT 0,
  total_equity NUMERIC(14, 4) NOT NULL DEFAULT 0,
  balance_sheet_imbalance NUMERIC(14, 4) NOT NULL DEFAULT 0,
  operating_cash_flow NUMERIC(14, 4) NOT NULL DEFAULT 0,
  investing_cash_flow NUMERIC(14, 4) NOT NULL DEFAULT 0,
  financing_cash_flow NUMERIC(14, 4) NOT NULL DEFAULT 0,
  estimated_portfolio_market_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  PRIMARY KEY (business_id, sim_day)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_prop_rental_tx_biz_day
  ON property_rental_transactions(business_id, sim_day);
CREATE INDEX IF NOT EXISTS idx_prop_maint_biz_day
  ON property_maintenance_logs(business_id, sim_day);
CREATE INDEX IF NOT EXISTS idx_prop_daily_metrics_biz_day
  ON property_daily_metrics(business_id, sim_day);
CREATE INDEX IF NOT EXISTS idx_prop_sales_biz_day
  ON property_sales(business_id, sim_day);
CREATE INDEX IF NOT EXISTS idx_prop_leases_prop_status
  ON property_leases(property_id, status);

-- 3. 11 Star Schema & Real Estate Analytical Views
CREATE OR REPLACE VIEW dim_property AS
SELECT
  p.id AS property_id,
  p.business_id,
  b.slug AS business_slug,
  p.property_code,
  p.property_name,
  p.division,
  p.property_category,
  p.location,
  p.acquisition_day,
  p.acquisition_date,
  p.acquisition_cost,
  p.land_value,
  p.building_cost_basis,
  p.accumulated_depreciation,
  p.current_book_value,
  p.estimated_market_value,
  p.useful_life_years,
  p.total_units,
  p.occupied_units,
  GREATEST(0, p.total_units - p.occupied_units)::INT AS vacant_units,
  p.rentable_sqm,
  p.base_monthly_rent_per_unit,
  p.service_charge_per_unit,
  p.monthly_parking_income,
  p.monthly_opex_budget,
  p.listing_status,
  p.status,
  p.is_simulated_assumption
FROM properties p
JOIN businesses b ON b.id = p.business_id;

CREATE OR REPLACE VIEW dim_property_tenant AS
SELECT
  t.id AS tenant_id,
  t.business_id,
  b.slug AS business_slug,
  t.tenant_code,
  t.tenant_name,
  t.tenant_type,
  t.industry,
  t.linked_business_id,
  cp.slug AS linked_business_slug,
  t.credit_rating,
  t.payment_reliability
FROM property_tenants t
JOIN businesses b ON b.id = t.business_id
LEFT JOIN businesses cp ON cp.id = t.linked_business_id;

CREATE OR REPLACE VIEW dim_development_project AS
SELECT
  dp.id AS project_id,
  dp.business_id,
  b.slug AS business_slug,
  dp.property_id,
  dp.project_code,
  dp.project_name,
  dp.division,
  dp.property_type,
  dp.location,
  dp.contractor_name,
  dp.land_acquisition_cost,
  dp.construction_budget,
  dp.actual_construction_cost,
  dp.cip_inventory_balance,
  dp.start_day,
  dp.expected_completion_day,
  dp.actual_completion_day,
  dp.delay_days,
  dp.construction_progress_pct,
  dp.total_units,
  dp.units_sold,
  dp.expected_selling_price,
  dp.realized_sales_revenue,
  dp.realized_cogs,
  dp.expected_roi_pct,
  dp.priority_level,
  dp.status,
  dp.financing_loan_id
FROM development_projects dp
JOIN businesses b ON b.id = dp.business_id;

CREATE OR REPLACE VIEW fact_property_daily_performance AS
SELECT
  m.business_id,
  b.slug AS business_slug,
  m.property_id,
  p.property_code,
  p.property_name,
  p.division,
  p.property_category,
  m.sim_day,
  m.sim_date,
  m.total_units,
  m.occupied_units,
  m.vacant_units,
  m.occupancy_rate_pct,
  m.rental_revenue,
  m.service_and_parking_revenue,
  m.sales_revenue,
  m.operating_expenses,
  m.maintenance_cost,
  m.noi,
  m.depreciation_expense,
  m.book_value,
  m.estimated_market_value,
  m.arrears_outstanding
FROM property_daily_metrics m
JOIN properties p ON p.id = m.property_id
JOIN businesses b ON b.id = m.business_id;

CREATE OR REPLACE VIEW fact_property_rental_ledger AS
SELECT
  rt.id AS rental_tx_id,
  rt.business_id,
  b.slug AS business_slug,
  rt.property_id,
  p.property_code,
  p.property_name,
  rt.lease_id,
  l.lease_code,
  rt.tenant_id,
  t.tenant_code,
  t.tenant_name,
  t.tenant_type,
  rt.sim_day,
  rt.sim_date,
  rt.rent_billed,
  rt.service_charge_billed,
  rt.parking_income,
  rt.management_fee,
  rt.amount_collected,
  rt.arrears_delta,
  rt.is_intercompany,
  rt.payment_status
FROM property_rental_transactions rt
JOIN businesses b ON b.id = rt.business_id
JOIN properties p ON p.id = rt.property_id
LEFT JOIN property_leases l ON l.id = rt.lease_id
LEFT JOIN property_tenants t ON t.id = rt.tenant_id;

CREATE OR REPLACE VIEW v_property_portfolio_summary AS
WITH latest_day AS (
  SELECT MAX(sim_day)::INT AS max_day FROM property_daily_metrics
),
trailing_30 AS (
  SELECT
    m.property_id,
    COUNT(*)::INT AS days_recorded,
    ROUND(COALESCE(SUM(m.rental_revenue + m.service_and_parking_revenue), 0), 2) AS trailing_30d_gross_income,
    ROUND(COALESCE(SUM(m.operating_expenses + m.maintenance_cost), 0), 2) AS trailing_30d_opex,
    ROUND(COALESCE(SUM(m.maintenance_cost), 0), 2) AS trailing_30d_maintenance,
    ROUND(COALESCE(SUM(m.noi), 0), 2) AS trailing_30d_noi,
    ROUND(COALESCE(AVG(m.occupancy_rate_pct), 0), 2) AS avg_30d_occupancy_pct
  FROM property_daily_metrics m
  CROSS JOIN latest_day ld
  WHERE m.sim_day > GREATEST(0, COALESCE(ld.max_day, 0) - 30)
  GROUP BY m.property_id
),
lease_arrears AS (
  SELECT
    property_id,
    ROUND(COALESCE(SUM(arrears_balance), 0), 2) AS arrears_balance,
    COUNT(*) FILTER (WHERE status IN ('active', 'expiring_soon'))::INT AS active_leases
  FROM property_leases
  GROUP BY property_id
)
SELECT
  p.id AS property_id,
  p.business_id,
  b.slug AS business_slug,
  p.property_code,
  p.property_name,
  p.division,
  p.property_category,
  p.location,
  p.acquisition_day,
  p.acquisition_date,
  p.acquisition_cost,
  p.current_book_value,
  p.estimated_market_value,
  ROUND(
    COALESCE(
      100.0 * (p.estimated_market_value - p.current_book_value) / NULLIF(p.current_book_value, 0),
      0
    ),
    2
  ) AS unrealized_appreciation_pct,
  p.total_units,
  p.occupied_units,
  GREATEST(0, p.total_units - p.occupied_units)::INT AS vacant_units,
  ROUND(
    COALESCE(100.0 * p.occupied_units / NULLIF(p.total_units, 0), 0),
    2
  ) AS occupancy_rate_pct,
  p.rentable_sqm,
  COALESCE(t30.trailing_30d_gross_income, 0.00) AS monthly_rental_income,
  COALESCE(t30.trailing_30d_opex, 0.00) AS monthly_operating_expenses,
  COALESCE(t30.trailing_30d_maintenance, 0.00) AS monthly_maintenance_cost,
  COALESCE(t30.trailing_30d_noi, 0.00) AS monthly_noi,
  ROUND(
    CASE
      WHEN COALESCE(t30.days_recorded, 0) > 0
        THEN (COALESCE(t30.trailing_30d_noi, 0) * 365.0 / t30.days_recorded)
      ELSE 0.00
    END,
    2
  ) AS annualized_noi,
  ROUND(
    COALESCE(
      100.0 * (
        CASE
          WHEN COALESCE(t30.days_recorded, 0) > 0
            THEN (COALESCE(t30.trailing_30d_noi, 0) * 365.0 / t30.days_recorded)
          ELSE 0
        END
      ) / NULLIF(p.estimated_market_value, 0),
      0
    ),
    2
  ) AS cap_rate_pct,
  ROUND(
    COALESCE(
      100.0 * (
        CASE
          WHEN COALESCE(t30.days_recorded, 0) > 0
            THEN (COALESCE(t30.trailing_30d_gross_income, 0) * 365.0 / t30.days_recorded)
          ELSE 0
        END
      ) / NULLIF(p.acquisition_cost, 0),
      0
    ),
    2
  ) AS rental_yield_pct,
  COALESCE(la.arrears_balance, 0.00) AS arrears_balance,
  COALESCE(la.active_leases, 0)::INT AS active_leases,
  p.listing_status,
  p.status,
  p.is_simulated_assumption
FROM properties p
JOIN businesses b ON b.id = p.business_id
LEFT JOIN trailing_30 t30 ON t30.property_id = p.id
LEFT JOIN lease_arrears la ON la.property_id = p.id
ORDER BY p.id ASC;

CREATE OR REPLACE VIEW v_property_division_pnl AS
WITH div_metrics AS (
  SELECT
    p.division,
    COUNT(DISTINCT p.id)::INT AS property_count,
    ROUND(COALESCE(SUM(m.rental_revenue + m.service_and_parking_revenue), 0), 2) AS rental_and_service_revenue,
    ROUND(COALESCE(SUM(m.operating_expenses), 0), 2) AS operating_expenses,
    ROUND(COALESCE(SUM(m.maintenance_cost), 0), 2) AS maintenance_expenses,
    ROUND(COALESCE(SUM(m.noi), 0), 2) AS total_noi,
    ROUND(COALESCE(SUM(m.depreciation_expense), 0), 2) AS depreciation_expense,
    ROUND(COALESCE(AVG(m.occupancy_rate_pct), 0), 2) AS avg_occupancy_pct
  FROM property_daily_metrics m
  JOIN properties p ON p.id = m.property_id
  GROUP BY p.division
),
div_sales AS (
  SELECT
    division,
    COUNT(*)::INT AS sales_transactions,
    ROUND(COALESCE(SUM(sale_price), 0), 2) AS property_sales_revenue,
    ROUND(COALESCE(SUM(cost_of_sales), 0), 2) AS cost_of_sales,
    ROUND(COALESCE(SUM(development_profit), 0), 2) AS development_sales_profit
  FROM property_sales
  GROUP BY division
)
SELECT
  COALESCE(dm.division, ds.division) AS division,
  COALESCE(dm.property_count, 0)::INT AS property_count,
  COALESCE(dm.avg_occupancy_pct, 0.00) AS avg_occupancy_pct,
  COALESCE(dm.rental_and_service_revenue, 0.00) AS rental_and_service_revenue,
  COALESCE(ds.property_sales_revenue, 0.00) AS property_sales_revenue,
  ROUND(COALESCE(dm.rental_and_service_revenue, 0) + COALESCE(ds.property_sales_revenue, 0), 2) AS total_division_revenue,
  COALESCE(ds.cost_of_sales, 0.00) AS cost_of_sales,
  COALESCE(dm.operating_expenses, 0.00) AS operating_expenses,
  COALESCE(dm.maintenance_expenses, 0.00) AS maintenance_expenses,
  COALESCE(dm.total_noi, 0.00) AS total_noi,
  COALESCE(ds.development_sales_profit, 0.00) AS development_sales_profit,
  COALESCE(dm.depreciation_expense, 0.00) AS depreciation_expense,
  COALESCE(ds.sales_transactions, 0)::INT AS sales_transactions
FROM div_metrics dm
FULL OUTER JOIN div_sales ds ON ds.division = dm.division
ORDER BY total_division_revenue DESC;

CREATE OR REPLACE VIEW v_property_investment_valuation AS
WITH latest_bs AS (
  SELECT bs.*
  FROM property_balance_sheet_daily bs
  ORDER BY bs.sim_day DESC
  LIMIT 1
),
portfolio_agg AS (
  SELECT
    COUNT(*)::INT AS active_properties,
    ROUND(COALESCE(SUM(acquisition_cost), 0), 2) AS total_acquisition_cost,
    ROUND(COALESCE(SUM(current_book_value), 0), 2) AS total_book_value,
    ROUND(COALESCE(SUM(estimated_market_value), 0), 2) AS total_estimated_market_value,
    ROUND(COALESCE(SUM(annualized_noi), 0), 2) AS total_annualized_noi,
    ROUND(COALESCE(SUM(monthly_rental_income) * 12.0, 0), 2) AS annualized_gross_rent
  FROM v_property_portfolio_summary
  WHERE status != 'inactive'
),
debt_agg AS (
  SELECT
    ROUND(COALESCE(SUM(outstanding_balance), 0), 2) AS active_debt_principal,
    ROUND(COALESCE(SUM(outstanding_balance * interest_rate_apy), 0), 2) AS annualized_interest_cost,
    ROUND(COALESCE(SUM(outstanding_balance * (interest_rate_apy + 0.0250)), 0), 2) AS est_annual_debt_service
  FROM property_financing
  WHERE status = 'active'
)
SELECT
  b.sim_day,
  b.sim_date,
  pa.active_properties,
  pa.total_acquisition_cost,
  pa.total_book_value,
  pa.total_estimated_market_value,
  ROUND(pa.total_estimated_market_value - pa.total_book_value, 2) AS unrealized_appraisal_surplus,
  b.cash_balance,
  b.accounts_receivable,
  b.cip_development_inventory,
  ROUND(b.total_assets, 2) AS accounting_total_assets,
  ROUND(b.total_liabilities, 2) AS accounting_total_liabilities,
  ROUND(b.total_equity, 2) AS accounting_book_nav,
  ROUND(
    (pa.total_estimated_market_value + b.cash_balance + b.accounts_receivable + b.cip_development_inventory)
    - b.total_liabilities,
    2
  ) AS appraised_nav_memo,
  pa.total_annualized_noi,
  ROUND(
    COALESCE(100.0 * pa.total_annualized_noi / NULLIF(pa.total_estimated_market_value, 0), 0),
    2
  ) AS portfolio_cap_rate_pct,
  ROUND(
    COALESCE(100.0 * pa.annualized_gross_rent / NULLIF(pa.total_acquisition_cost, 0), 0),
    2
  ) AS gross_rental_yield_pct,
  ROUND(COALESCE(100.0 * b.total_debt / NULLIF(b.total_assets, 0), 0), 2) AS debt_to_asset_pct,
  ROUND(COALESCE(100.0 * b.total_debt / NULLIF(pa.total_estimated_market_value, 0), 0), 2) AS portfolio_ltv_pct,
  ROUND(
    COALESCE(pa.total_annualized_noi / NULLIF(da.est_annual_debt_service, 0), 0),
    2
  ) AS portfolio_dscr,
  da.annualized_interest_cost
FROM latest_bs b
CROSS JOIN portfolio_agg pa
CROSS JOIN debt_agg da;

CREATE OR REPLACE VIEW v_property_development_scorecard AS
SELECT
  dp.id AS project_id,
  dp.project_code,
  dp.project_name,
  dp.division,
  dp.property_type,
  dp.location,
  dp.contractor_name,
  dp.status,
  dp.priority_level,
  dp.start_day,
  dp.expected_completion_day,
  dp.delay_days,
  dp.construction_progress_pct,
  dp.land_acquisition_cost,
  dp.construction_budget,
  dp.actual_construction_cost,
  ROUND(
    COALESCE(100.0 * dp.actual_construction_cost / NULLIF(dp.construction_budget, 0), 0),
    2
  ) AS budget_utilization_pct,
  dp.cip_inventory_balance,
  dp.total_units,
  dp.units_sold,
  GREATEST(0, dp.total_units - dp.units_sold)::INT AS unsold_units,
  dp.expected_selling_price,
  dp.realized_sales_revenue,
  dp.realized_cogs,
  ROUND(dp.realized_sales_revenue - dp.realized_cogs, 2) AS realized_profit,
  dp.expected_roi_pct,
  ROUND(
    COALESCE(
      100.0 * (dp.realized_sales_revenue - dp.realized_cogs)
      / NULLIF(dp.realized_cogs, 0),
      0
    ),
    2
  ) AS realized_roi_pct
FROM development_projects dp
ORDER BY dp.id ASC;

CREATE OR REPLACE VIEW v_property_tenant_scorecard AS
WITH tenant_tx AS (
  SELECT
    tenant_id,
    COUNT(*)::INT AS billing_events,
    ROUND(COALESCE(SUM(rent_billed + service_charge_billed), 0), 2) AS total_billed,
    ROUND(COALESCE(SUM(amount_collected), 0), 2) AS total_collected,
    COUNT(*) FILTER (WHERE payment_status = 'overdue')::INT AS overdue_events
  FROM property_rental_transactions
  GROUP BY tenant_id
),
lease_agg AS (
  SELECT
    l.tenant_id,
    COUNT(*) FILTER (WHERE l.status IN ('active', 'expiring_soon', 'pending'))::INT AS lease_count,
    COALESCE(SUM(l.units_leased) FILTER (WHERE l.status IN ('active', 'expiring_soon')), 0)::INT AS active_units_leased,
    ROUND(COALESCE(SUM(l.monthly_rent) FILTER (WHERE l.status IN ('active', 'expiring_soon')), 0), 2) AS active_monthly_rent,
    ROUND(COALESCE(SUM(l.arrears_balance), 0), 2) AS current_arrears,
    MAX(l.days_overdue)::INT AS max_days_overdue,
    MIN(l.end_day)::INT AS next_lease_expiry_day,
    ROUND(COALESCE(AVG(l.duration_months), 0), 1) AS avg_lease_months,
    BOOL_OR(l.is_intercompany) AS has_intercompany_lease
  FROM property_leases l
  GROUP BY l.tenant_id
),
total_rev AS (
  SELECT COALESCE(SUM(total_collected), 0) AS grand_total FROM tenant_tx
)
SELECT
  t.id AS tenant_id,
  t.tenant_code,
  t.tenant_name,
  t.tenant_type,
  t.industry,
  t.credit_rating,
  t.payment_reliability,
  COALESCE(la.lease_count, 0)::INT AS lease_count,
  COALESCE(la.active_units_leased, 0)::INT AS active_units_leased,
  COALESCE(la.active_monthly_rent, 0.00) AS active_monthly_rent,
  COALESCE(la.current_arrears, 0.00) AS current_arrears,
  COALESCE(la.max_days_overdue, 0)::INT AS max_days_overdue,
  COALESCE(la.next_lease_expiry_day, 0)::INT AS next_lease_expiry_day,
  COALESCE(la.avg_lease_months, 0.0) AS avg_lease_months,
  COALESCE(la.has_intercompany_lease, false) AS has_intercompany_lease,
  COALESCE(tx.total_billed, 0.00) AS total_billed,
  COALESCE(tx.total_collected, 0.00) AS total_collected,
  COALESCE(tx.overdue_events, 0)::INT AS overdue_events,
  ROUND(
    COALESCE(100.0 * tx.total_collected / NULLIF(tx.total_billed, 0), 100.00),
    2
  ) AS collection_rate_pct,
  ROUND(
    COALESCE(100.0 * tx.total_collected / NULLIF(tr.grand_total, 0), 0),
    2
  ) AS revenue_share_pct
FROM property_tenants t
LEFT JOIN lease_agg la ON la.tenant_id = t.id
LEFT JOIN tenant_tx tx ON tx.tenant_id = t.id
CROSS JOIN total_rev tr
ORDER BY total_collected DESC, active_monthly_rent DESC;

CREATE OR REPLACE VIEW v_property_diagnostics AS
WITH bounds AS (
  SELECT MAX(sim_day)::INT AS max_day FROM property_daily_metrics
),
window_cmp AS (
  SELECT
    p.property_code,
    p.property_name,
    AVG(m.occupancy_rate_pct) FILTER (WHERE m.sim_day > b.max_day - 15)::float8 AS recent_occ,
    AVG(m.occupancy_rate_pct) FILTER (WHERE m.sim_day BETWEEN b.max_day - 45 AND b.max_day - 15)::float8 AS prior_occ,
    SUM(m.rental_revenue) FILTER (WHERE m.sim_day > b.max_day - 30)::float8 AS recent_rent,
    SUM(m.rental_revenue) FILTER (WHERE m.sim_day BETWEEN b.max_day - 59 AND b.max_day - 30)::float8 AS prior_rent,
    SUM(m.maintenance_cost) FILTER (WHERE m.sim_day > b.max_day - 30)::float8 AS recent_maint,
    SUM(m.maintenance_cost) FILTER (WHERE m.sim_day BETWEEN b.max_day - 59 AND b.max_day - 30)::float8 AS prior_maint,
    SUM(m.noi) FILTER (WHERE m.sim_day > b.max_day - 30)::float8 AS trailing_30d_noi
  FROM property_daily_metrics m
  JOIN properties p ON p.id = m.property_id
  CROSS JOIN bounds b
  GROUP BY p.property_code, p.property_name
)
-- 1. Negative NOI properties
SELECT
  'NEG_NOI'::TEXT AS diagnostic_code,
  'critical'::TEXT AS severity,
  'property'::TEXT AS entity_scope,
  property_code AS entity_code,
  property_name AS entity_name,
  'Trailing 30d'::TEXT AS period_window,
  ROUND(trailing_30d_noi::numeric, 2) AS metric_value,
  0.00::numeric AS benchmark_value,
  (property_name || ' generated negative trailing 30d NOI.')::TEXT AS summary_en,
  (property_name || ' mencatat NOI 30 hari negatif.')::TEXT AS summary_id,
  'Review rent pricing, operating expense mix, or lease-up concessions.'::TEXT AS implication_en,
  'Evaluasi tarif sewa, efisiensi opex, atau insentif pengisian unit.'::TEXT AS implication_id
FROM window_cmp
WHERE trailing_30d_noi < 0

UNION ALL

-- 2. Occupancy drop > 3 percentage points vs prior window
SELECT
  'OCC_DROP'::TEXT,
  'warning'::TEXT,
  'property'::TEXT,
  property_code,
  property_name,
  'Last 15d vs Prior 30d'::TEXT,
  ROUND((recent_occ - prior_occ)::numeric, 2),
  -3.00::numeric,
  (property_name || ' occupancy declined by ' || ROUND((prior_occ - recent_occ)::numeric, 1) || ' pts.')::TEXT,
  (property_name || ' mengalami penurunan okupansi sebesar ' || ROUND((prior_occ - recent_occ)::numeric, 1) || ' poin.')::TEXT,
  'Inspect expiring leases and deploy targeted renewal incentives.'::TEXT,
  'Periksa sewa yang akan berakhir dan terapkan insentif perpanjangan.'::TEXT
FROM window_cmp
WHERE prior_occ IS NOT NULL AND recent_occ IS NOT NULL AND (recent_occ - prior_occ) < -3.0

UNION ALL

-- 3. Maintenance costs growing faster than rental revenue
SELECT
  'MAINT_OUTPACE_RENT'::TEXT,
  'warning'::TEXT,
  'property'::TEXT,
  property_code,
  property_name,
  'Last 30d vs Prior 30d'::TEXT,
  ROUND((100.0 * (recent_maint - NULLIF(prior_maint, 0)) / NULLIF(prior_maint, 0))::numeric, 2),
  ROUND((100.0 * (recent_rent - NULLIF(prior_rent, 0)) / NULLIF(prior_rent, 0))::numeric, 2),
  (property_name || ' maintenance growth outpaced rental revenue growth.')::TEXT,
  (property_name || ' pertumbuhan biaya perawatan melampaui pertumbuhan sewa.')::TEXT,
  'Audit preventive maintenance schedules and service charge recovery.'::TEXT,
  'Audit jadwal perawatan preventif dan pemulihan service charge.'::TEXT
FROM window_cmp
WHERE COALESCE(prior_maint, 0) > 0
  AND COALESCE(prior_rent, 0) > 0
  AND ((recent_maint - prior_maint) / prior_maint) > ((recent_rent - prior_rent) / prior_rent) + 0.08

UNION ALL

-- 4. High valuation but weak rental yield (< 5.5%)
SELECT
  'WEAK_YIELD_HIGH_VAL'::TEXT,
  'info'::TEXT,
  'property'::TEXT,
  property_code,
  property_name,
  'Annualized 30d'::TEXT,
  cap_rate_pct,
  5.50::numeric,
  (property_name || ' carries elevated valuation with cap rate at ' || cap_rate_pct || '%.')::TEXT,
  (property_name || ' memiliki valuasi tinggi dengan cap rate hanya ' || cap_rate_pct || '%.')::TEXT,
  'Consider rent escalation upon renewal or partial capital recycling.'::TEXT,
  'Pertimbangkan penyesuaian tarif sewa saat perpanjangan atau rotasi modal.'::TEXT
FROM v_property_portfolio_summary
WHERE status = 'active' AND estimated_market_value >= 1000000 AND cap_rate_pct < 5.50

UNION ALL

-- 5. Construction delays on development projects
SELECT
  'DEV_DELAY'::TEXT,
  CASE WHEN delay_days >= 10 THEN 'warning' ELSE 'info' END,
  'project'::TEXT,
  project_code,
  project_name,
  'Project Lifecycle'::TEXT,
  delay_days::numeric,
  0.00::numeric,
  (project_name || ' has accumulated ' || delay_days || ' construction delay days.')::TEXT,
  (project_name || ' mengalami keterlambatan konstruksi ' || delay_days || ' hari.')::TEXT,
  'Review contractor SLA and adjust handover schedule or priority.'::TEXT,
  'Tinjau kinerja kontraktor dan sesuaikan prioritas proyek.'::TEXT
FROM development_projects
WHERE delay_days > 0 AND status IN ('under_construction', 'planning', 'on_hold')

UNION ALL

-- 6. Development budget overrun (> 100% utilized while still incomplete)
SELECT
  'DEV_BUDGET_OVERRUN'::TEXT,
  'critical'::TEXT,
  'project'::TEXT,
  project_code,
  project_name,
  'Cumulative Spend'::TEXT,
  budget_utilization_pct,
  100.00::numeric,
  (project_name || ' spent ' || budget_utilization_pct || '% of construction budget before handover.')::TEXT,
  (project_name || ' menyerap ' || budget_utilization_pct || '% anggaran sebelum serah terima.')::TEXT,
  'Re-allocate development budget or adjust unit asking prices.'::TEXT,
  'Realokasi anggaran konstruksi atau tinjau ulang harga jual unit.'::TEXT
FROM v_property_development_scorecard
WHERE status NOT IN ('completed', 'launched', 'sold') AND budget_utilization_pct > 100.00

UNION ALL

-- 7. Elevated tenant rental arrears
SELECT
  'TENANT_ARREARS'::TEXT,
  CASE WHEN current_arrears >= 5000 THEN 'warning' ELSE 'info' END,
  'tenant'::TEXT,
  tenant_code,
  tenant_name,
  'Current Receivable'::TEXT,
  current_arrears,
  1500.00::numeric,
  (tenant_name || ' carries $' || ROUND(current_arrears, 2) || ' in unpaid rental arrears.')::TEXT,
  (tenant_name || ' memiliki tunggakan sewa sebesar $' || ROUND(current_arrears, 2) || '.')::TEXT,
  'Enforce collection notice or draw against lease security deposit.'::TEXT,
  'Terbitkan penagihan atau tinjau jaminan deposit sewa.'::TEXT
FROM v_property_tenant_scorecard
WHERE current_arrears > 1500.00;
