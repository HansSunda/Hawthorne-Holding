import { getSql } from "@/lib/db";
import type { BrandBaseContext } from "@/lib/brandQueries";
import { loadEvaluatedDecisions, type DecisionEvaluation } from "@/lib/decisionEval";

export interface PropertySummaryRow {
  property_id: number;
  business_id: number;
  business_slug: string;
  property_code: string;
  property_name: string;
  division: "commercial" | "development" | "residential";
  property_category: string;
  location: string;
  acquisition_day: number;
  acquisition_date: string;
  acquisition_cost: number;
  current_book_value: number;
  estimated_market_value: number;
  unrealized_appreciation_pct: number;
  total_units: number;
  occupied_units: number;
  vacant_units: number;
  occupancy_rate_pct: number;
  rentable_sqm: number;
  monthly_rental_income: number;
  monthly_operating_expenses: number;
  monthly_maintenance_cost: number;
  monthly_noi: number;
  annualized_noi: number;
  cap_rate_pct: number;
  rental_yield_pct: number;
  arrears_balance: number;
  active_leases: number;
  listing_status: string;
  status: string;
  is_simulated_assumption: boolean;
}

export interface PropertyBalanceSheetSnapshot {
  sim_day: number;
  sim_date: string;
  cash_balance: number;
  accounts_receivable: number;
  cip_development_inventory: number;
  gross_property_assets: number;
  accumulated_depreciation: number;
  net_property_assets: number;
  total_assets: number;
  accounts_payable: number;
  security_deposits_liability: number;
  total_debt: number;
  intercompany_bank_debt: number;
  total_liabilities: number;
  paid_in_equity: number;
  retained_earnings: number;
  total_equity: number;
  balance_sheet_imbalance: number;
  operating_cash_flow: number;
  investing_cash_flow: number;
  financing_cash_flow: number;
  estimated_portfolio_market_value: number;
}

export interface DevelopmentProjectRow {
  project_id: number;
  project_code: string;
  project_name: string;
  division: string;
  property_type: string;
  location: string;
  contractor_name: string;
  status: string;
  priority_level: string;
  start_day: number;
  expected_completion_day: number;
  delay_days: number;
  construction_progress_pct: number;
  land_acquisition_cost: number;
  construction_budget: number;
  actual_construction_cost: number;
  budget_utilization_pct: number;
  cip_inventory_balance: number;
  total_units: number;
  units_sold: number;
  unsold_units: number;
  expected_selling_price: number;
  realized_sales_revenue: number;
  realized_cogs: number;
  realized_profit: number;
  expected_roi_pct: number;
  realized_roi_pct: number;
}

export interface PropertyFinancingRow {
  id: number;
  property_id: number | null;
  property_name: string | null;
  project_id: number | null;
  bank_loan_id: number | null;
  loan_code: string | null;
  facility_code: string;
  facility_type: string;
  lender_name: string;
  is_intercompany_bank: boolean;
  principal_amount: number;
  outstanding_balance: number;
  interest_rate_apy: number;
  collateral_value: number;
  ltv_pct: number;
  dscr_at_origination: number;
  originated_day: number;
  maturity_day: number;
  status: string;
}

export interface AcquisitionMarketRow {
  id: number;
  listing_code: string;
  property_name: string;
  division: string;
  property_category: string;
  location: string;
  asking_price: number;
  land_share_pct: number;
  total_units: number;
  rentable_sqm: number;
  est_monthly_rent_per_unit: number;
  est_monthly_opex: number;
  est_cap_rate_pct: number;
  is_available: boolean;
}

export interface DivisionPnlRow {
  division: string;
  property_count: number;
  avg_occupancy_pct: number;
  rental_and_service_revenue: number;
  property_sales_revenue: number;
  total_division_revenue: number;
  cost_of_sales: number;
  operating_expenses: number;
  maintenance_expenses: number;
  total_noi: number;
  development_sales_profit: number;
  depreciation_expense: number;
  sales_transactions: number;
}

export interface PropertyPortfolioDataset {
  properties: PropertySummaryRow[];
  balanceSheet: PropertyBalanceSheetSnapshot | null;
  projects: DevelopmentProjectRow[];
  financing: PropertyFinancingRow[];
  marketListings: AcquisitionMarketRow[];
  divisionPnl: DivisionPnlRow[];
}

