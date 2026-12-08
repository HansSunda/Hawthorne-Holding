export type UserRole = "customer" | "analyst" | "manager" | "admin";

export type SectorType =
  | "coffee"
  | "restaurant"
  | "clothing"
  | "logistics"
  | "banking"
  | "real_estate";

export interface AuthUser {
  id: string;
  email: string;
  display_name: string;
  role: UserRole;
  created_at?: string;
}

export interface BusinessSummary {
  id: number;
  slug: string;
  brand_name: string;
  sector: SectorType;
  sub_sector: string;
  tagline: string;
  status: string;
  current_sim_day: number;
  opening_cash: number;
  cash_balance: number;
  credit_limit: number;
  is_auto_running?: boolean;
}

export interface BusinessOperatingParams {
  business_id: number;
  price_multiplier: number;
  promo_discount_pct: number;
  staff_per_shift: number;
  hourly_wage: number;
  daily_marketing_budget: number;
  daily_rent_overhead: number;
  delivery_fee_charged: number;
  mdr_rate: number;
  open_hour?: number;
  close_hour?: number;
  min_credit_score?: number;
  origination_fee_rate?: number;
  deposit_apy_spread?: number;
  sla_target_multiplier?: number;
  fuel_surcharge_per_km?: number;
  max_stops_per_driver?: number;
  rent_rate_multiplier?: number;
  sale_price_multiplier?: number;
  lease_incentive_pct?: number;
  daily_maintenance_budget?: number;
  daily_facility_budget?: number;
  daily_security_budget?: number;
  occupancy_strategy?: string;
}

export interface HoldingClock {
  current_sim_day: number;
  sim_date: string;
  is_running: boolean;
  speed_multiplier?: number;
  tick_interval_minutes?: number;
  last_real_tick_at?: string | null;
}

export interface DailyPnlRow {
  business_id: number;
  slug: string;
  brand_name: string;
  sector: SectorType;
  sim_day: number;
  sim_date: string;
  orders_count: number;
  gross_revenue: number;
  discounts: number;
  net_revenue: number;
  cogs: number;
  waste_and_returns_cost: number;
  labor_cost: number;
  rent_and_overhead: number;
  marketing_cost: number;
  shipping_expense: number;
  bank_fees_and_interest: number;
  net_profit: number;
  ending_cash: number;
  accounting_drift: number;
}

export interface ReconciliationRow {
  sim_day: number;
  slug: string;
  brand_name: string;
  net_profit: number;
  ending_cash: number;
  accounting_drift: number;
  ledger_debit_total: number;
  ledger_credit_total: number;
  ledger_imbalance: number;
  audit_status: string;
}

export interface MarketShareRow {
  sim_day: number;
  sector: SectorType;
  slug: string;
  brand_name: string;
  orders_count: number;
  net_revenue: number;
  sector_revenue_share_pct: number;
}

export interface SqlTableMeta {
  schema_name: string;
  table_name: string;
  table_type: "BASE TABLE" | "VIEW";
  columns: Array<{ name: string; type: string }>;
}

export interface SqlExecutionResult {
  columns: string[];
  rows: Record<string, unknown>[];
  row_count: number;
  truncated: boolean;
  duration_ms: number;
}
