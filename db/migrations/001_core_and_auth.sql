CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS sim_global_clock (
  id INT PRIMARY KEY CHECK (id = 1),
  current_sim_day INT NOT NULL DEFAULT 0,
  sim_date DATE NOT NULL DEFAULT '2026-01-01',
  is_running BOOLEAN NOT NULL DEFAULT false,
  active_tick_lock BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS businesses (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  brand_name TEXT NOT NULL,
  sector TEXT NOT NULL CHECK (sector IN ('coffee', 'restaurant', 'clothing', 'logistics', 'banking')),
  sub_sector TEXT NOT NULL,
  tagline TEXT NOT NULL,
  theme_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  hourly_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'active',
  current_sim_day INT NOT NULL DEFAULT 0,
  opening_cash NUMERIC(14, 4) NOT NULL DEFAULT 0,
  cash_balance NUMERIC(14, 4) NOT NULL DEFAULT 0,
  credit_limit NUMERIC(14, 4) NOT NULL DEFAULT 0,
  seed INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'analyst', 'manager', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at ON user_sessions(expires_at);

CREATE TABLE IF NOT EXISTS management_decisions (
  id BIGSERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  sim_day INT NOT NULL,
  decision_type TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  parameter_before JSONB NOT NULL DEFAULT '{}'::jsonb,
  parameter_after JSONB NOT NULL DEFAULT '{}'::jsonb,
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS decision_spillover_impacts (
  id BIGSERIAL PRIMARY KEY,
  decision_id BIGINT NOT NULL REFERENCES management_decisions(id) ON DELETE CASCADE,
  affected_business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  metric_name TEXT NOT NULL,
  before_avg NUMERIC(14, 4) NOT NULL DEFAULT 0,
  after_avg NUMERIC(14, 4) NOT NULL DEFAULT 0,
  delta_pct NUMERIC(10, 4) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