export interface PropertyLeaseRow {
  id: number;
  lease_code: string;
  tenant_code: string;
  tenant_name: string;
  tenant_type: string;
  industry: string;
  credit_rating: string;
  units_leased: number;
  monthly_rent: number;
  monthly_service_charge: number;
  security_deposit: number;
  start_day: number;
  end_day: number;
  duration_months: number;
  is_intercompany: boolean;
  arrears_balance: number;
  days_overdue: number;
  status: string;
}

export interface PropertyDailyMetricRow {
  sim_day: number;
  sim_date: string;
  total_units: number;
  occupied_units: number;
  vacant_units: number;
  occupancy_rate_pct: number;
  rental_revenue: number;
  service_and_parking_revenue: number;
  operating_expenses: number;
  maintenance_cost: number;
  noi: number;
  depreciation_expense: number;
  book_value: number;
  estimated_market_value: number;
  arrears_outstanding: number;
}

export interface PropertyMaintenanceRow {
  id: number;
  sim_day: number;
  sim_date: string;
  maintenance_type: string;
  category: string;
  vendor_name: string;
  cost: number;
  status: string;
  notes: string;
}

export interface PropertyDetailDataset {
  property: PropertySummaryRow & {
    land_value: number;
    building_cost_basis: number;
    accumulated_depreciation: number;
    useful_life_years: number;
    base_monthly_rent_per_unit: number;
    service_charge_per_unit: number;
    monthly_parking_income: number;
    monthly_opex_budget: number;
    notes: string;
  };
  leases: PropertyLeaseRow[];
  dailyMetrics: PropertyDailyMetricRow[];
  maintenanceLogs: PropertyMaintenanceRow[];
  financing: PropertyFinancingRow[];
}

