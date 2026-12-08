-- Phase 1: Sector-specific decision levers, operating hours, and catalog items for Logistics & Banking
-- Preserves all existing Day 366 records safely.

ALTER TABLE business_operating_params
  ADD COLUMN IF NOT EXISTS open_hour INT NOT NULL DEFAULT 7,
  ADD COLUMN IF NOT EXISTS close_hour INT NOT NULL DEFAULT 20,
  ADD COLUMN IF NOT EXISTS min_credit_score INT NOT NULL DEFAULT 585,
  ADD COLUMN IF NOT EXISTS origination_fee_rate NUMERIC(6,4) NOT NULL DEFAULT 0.0150,
  ADD COLUMN IF NOT EXISTS deposit_apy_spread NUMERIC(6,4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN IF NOT EXISTS sla_target_multiplier NUMERIC(6,4) NOT NULL DEFAULT 1.0000,
  ADD COLUMN IF NOT EXISTS fuel_surcharge_per_km NUMERIC(8,4) NOT NULL DEFAULT 0.4800,
  ADD COLUMN IF NOT EXISTS max_stops_per_driver INT NOT NULL DEFAULT 24;

-- Sync operating hours from each business's JSONB hourly_profile where present
UPDATE business_operating_params AS p
SET
  open_hour = COALESCE((b.hourly_profile->>'open')::INT, p.open_hour),
  close_hour = COALESCE((b.hourly_profile->>'close')::INT, p.close_hour)
FROM businesses b
WHERE b.id = p.business_id;

-- Set realistic default 3PL base stop fee for Cairn Courier if still below 1.00
UPDATE business_operating_params AS p
SET delivery_fee_charged = 7.40
FROM businesses b
WHERE b.id = p.business_id
  AND b.slug = 'cairn-courier'
  AND p.delivery_fee_charged <= 0.01;

-- Seed genuine service tiers & banking products so Tab 1 (Pricing & Catalog) works natively across all 9 entities
INSERT INTO products (business_id, sku, name, category, base_price, unit_cost, is_active)
SELECT
  b.id,
  v.sku,
  v.name,
  v.category,
  v.base_price,
  v.unit_cost,
  TRUE
FROM businesses b
CROSS JOIN (
  VALUES
    ('LOG-EXP-01', 'Same-Day Express Dispatch', 'Same-Day Express', 9.50, 3.40),
    ('LOG-INT-02', 'Inter-Company Priority SLA', 'Inter-Company SLA', 5.25, 2.10),
    ('LOG-3PL-03', 'External 3PL Linehaul', '3PL Linehaul', 12.80, 4.90),
    ('LOG-CLD-04', 'Cold-Chain Perishable Drop', 'Cold-Chain', 14.50, 5.60),
    ('LOG-LML-05', 'Standard Last-Mile Parcel', 'Last-Mile', 7.40, 2.85)
) AS v(sku, name, category, base_price, unit_cost)
WHERE b.slug = 'cairn-courier'
ON CONFLICT (sku) DO NOTHING;

INSERT INTO products (business_id, sku, name, category, base_price, unit_cost, is_active)
SELECT
  b.id,
  v.sku,
  v.name,
  v.category,
  v.base_price,
  v.unit_cost,
  TRUE
FROM businesses b
CROSS JOIN (
  VALUES
    ('BNK-WCL-01', 'SME Working Capital Line', 'SME Credit', 125.00, 28.00),
    ('BNK-EQP-02', 'Commercial Equipment Term Loan', 'SME Credit', 180.00, 42.00),
    ('BNK-MDR-03', 'Merchant Card Acquiring Plan', 'Merchant Acquiring', 45.00, 9.50),
    ('BNK-TRS-04', 'Corporate Treasury Cash Sweep', 'Treasury Cash', 85.00, 16.00),
    ('BNK-TRD-05', 'Trade Finance Guarantee', 'Trade Finance', 220.00, 55.00)
) AS v(sku, name, category, base_price, unit_cost)
WHERE b.slug = 'sterling-vale'
ON CONFLICT (sku) DO NOTHING;
