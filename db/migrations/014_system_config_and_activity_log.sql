-- Phase 4: Enterprise System Configuration & Runtime Activity Logging
-- Preserves all existing Day 366 records safely.

CREATE TABLE IF NOT EXISTS system_configuration (
  config_key TEXT PRIMARY KEY,
  config_value TEXT NOT NULL,
  value_type TEXT NOT NULL CHECK (value_type IN ('string', 'number', 'boolean', 'enum')),
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  updated_by_email TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO system_configuration (config_key, config_value, value_type, category, description, updated_by_email)
VALUES
  ('default_locale', 'en', 'enum', 'localization', 'Default platform language for new sessions (en | id)', 'system@hawthorne.internal'),
  ('default_advance_chunk_days', '7', 'number', 'simulation', 'Default simulation advance step size in days (1-30)', 'system@hawthorne.internal'),
  ('auto_tick_interval_minutes', '5', 'number', 'simulation', 'Default automated clock tick interval in minutes (0.5-60)', 'system@hawthorne.internal'),
  ('activity_log_verbosity', 'standard', 'enum', 'observability', 'Runtime API event logging level (errors | standard | verbose)', 'system@hawthorne.internal'),
  ('sql_lab_enabled', 'true', 'boolean', 'features', 'Enable read-only SQL Lab sandbox workbench', 'system@hawthorne.internal'),
  ('csv_exports_enabled', 'true', 'boolean', 'features', 'Enable Star Schema CSV export endpoints', 'system@hawthorne.internal'),
  ('maintenance_banner_message', '', 'string', 'platform', 'Optional non-blocking platform announcement banner (max 160 chars)', 'system@hawthorne.internal')
ON CONFLICT (config_key) DO NOTHING;

CREATE TABLE IF NOT EXISTS system_activity_log (
  id BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  category TEXT NOT NULL,
  action TEXT NOT NULL,
  actor_email TEXT,
  actor_role TEXT,
  status_code INT NOT NULL DEFAULT 200,
  duration_ms INT NOT NULL DEFAULT 0,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warn', 'error')),
  details JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_sys_act_created
  ON system_activity_log(created_at DESC);

INSERT INTO system_activity_log (
  created_at, category, action, actor_email, actor_role, status_code, duration_ms, severity, details
)
SELECT
  m.applied_at,
  'system',
  'migration_applied',
  'system@hawthorne.internal',
  'admin',
  200,
  0,
  'info',
  jsonb_build_object('filename', m.filename)
FROM schema_migrations m
WHERE NOT EXISTS (SELECT 1 FROM system_activity_log LIMIT 1)
ORDER BY m.applied_at DESC
LIMIT 15;