export async function loadPropertyPortfolioOverview(
  ctx: BrandBaseContext
): Promise<PropertyPortfolioDataset> {
  const sql = getSql();
  const bizId = ctx.brand.id;

  const [propRows, bsRows, projRows, finRows, mktRows, divRows] =
    await Promise.all([
      sql`
        SELECT
          property_id, business_id, business_slug, property_code, property_name,
          division, property_category, location, acquisition_day,
          acquisition_date::text AS acquisition_date,
          acquisition_cost::float8 AS acquisition_cost,
          current_book_value::float8 AS current_book_value,
          estimated_market_value::float8 AS estimated_market_value,
          unrealized_appreciation_pct::float8 AS unrealized_appreciation_pct,
          total_units, occupied_units, vacant_units,
          occupancy_rate_pct::float8 AS occupancy_rate_pct,
          rentable_sqm::float8 AS rentable_sqm,
          monthly_rental_income::float8 AS monthly_rental_income,
          monthly_operating_expenses::float8 AS monthly_operating_expenses,
          monthly_maintenance_cost::float8 AS monthly_maintenance_cost,
          monthly_noi::float8 AS monthly_noi,
          annualized_noi::float8 AS annualized_noi,
          cap_rate_pct::float8 AS cap_rate_pct,
          rental_yield_pct::float8 AS rental_yield_pct,
          arrears_balance::float8 AS arrears_balance,
          active_leases, listing_status, status, is_simulated_assumption
        FROM v_property_portfolio_summary
        WHERE business_id = ${bizId}
        ORDER BY property_id ASC
      `,
      sql`
        SELECT
          sim_day, sim_date::text AS sim_date,
          cash_balance::float8 AS cash_balance,
          accounts_receivable::float8 AS accounts_receivable,
          cip_development_inventory::float8 AS cip_development_inventory,
          gross_property_assets::float8 AS gross_property_assets,
          accumulated_depreciation::float8 AS accumulated_depreciation,
          net_property_assets::float8 AS net_property_assets,
          total_assets::float8 AS total_assets,
          accounts_payable::float8 AS accounts_payable,
          security_deposits_liability::float8 AS security_deposits_liability,
          total_debt::float8 AS total_debt,
          intercompany_bank_debt::float8 AS intercompany_bank_debt,
          total_liabilities::float8 AS total_liabilities,
          paid_in_equity::float8 AS paid_in_equity,
          retained_earnings::float8 AS retained_earnings,
          total_equity::float8 AS total_equity,
          balance_sheet_imbalance::float8 AS balance_sheet_imbalance,
          operating_cash_flow::float8 AS operating_cash_flow,
          investing_cash_flow::float8 AS investing_cash_flow,
          financing_cash_flow::float8 AS financing_cash_flow,
          estimated_portfolio_market_value::float8 AS estimated_portfolio_market_value
        FROM property_balance_sheet_daily
        WHERE business_id = ${bizId}
        ORDER BY sim_day DESC
        LIMIT 1
      `,
      sql`
        SELECT
          project_id, project_code, project_name, division, property_type,
          location, contractor_name, status, priority_level, start_day,
          expected_completion_day, delay_days,
          construction_progress_pct::float8 AS construction_progress_pct,
          land_acquisition_cost::float8 AS land_acquisition_cost,
          construction_budget::float8 AS construction_budget,
          actual_construction_cost::float8 AS actual_construction_cost,
          budget_utilization_pct::float8 AS budget_utilization_pct,
          cip_inventory_balance::float8 AS cip_inventory_balance,
          total_units, units_sold, unsold_units,
          expected_selling_price::float8 AS expected_selling_price,
          realized_sales_revenue::float8 AS realized_sales_revenue,
          realized_cogs::float8 AS realized_cogs,
          realized_profit::float8 AS realized_profit,
          expected_roi_pct::float8 AS expected_roi_pct,
          realized_roi_pct::float8 AS realized_roi_pct
        FROM v_property_development_scorecard
        ORDER BY project_id ASC
      `,
      sql`
        SELECT
          pf.id, pf.property_id, p.property_name, pf.project_id,
          pf.bank_loan_id::int AS bank_loan_id, bl.loan_code,
          pf.facility_code, pf.facility_type, pf.lender_name,
          pf.is_intercompany_bank,
          pf.principal_amount::float8 AS principal_amount,
          pf.outstanding_balance::float8 AS outstanding_balance,
          pf.interest_rate_apy::float8 AS interest_rate_apy,
          pf.collateral_value::float8 AS collateral_value,
          pf.ltv_pct::float8 AS ltv_pct,
          pf.dscr_at_origination::float8 AS dscr_at_origination,
          pf.originated_day, pf.maturity_day, pf.status
        FROM property_financing pf
        LEFT JOIN properties p ON p.id = pf.property_id
        LEFT JOIN bank_loans bl ON bl.id = pf.bank_loan_id
        WHERE pf.business_id = ${bizId}
        ORDER BY pf.id ASC
      `,
      sql`
        SELECT
          id, listing_code, property_name, division, property_category,
          location, asking_price::float8 AS asking_price,
          land_share_pct::float8 AS land_share_pct,
          total_units, rentable_sqm::float8 AS rentable_sqm,
          est_monthly_rent_per_unit::float8 AS est_monthly_rent_per_unit,
          est_monthly_opex::float8 AS est_monthly_opex,
          est_cap_rate_pct::float8 AS est_cap_rate_pct,
          is_available
        FROM property_acquisition_market
        ORDER BY id ASC
      `,
      sql`
        SELECT
          division, property_count,
          avg_occupancy_pct::float8 AS avg_occupancy_pct,
          rental_and_service_revenue::float8 AS rental_and_service_revenue,
          property_sales_revenue::float8 AS property_sales_revenue,
          total_division_revenue::float8 AS total_division_revenue,
          cost_of_sales::float8 AS cost_of_sales,
          operating_expenses::float8 AS operating_expenses,
          maintenance_expenses::float8 AS maintenance_expenses,
          total_noi::float8 AS total_noi,
          development_sales_profit::float8 AS development_sales_profit,
          depreciation_expense::float8 AS depreciation_expense,
          sales_transactions
        FROM v_property_division_pnl
      `,
    ]);

  return {
    properties: propRows as PropertySummaryRow[],
    balanceSheet: (bsRows[0] as PropertyBalanceSheetSnapshot | undefined) ?? null,
    projects: projRows as DevelopmentProjectRow[],
    financing: finRows as PropertyFinancingRow[],
    marketListings: mktRows as AcquisitionMarketRow[],
    divisionPnl: divRows as DivisionPnlRow[],
  };
}

