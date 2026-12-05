-- 009_auto_run_controls.sql
-- Adds tick-on-visit Auto-Run timing fields on sim_global_clock and
-- per-subsidiary is_auto_running toggle state on businesses.

ALTER TABLE sim_global_clock
  ADD COLUMN IF NOT EXISTS speed_multiplier NUMERIC(5, 2) NOT NULL DEFAULT 1.00,
  ADD COLUMN IF NOT EXISTS tick_interval_minutes NUMERIC(6, 2) NOT NULL DEFAULT 5.00,
  ADD COLUMN IF NOT EXISTS last_real_tick_at TIMESTAMPTZ;

ALTER TABLE businesses
  ADD COLUMN IF NOT EXISTS is_auto_running BOOLEAN NOT NULL DEFAULT false;
