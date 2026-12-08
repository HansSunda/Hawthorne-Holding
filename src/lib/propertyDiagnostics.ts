import { getSql } from "@/lib/db";

export interface PropertyConfigDiagnostics {
  generatedAt: string;
  dbStatus: "connected" | "error";
  dbLatencyMs: number;
  environment: string;
  region: string;
  nodeVersion: string;
  simClock: {
    currentSimDay: number;
    simDate: string;
    isRunning: boolean;
    lastRealTickAt: string | null;
  };
  tableCounts: Array<{ tableName: string; rowCount: number }>;
  viewCounts: Array<{ viewName: string; rowCount: number }>;
  consistency: {
    maxAbsDrift: number;
    maxLedgerImbalance: number;
    maxBsImbalance: number;
    holdingEliminationVariance: number;
    occupiedUnitsParityDiff: number;
    isReconciled: boolean;
  };
  intercompany: {
    bankAccountCode: string | null;
    bankAccountBalance: number;
    bizCashBalance: number;
    cashParityDiff: number;
    activeCreLoansCount: number;
    bankLoanPrincipalTotal: number;
    propFinancingTotal: number;
    cairnLeaseCode: string | null;
    cairnLeaseStatus: string | null;
    cairnMonthlyRent: number;
  };
}

export async function loadPropertyConfigurationDiagnostics(
  businessId: number
): Promise<PropertyConfigDiagnostics> {
  const sql = getSql();
  const t0 = Date.now();

  const [
    clockRows,
    countsRows,
    reconRows,
    elimRows,
    parityRows,
    icRows,
  ] = await Promise.all([
    sql`
      SELECT
        current_sim_day,
        sim_date::text AS sim_date,
        is_running,
        last_real_tick_at::text AS last_real_tick_at
      FROM sim_global_clock
      WHERE id = 1
      LIMIT 1
    `,
    sql`
      SELECT
        (SELECT COUNT(*)::int FROM properties WHERE business_id = ${businessId}) AS c_properties,
        (SELECT COUNT(*)::int FROM property_acquisition_market) AS c_market,
        (SELECT COUNT(*)::int FROM property_tenants WHERE business_id = ${businessId}) AS c_tenants,
        (SELECT COUNT(*)::int FROM property_leases WHERE business_id = ${businessId}) AS c_leases,
        (SELECT COUNT(*)::int FROM property_rental_transactions WHERE business_id = ${businessId}) AS c_rental_tx,
        (SELECT COUNT(*)::int FROM development_projects WHERE business_id = ${businessId}) AS c_projects,
        (SELECT COUNT(*)::int FROM property_sales WHERE business_id = ${businessId}) AS c_sales,
        (SELECT COUNT(*)::int FROM property_maintenance_logs WHERE business_id = ${businessId}) AS c_maint,
        (SELECT COUNT(*)::int FROM property_daily_metrics WHERE business_id = ${businessId}) AS c_daily,
        (SELECT COUNT(*)::int FROM property_financing WHERE business_id = ${businessId}) AS c_financing,
        (SELECT COUNT(*)::int FROM property_balance_sheet_daily WHERE business_id = ${businessId}) AS c_bs,
        (SELECT COUNT(*)::int FROM dim_property) AS v_dim_prop,
        (SELECT COUNT(*)::int FROM dim_property_tenant) AS v_dim_ten,
        (SELECT COUNT(*)::int FROM dim_development_project) AS v_dim_proj,
        (SELECT COUNT(*)::int FROM fact_property_daily_performance) AS v_fact_perf,
        (SELECT COUNT(*)::int FROM fact_property_rental_ledger) AS v_fact_rent,
        (SELECT COUNT(*)::int FROM v_property_portfolio_summary) AS v_port,
        (SELECT COUNT(*)::int FROM v_property_division_pnl) AS v_div,
        (SELECT COUNT(*)::int FROM v_property_investment_valuation) AS v_val,
        (SELECT COUNT(*)::int FROM v_property_development_scorecard) AS v_dev,
        (SELECT COUNT(*)::int FROM v_property_tenant_scorecard) AS v_ten,
        (SELECT COUNT(*)::int FROM v_property_diagnostics) AS v_diag
    `,
    sql`
      SELECT
        COALESCE(MAX(ABS(accounting_drift)), 0)::float8 AS max_drift,
        COALESCE(MAX(ledger_imbalance), 0)::float8 AS max_imbal,
        (
          SELECT COALESCE(MAX(ABS(balance_sheet_imbalance)), 0)::float8
          FROM property_balance_sheet_daily
          WHERE business_id = ${businessId}
        ) AS max_bs_imbal
      FROM v_holding_accounting_reconciliation
      WHERE slug = 'hawthorne-properties'
    `,
    sql`
      SELECT COALESCE(MAX(ABS(elimination_variance)), 0)::float8 AS elim_var
      FROM v_holding_consolidated_daily
    `,
    sql`
      SELECT COALESCE(SUM(ABS(p.occupied_units - COALESCE(lease_sum.u, 0))), 0)::int AS occ_diff
      FROM properties p
      LEFT JOIN (
        SELECT property_id, SUM(units_leased)::int AS u
        FROM property_leases
        WHERE status IN ('active', 'expiring_soon')
        GROUP BY property_id
      ) lease_sum ON lease_sum.property_id = p.id
      WHERE p.business_id = ${businessId} AND p.status = 'active'
    `,
    sql`
      SELECT
        (SELECT account_code FROM bank_accounts WHERE owner_business_id = ${businessId} AND account_scope = 'internal_subsidiary' LIMIT 1) AS bank_acc_code,
        (SELECT COALESCE(balance, 0)::float8 FROM bank_accounts WHERE owner_business_id = ${businessId} AND account_scope = 'internal_subsidiary' LIMIT 1) AS bank_acc_bal,
        (SELECT cash_balance::float8 FROM businesses WHERE id = ${businessId}) AS biz_cash,
        (SELECT COUNT(*)::int FROM bank_loans WHERE borrower_business_id = ${businessId} AND status = 'active') AS cre_loans_cnt,
        (SELECT COALESCE(SUM(outstanding_balance), 0)::float8 FROM bank_loans WHERE borrower_business_id = ${businessId} AND status = 'active') AS bank_loan_tot,
        (SELECT COALESCE(SUM(outstanding_balance), 0)::float8 FROM property_financing WHERE business_id = ${businessId} AND status = 'active') AS prop_fin_tot,
        (SELECT lease_code FROM property_leases WHERE business_id = ${businessId} AND is_intercompany = true ORDER BY id DESC LIMIT 1) AS cairn_code,
        (SELECT status FROM property_leases WHERE business_id = ${businessId} AND is_intercompany = true ORDER BY id DESC LIMIT 1) AS cairn_status,
        (SELECT COALESCE(monthly_rent, 0)::float8 FROM property_leases WHERE business_id = ${businessId} AND is_intercompany = true ORDER BY id DESC LIMIT 1) AS cairn_rent
    `,
  ]);

  const dbLatencyMs = Date.now() - t0;
  const clk = (clockRows[0] ?? {}) as Record<string, unknown>;
  const cnt = (countsRows[0] ?? {}) as Record<string, number>;
  const rec = (reconRows[0] ?? {}) as Record<string, number>;
  const elim = (elimRows[0] ?? {}) as Record<string, number>;
  const par = (parityRows[0] ?? {}) as Record<string, number>;
  const ic = (icRows[0] ?? {}) as Record<string, unknown>;

  const maxAbsDrift = Number(rec.max_drift ?? 0);
  const maxLedgerImbalance = Number(rec.max_imbal ?? 0);
  const maxBsImbalance = Number(rec.max_bs_imbal ?? 0);
  const holdingEliminationVariance = Number(elim.elim_var ?? 0);
  const occupiedUnitsParityDiff = Number(par.occ_diff ?? 0);

  const bankAccBal = Number(ic.bank_acc_bal ?? 0);
  const bizCash = Number(ic.biz_cash ?? 0);

  return {
    generatedAt: new Date().toISOString(),
    dbStatus: "connected",
    dbLatencyMs,
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "development",
    region: process.env.VERCEL_REGION ?? "local",
    nodeVersion: process.version,
    simClock: {
      currentSimDay: Number(clk.current_sim_day ?? 0),
      simDate: String(clk.sim_date ?? ""),
      isRunning: Boolean(clk.is_running),
      lastRealTickAt: clk.last_real_tick_at ? String(clk.last_real_tick_at) : null,
    },
    tableCounts: [
      { tableName: "properties", rowCount: cnt.c_properties ?? 0 },
      { tableName: "property_acquisition_market", rowCount: cnt.c_market ?? 0 },
      { tableName: "property_tenants", rowCount: cnt.c_tenants ?? 0 },
      { tableName: "property_leases", rowCount: cnt.c_leases ?? 0 },
      { tableName: "property_rental_transactions", rowCount: cnt.c_rental_tx ?? 0 },
      { tableName: "development_projects", rowCount: cnt.c_projects ?? 0 },
      { tableName: "property_sales", rowCount: cnt.c_sales ?? 0 },
      { tableName: "property_maintenance_logs", rowCount: cnt.c_maint ?? 0 },
      { tableName: "property_daily_metrics", rowCount: cnt.c_daily ?? 0 },
      { tableName: "property_financing", rowCount: cnt.c_financing ?? 0 },
      { tableName: "property_balance_sheet_daily", rowCount: cnt.c_bs ?? 0 },
    ],
    viewCounts: [
      { viewName: "dim_property", rowCount: cnt.v_dim_prop ?? 0 },
      { viewName: "dim_property_tenant", rowCount: cnt.v_dim_ten ?? 0 },
      { viewName: "dim_development_project", rowCount: cnt.v_dim_proj ?? 0 },
      { viewName: "fact_property_daily_performance", rowCount: cnt.v_fact_perf ?? 0 },
      { viewName: "fact_property_rental_ledger", rowCount: cnt.v_fact_rent ?? 0 },
      { viewName: "v_property_portfolio_summary", rowCount: cnt.v_port ?? 0 },
      { viewName: "v_property_division_pnl", rowCount: cnt.v_div ?? 0 },
      { viewName: "v_property_investment_valuation", rowCount: cnt.v_val ?? 0 },
      { viewName: "v_property_development_scorecard", rowCount: cnt.v_dev ?? 0 },
      { viewName: "v_property_tenant_scorecard", rowCount: cnt.v_ten ?? 0 },
      { viewName: "v_property_diagnostics", rowCount: cnt.v_diag ?? 0 },
    ],
    consistency: {
      maxAbsDrift,
      maxLedgerImbalance,
      maxBsImbalance,
      holdingEliminationVariance,
      occupiedUnitsParityDiff,
      isReconciled:
        maxAbsDrift <= 0.0001 &&
        maxLedgerImbalance <= 0.0001 &&
        maxBsImbalance <= 0.0001 &&
        holdingEliminationVariance <= 0.0001,
    },
    intercompany: {
      bankAccountCode: ic.bank_acc_code ? String(ic.bank_acc_code) : null,
      bankAccountBalance: bankAccBal,
      bizCashBalance: bizCash,
      cashParityDiff: Math.round(Math.abs(bankAccBal - bizCash) * 10000) / 10000,
      activeCreLoansCount: Number(ic.cre_loans_cnt ?? 0),
      bankLoanPrincipalTotal: Number(ic.bank_loan_tot ?? 0),
      propFinancingTotal: Number(ic.prop_fin_tot ?? 0),
      cairnLeaseCode: ic.cairn_code ? String(ic.cairn_code) : null,
      cairnLeaseStatus: ic.cairn_status ? String(ic.cairn_status) : null,
      cairnMonthlyRent: Number(ic.cairn_rent ?? 0),
    },
  };
}