export async function loadPropertyDetail(
  ctx: BrandBaseContext,
  propertyId: number
): Promise<PropertyDetailDataset | null> {
  const sql = getSql();
  const bizId = ctx.brand.id;

  const propRows = await sql`
    SELECT
      vps.property_id, vps.business_id, vps.business_slug, vps.property_code,
      vps.property_name, vps.division, vps.property_category, vps.location,
      vps.acquisition_day, vps.acquisition_date::text AS acquisition_date,
      vps.acquisition_cost::float8 AS acquisition_cost,
      vps.current_book_value::float8 AS current_book_value,
      vps.estimated_market_value::float8 AS estimated_market_value,
      vps.unrealized_appreciation_pct::float8 AS unrealized_appreciation_pct,
      vps.total_units, vps.occupied_units, vps.vacant_units,
      vps.occupancy_rate_pct::float8 AS occupancy_rate_pct,
      vps.rentable_sqm::float8 AS rentable_sqm,
      vps.monthly_rental_income::float8 AS monthly_rental_income,
      vps.monthly_operating_expenses::float8 AS monthly_operating_expenses,
      vps.monthly_maintenance_cost::float8 AS monthly_maintenance_cost,
      vps.monthly_noi::float8 AS monthly_noi,
      vps.annualized_noi::float8 AS annualized_noi,
      vps.cap_rate_pct::float8 AS cap_rate_pct,
      vps.rental_yield_pct::float8 AS rental_yield_pct,
      vps.arrears_balance::float8 AS arrears_balance,
      vps.active_leases, vps.listing_status, vps.status, vps.is_simulated_assumption,
      p.land_value::float8 AS land_value,
      p.building_cost_basis::float8 AS building_cost_basis,
      p.accumulated_depreciation::float8 AS accumulated_depreciation,
      p.useful_life_years,
      p.base_monthly_rent_per_unit::float8 AS base_monthly_rent_per_unit,
      p.service_charge_per_unit::float8 AS service_charge_per_unit,
      p.monthly_parking_income::float8 AS monthly_parking_income,
      p.monthly_opex_budget::float8 AS monthly_opex_budget,
      p.notes
    FROM v_property_portfolio_summary vps
    JOIN properties p ON p.id = vps.property_id
    WHERE vps.property_id = ${propertyId} AND vps.business_id = ${bizId}
    LIMIT 1
  `;

  const property = propRows[0] as PropertyDetailDataset["property"] | undefined;
  if (!property) return null;

  const [leaseRows, metricRows, maintRows, finRows] = await Promise.all([
    sql`
      SELECT
        l.id::int AS id, l.lease_code, t.tenant_code, t.tenant_name,
        t.tenant_type, t.industry, t.credit_rating, l.units_leased,
        l.monthly_rent::float8 AS monthly_rent,
        l.monthly_service_charge::float8 AS monthly_service_charge,
        l.security_deposit::float8 AS security_deposit,
        l.start_day, l.end_day, l.duration_months, l.is_intercompany,
        l.arrears_balance::float8 AS arrears_balance,
        l.days_overdue, l.status
      FROM property_leases l
      JOIN property_tenants t ON t.id = l.tenant_id
      WHERE l.property_id = ${propertyId}
      ORDER BY l.status ASC, l.monthly_rent DESC
    `,
    sql`
      SELECT
        sim_day, sim_date::text AS sim_date,
        total_units, occupied_units, vacant_units,
        occupancy_rate_pct::float8 AS occupancy_rate_pct,
        rental_revenue::float8 AS rental_revenue,
        service_and_parking_revenue::float8 AS service_and_parking_revenue,
        operating_expenses::float8 AS operating_expenses,
        maintenance_cost::float8 AS maintenance_cost,
        noi::float8 AS noi,
        depreciation_expense::float8 AS depreciation_expense,
        book_value::float8 AS book_value,
        estimated_market_value::float8 AS estimated_market_value,
        arrears_outstanding::float8 AS arrears_outstanding
      FROM property_daily_metrics
      WHERE property_id = ${propertyId}
      ORDER BY sim_day ASC
    `,
    sql`
      SELECT
        id::int AS id, sim_day, sim_date::text AS sim_date,
        maintenance_type, category, vendor_name,
        cost::float8 AS cost, status, notes
      FROM property_maintenance_logs
      WHERE property_id = ${propertyId}
      ORDER BY sim_day DESC, id DESC
      LIMIT 40
    `,
    sql`
      SELECT
        pf.id, pf.property_id, ${property.property_name} AS property_name,
        pf.project_id, pf.bank_loan_id::int AS bank_loan_id, bl.loan_code,
        pf.facility_code, pf.facility_type, pf.lender_name,
        pf.is_intercompany_bank,
        pf.principal_amount::float8 AS principal_amount,
        pf.outstanding_balance::float8 AS outstanding_balance,
        pf.interest_rate_apy::float8 AS interest_rate_apy,
        pf.collateral_value::float8 AS collateral_value,
        pf.ltv_pct::float8 AS ltv_pct,
        pf.dscr_at_origination::float8 AS dscr_at_origination,
        pf.originated_day, pf.maturity_day, pf.status
      FROM property_financing pf
      LEFT JOIN bank_loans bl ON bl.id = pf.bank_loan_id
      WHERE pf.property_id = ${propertyId}
      ORDER BY pf.id ASC
    `,
  ]);

  return {
    property,
    leases: leaseRows as PropertyLeaseRow[],
    dailyMetrics: metricRows as PropertyDailyMetricRow[],
    maintenanceLogs: maintRows as PropertyMaintenanceRow[],
    financing: finRows as PropertyFinancingRow[],
  };
}

export interface PropertyTenantDirectoryRow {
  id: number;
  tenant_code: string;
  tenant_name: string;
  tenant_type: string;
  industry: string;
  credit_rating: string;
  payment_reliability: number;
}

export interface PropertyOpsLeaseRow extends PropertyLeaseRow {
  property_id: number;
  property_code: string;
  property_name: string;
}

export interface PropertyOpsMaintenanceRow extends PropertyMaintenanceRow {
  property_id: number;
  property_code: string;
  property_name: string;
}

export interface PropertySaleRow {
  id: number;
  sale_code: string;
  project_name: string | null;
  sim_day: number;
  sim_date: string;
  buyer_name: string;
  unit_label: string;
  units_count: number;
  sale_price: number;
  cost_of_sales: number;
  development_profit: number;
  division: string;
}

export interface PropertyBankAppRow {
  id: number;
  application_code: string;
  sim_day: number;
  applicant_name: string;
  requested_amount: number;
  dscr: number;
  collateral_ltv_pct: number;
  proposed_apy: number;
  decision: string;
  rejection_reason: string | null;
}

export interface PropertyOpsDataset extends PropertyPortfolioDataset {
  tenants: PropertyTenantDirectoryRow[];
  leases: PropertyOpsLeaseRow[];
  maintenanceLogs: PropertyOpsMaintenanceRow[];
  sales: PropertySaleRow[];
  bankApps: PropertyBankAppRow[];
}

export async function loadPropertyOpsDataset(
  ctx: BrandBaseContext
): Promise<PropertyOpsDataset> {
  const sql = getSql();
  const bizId = ctx.brand.id;

  const [base, tenRows, leaseRows, maintRows, saleRows, appRows] =
    await Promise.all([
      loadPropertyPortfolioOverview(ctx),
      sql`
        SELECT
          id, tenant_code, tenant_name, tenant_type, industry,
          credit_rating, payment_reliability::float8 AS payment_reliability
        FROM property_tenants
        WHERE business_id = ${bizId}
        ORDER BY id ASC
      `,
      sql`
        SELECT
          l.id::int AS id, l.property_id, p.property_code, p.property_name,
          l.lease_code, t.tenant_code, t.tenant_name, t.tenant_type,
          t.industry, t.credit_rating, l.units_leased,
          l.monthly_rent::float8 AS monthly_rent,
          l.monthly_service_charge::float8 AS monthly_service_charge,
          l.security_deposit::float8 AS security_deposit,
          l.start_day, l.end_day, l.duration_months, l.is_intercompany,
          l.arrears_balance::float8 AS arrears_balance,
          l.days_overdue, l.status
        FROM property_leases l
        JOIN properties p ON p.id = l.property_id
        JOIN property_tenants t ON t.id = l.tenant_id
        WHERE l.business_id = ${bizId}
        ORDER BY
          CASE l.status
            WHEN 'expiring_soon' THEN 1
            WHEN 'active' THEN 2
            WHEN 'pending' THEN 3
            ELSE 4
          END,
          l.arrears_balance DESC,
          l.id DESC
      `,
      sql`
        SELECT
          ml.id::int AS id, ml.property_id, p.property_code, p.property_name,
          ml.sim_day, ml.sim_date::text AS sim_date,
          ml.maintenance_type, ml.category, ml.vendor_name,
          ml.cost::float8 AS cost, ml.status, ml.notes
        FROM property_maintenance_logs ml
        JOIN properties p ON p.id = ml.property_id
        WHERE ml.business_id = ${bizId}
        ORDER BY ml.sim_day DESC, ml.id DESC
        LIMIT 60
      `,
      sql`
        SELECT
          ps.id::int AS id, ps.sale_code, dp.project_name,
          ps.sim_day, ps.sim_date::text AS sim_date,
          ps.buyer_name, ps.unit_label, ps.units_count,
          ps.sale_price::float8 AS sale_price,
          ps.cost_of_sales::float8 AS cost_of_sales,
          ps.development_profit::float8 AS development_profit,
          ps.division
        FROM property_sales ps
        LEFT JOIN development_projects dp ON dp.id = ps.project_id
        WHERE ps.business_id = ${bizId}
        ORDER BY ps.sim_day DESC, ps.id DESC
        LIMIT 50
      `,
      sql`
        SELECT
          id::int AS id, application_code, sim_day, applicant_name,
          requested_amount::float8 AS requested_amount,
          dscr::float8 AS dscr,
          collateral_ltv_pct::float8 AS collateral_ltv_pct,
          proposed_apy::float8 AS proposed_apy,
          decision, rejection_reason
        FROM bank_loan_applications
        WHERE borrower_business_id = ${bizId}
        ORDER BY sim_day DESC, id DESC
        LIMIT 20
      `,
    ]);

  return {
    ...base,
    tenants: tenRows as PropertyTenantDirectoryRow[],
    leases: leaseRows as PropertyOpsLeaseRow[],
    maintenanceLogs: maintRows as PropertyOpsMaintenanceRow[],
    sales: saleRows as PropertySaleRow[],
    bankApps: appRows as PropertyBankAppRow[],
  };
}

export interface PropertyInvestmentValuationRow {
  sim_day: number;
  sim_date: string;
  active_properties: number;
  total_acquisition_cost: number;
  total_book_value: number;
  total_estimated_market_value: number;
  unrealized_appraisal_surplus: number;
  cash_balance: number;
  accounts_receivable: number;
  cip_development_inventory: number;
  accounting_total_assets: number;
  accounting_total_liabilities: number;
  accounting_book_nav: number;
  appraised_nav_memo: number;
  total_annualized_noi: number;
  portfolio_cap_rate_pct: number;
  gross_rental_yield_pct: number;
  debt_to_asset_pct: number;
  portfolio_ltv_pct: number;
  portfolio_dscr: number;
  annualized_interest_cost: number;
}

export interface PropertyTenantScorecardRow {
  tenant_id: number;
  tenant_code: string;
  tenant_name: string;
  tenant_type: string;
  industry: string;
  credit_rating: string;
  payment_reliability: number;
  lease_count: number;
  active_units_leased: number;
  active_monthly_rent: number;
  current_arrears: number;
  max_days_overdue: number;
  next_lease_expiry_day: number;
  avg_lease_months: number;
  has_intercompany_lease: boolean;
  total_billed: number;
  total_collected: number;
  overdue_events: number;
  collection_rate_pct: number;
  revenue_share_pct: number;
}

export interface PropertyDiagnosticRow {
  diagnostic_code: string;
  severity: "critical" | "warning" | "info";
  entity_scope: string;
  entity_code: string;
  entity_name: string;
  period_window: string;
  metric_value: number;
  benchmark_value: number;
  summary_en: string;
  summary_id: string;
  implication_en: string;
  implication_id: string;
}

export interface PropertyDailyPortfolioAggRow {
  sim_day: number;
  sim_date: string;
  total_units: number;
  occupied_units: number;
  occupancy_rate_pct: number;
  rental_revenue: number;
  service_and_parking_revenue: number;
  operating_expenses: number;
  maintenance_cost: number;
  noi: number;
  depreciation_expense: number;
  book_value: number;
  estimated_market_value: number;
}

export interface PropertyRawDailyRow {
  property_id: number;
  property_code: string;
  property_name: string;
  division: string;
  sim_day: number;
  sim_date: string;
  total_units: number;
  occupied_units: number;
  occupancy_rate_pct: number;
  rental_revenue: number;
  service_and_parking_revenue: number;
  operating_expenses: number;
  maintenance_cost: number;
  noi: number;
  depreciation_expense: number;
  book_value: number;
  estimated_market_value: number;
}

export interface PropertyAnalyticsDataset extends PropertyOpsDataset {
  valuation: PropertyInvestmentValuationRow | null;
  tenantScorecard: PropertyTenantScorecardRow[];
  diagnostics: PropertyDiagnosticRow[];
  balanceSheetHistory: PropertyBalanceSheetSnapshot[];
  dailyPortfolioTrend: PropertyDailyPortfolioAggRow[];
  rawPropertyDaily: PropertyRawDailyRow[];
  decisions: DecisionEvaluation[];
}

export async function loadPropertyAnalyticsDataset(
  ctx: BrandBaseContext
): Promise<PropertyAnalyticsDataset> {
  const sql = getSql();
  const bizId = ctx.brand.id;

  const [
    opsBase,
    valRows,
    tenScoreRows,
    diagRows,
    bsHistRows,
    dailyAggRows,
    rawDailyRows,
    decisions,
  ] = await Promise.all([
    loadPropertyOpsDataset(ctx),
    sql`
      SELECT
        sim_day, sim_date::text AS sim_date, active_properties,
        total_acquisition_cost::float8 AS total_acquisition_cost,
        total_book_value::float8 AS total_book_value,
        total_estimated_market_value::float8 AS total_estimated_market_value,
        unrealized_appraisal_surplus::float8 AS unrealized_appraisal_surplus,
        cash_balance::float8 AS cash_balance,
        accounts_receivable::float8 AS accounts_receivable,
        cip_development_inventory::float8 AS cip_development_inventory,
        accounting_total_assets::float8 AS accounting_total_assets,
        accounting_total_liabilities::float8 AS accounting_total_liabilities,
        accounting_book_nav::float8 AS accounting_book_nav,
        appraised_nav_memo::float8 AS appraised_nav_memo,
        total_annualized_noi::float8 AS total_annualized_noi,
        portfolio_cap_rate_pct::float8 AS portfolio_cap_rate_pct,
        gross_rental_yield_pct::float8 AS gross_rental_yield_pct,
        debt_to_asset_pct::float8 AS debt_to_asset_pct,
        portfolio_ltv_pct::float8 AS portfolio_ltv_pct,
        portfolio_dscr::float8 AS portfolio_dscr,
        annualized_interest_cost::float8 AS annualized_interest_cost
      FROM v_property_investment_valuation
      LIMIT 1
    `,
    sql`
      SELECT
        tenant_id, tenant_code, tenant_name, tenant_type, industry,
        credit_rating, payment_reliability::float8 AS payment_reliability,
        lease_count, active_units_leased,
        active_monthly_rent::float8 AS active_monthly_rent,
        current_arrears::float8 AS current_arrears,
        max_days_overdue, next_lease_expiry_day,
        avg_lease_months::float8 AS avg_lease_months,
        has_intercompany_lease,
        total_billed::float8 AS total_billed,
        total_collected::float8 AS total_collected,
        overdue_events,
        collection_rate_pct::float8 AS collection_rate_pct,
        revenue_share_pct::float8 AS revenue_share_pct
      FROM v_property_tenant_scorecard
      ORDER BY total_collected DESC
    `,
    sql`
      SELECT
        diagnostic_code, severity, entity_scope, entity_code, entity_name,
        period_window,
        metric_value::float8 AS metric_value,
        benchmark_value::float8 AS benchmark_value,
        summary_en, summary_id, implication_en, implication_id
      FROM v_property_diagnostics
      ORDER BY
        CASE severity WHEN 'critical' THEN 1 WHEN 'warning' THEN 2 ELSE 3 END,
        diagnostic_code ASC
    `,
    sql`
      SELECT
        sim_day, sim_date::text AS sim_date,
        cash_balance::float8 AS cash_balance,
        accounts_receivable::float8 AS accounts_receivable,
        cip_development_inventory::float8 AS cip_development_inventory,
        gross_property_assets::float8 AS gross_property_assets,
        accumulated_depreciation::float8 AS accumulated_depreciation,
        net_property_assets::float8 AS net_property_assets,
        total_assets::float8 AS total_assets,
        accounts_payable::float8 AS accounts_payable,
        security_deposits_liability::float8 AS security_deposits_liability,
        total_debt::float8 AS total_debt,
        intercompany_bank_debt::float8 AS intercompany_bank_debt,
        total_liabilities::float8 AS total_liabilities,
        paid_in_equity::float8 AS paid_in_equity,
        retained_earnings::float8 AS retained_earnings,
        total_equity::float8 AS total_equity,
        balance_sheet_imbalance::float8 AS balance_sheet_imbalance,
        operating_cash_flow::float8 AS operating_cash_flow,
        investing_cash_flow::float8 AS investing_cash_flow,
        financing_cash_flow::float8 AS financing_cash_flow,
        estimated_portfolio_market_value::float8 AS estimated_portfolio_market_value
      FROM property_balance_sheet_daily
      WHERE business_id = ${bizId}
      ORDER BY sim_day ASC
    `,
    sql`
      SELECT
        sim_day,
        sim_date::text AS sim_date,
        SUM(total_units)::int AS total_units,
        SUM(occupied_units)::int AS occupied_units,
        ROUND(COALESCE(100.0 * SUM(occupied_units) / NULLIF(SUM(total_units), 0), 0), 2)::float8 AS occupancy_rate_pct,
        ROUND(SUM(rental_revenue), 2)::float8 AS rental_revenue,
        ROUND(SUM(service_and_parking_revenue), 2)::float8 AS service_and_parking_revenue,
        ROUND(SUM(operating_expenses), 2)::float8 AS operating_expenses,
        ROUND(SUM(maintenance_cost), 2)::float8 AS maintenance_cost,
        ROUND(SUM(noi), 2)::float8 AS noi,
        ROUND(SUM(depreciation_expense), 2)::float8 AS depreciation_expense,
        ROUND(SUM(book_value), 2)::float8 AS book_value,
        ROUND(SUM(estimated_market_value), 2)::float8 AS estimated_market_value
      FROM property_daily_metrics
      WHERE business_id = ${bizId}
      GROUP BY sim_day, sim_date
      ORDER BY sim_day ASC
    `,
    sql`
      SELECT
        m.property_id, p.property_code, p.property_name, p.division,
        m.sim_day, m.sim_date::text AS sim_date,
        m.total_units, m.occupied_units,
        m.occupancy_rate_pct::float8 AS occupancy_rate_pct,
        m.rental_revenue::float8 AS rental_revenue,
        m.service_and_parking_revenue::float8 AS service_and_parking_revenue,
        m.operating_expenses::float8 AS operating_expenses,
        m.maintenance_cost::float8 AS maintenance_cost,
        m.noi::float8 AS noi,
        m.depreciation_expense::float8 AS depreciation_expense,
        m.book_value::float8 AS book_value,
        m.estimated_market_value::float8 AS estimated_market_value
      FROM property_daily_metrics m
      JOIN properties p ON p.id = m.property_id
      WHERE m.business_id = ${bizId}
      ORDER BY m.sim_day ASC, m.property_id ASC
    `,
    loadEvaluatedDecisions({ businessId: bizId }),
  ]);

  return {
    ...opsBase,
    valuation: (valRows[0] as PropertyInvestmentValuationRow | undefined) ?? null,
    tenantScorecard: tenScoreRows as PropertyTenantScorecardRow[],
    diagnostics: diagRows as PropertyDiagnosticRow[],
    balanceSheetHistory: bsHistRows as PropertyBalanceSheetSnapshot[],
    dailyPortfolioTrend: dailyAggRows as PropertyDailyPortfolioAggRow[],
    rawPropertyDaily: rawDailyRows as PropertyRawDailyRow[],
    decisions,
  };
}
