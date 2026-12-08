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
  viewCounts: Array<{ viewName: string; rowCount: number; sourceTables: string }>;
  consistency: {
    maxAbsDrift: number;
    maxLedgerImbalance: number;
    maxBsImbalance: number;
    holdingEliminationVariance: number;
    occupiedUnitsParityDiff: number;
    cashParityDiff: number;
    debtParityDiff: number;
    cipParityDiff: number;
    arParityDiff: number;
    bookValueParityDiff: number;
    simDayParityDiff: number;
    bsLatestSimDay: number;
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
    intercompanyLeases: Array<{
      leaseCode: string;
      tenantName: string;
      counterpartySlug: string;
      propertyCode: string;
      status: string;
      monthlyTotal: number;
      startDay: number;
      endDay: number;
    }>;
  };
}

const VIEW_SOURCE_MAP: Record<string, string> = {
  dim_property: "properties, businesses",
  dim_property_tenant: "property_tenants, businesses",
  dim_development_project: "development_projects, businesses",
  fact_property_daily_performance: "property_daily_metrics, properties, businesses",
  fact_property_rental_ledger: "property_rental_transactions, property_leases, property_tenants, properties, businesses",
  v_property_portfolio_summary: "properties, property_daily_metrics, property_leases, businesses",
  v_property_division_pnl: "property_daily_metrics, properties, property_sales",
  v_property_investment_valuation: "property_balance_sheet_daily, v_property_portfolio_summary, property_financing",
  v_property_development_scorecard: "development_projects",
  v_property_tenant_scorecard: "property_tenants, property_leases, property_rental_transactions",
  v_property_diagnostics: "property_daily_metrics, properties, development_projects, v_property_portfolio_summary, v_property_tenant_scorecard",
};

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
    icLeaseRows,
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
      WITH latest_bs AS (
        SELECT
          sim_day,
          cash_balance,
          accounts_receivable,
          cip_development_inventory,
          net_property_assets,
          total_debt
        FROM property_balance_sheet_daily
        WHERE business_id = ${businessId}
        ORDER BY sim_day DESC
        LIMIT 1
      )
      SELECT
        COALESCE((
          SELECT SUM(ABS(p.occupied_units - COALESCE(lease_sum.u, 0)))
          FROM properties p
          LEFT JOIN (
            SELECT property_id, SUM(units_leased)::int AS u
            FROM property_leases
            WHERE status IN ('active', 'expiring_soon')
            GROUP BY property_id
          ) lease_sum ON lease_sum.property_id = p.id
          WHERE p.business_id = ${businessId} AND p.status = 'active'
        ), 0)::int AS occ_diff,
        COALESCE((SELECT sim_day FROM latest_bs), -1)::int AS bs_sim_day,
        ABS(
          COALESCE((SELECT cash_balance FROM latest_bs), 0) -
          COALESCE((SELECT cash_balance FROM businesses WHERE id = ${businessId}), 0)
        )::float8 AS bs_cash_diff,
        ABS(
          COALESCE((SELECT total_debt FROM latest_bs), 0) -
          COALESCE((SELECT SUM(outstanding_balance) FROM property_financing WHERE business_id = ${businessId} AND status = 'active'), 0)
        )::float8 AS bs_debt_diff,
        ABS(
          COALESCE((SELECT cip_development_inventory FROM latest_bs), 0) -
          COALESCE((SELECT SUM(cip_inventory_balance) FROM development_projects WHERE business_id = ${businessId}), 0)
        )::float8 AS bs_cip_diff,
        ABS(
          COALESCE((SELECT accounts_receivable FROM latest_bs), 0) -
          COALESCE((SELECT SUM(arrears_balance) FROM property_leases WHERE business_id = ${businessId}), 0)
        )::float8 AS bs_ar_diff,
        ABS(
          COALESCE((SELECT net_property_assets FROM latest_bs), 0) -
          COALESCE((SELECT SUM(current_book_value) FROM properties WHERE business_id = ${businessId} AND status != 'inactive'), 0)
        )::float8 AS bs_book_diff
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
    sql`
      SELECT
        l.lease_code,
        t.tenant_name,
        COALESCE(cp.slug, 'holding-internal') AS counterparty_slug,
        p.property_code,
        l.status,
        ROUND((l.monthly_rent + l.monthly_service_charge), 2)::float8 AS monthly_total,
        l.start_day,
        l.end_day
      FROM property_leases l
      JOIN property_tenants t ON t.id = l.tenant_id
      JOIN properties p ON p.id = l.property_id
      LEFT JOIN businesses cp ON cp.id = l.counterparty_business_id
      WHERE l.business_id = ${businessId} AND l.is_intercompany = true
      ORDER BY l.id ASC
    `,
  ]);

  const dbLatencyMs = Date.now() - t0;
  const clk = (clockRows[0] ?? {}) as Record<string, unknown>;
  const cnt = (countsRows[0] ?? {}) as Record<string, number>;
  const rec = (reconRows[0] ?? {}) as Record<string, number>;
  const elim = (elimRows[0] ?? {}) as Record<string, number>;
  const par = (parityRows[0] ?? {}) as Record<string, number>;
  const ic = (icRows[0] ?? {}) as Record<string, unknown>;

  const currentSimDay = Number(clk.current_sim_day ?? 0);
  const bsLatestSimDay = Number(par.bs_sim_day ?? -1);
  const simDayParityDiff = bsLatestSimDay >= 0 ? Math.abs(currentSimDay - bsLatestSimDay) : 0;

  const maxAbsDrift = Number(rec.max_drift ?? 0);
  const maxLedgerImbalance = Number(rec.max_imbal ?? 0);
  const maxBsImbalance = Number(rec.max_bs_imbal ?? 0);
  const holdingEliminationVariance = Number(elim.elim_var ?? 0);
  const occupiedUnitsParityDiff = Number(par.occ_diff ?? 0);

  const bankAccBal = Number(ic.bank_acc_bal ?? 0);
  const bizCash = Number(ic.biz_cash ?? 0);
  const bankCashDiff = Math.round(Math.abs(bankAccBal - bizCash) * 10000) / 10000;
  const bsCashDiff = Number(par.bs_cash_diff ?? 0);
  const cashParityDiff = Math.max(bankCashDiff, bsCashDiff);

  const bankLoanTot = Number(ic.bank_loan_tot ?? 0);
  const propFinTot = Number(ic.prop_fin_tot ?? 0);
  const debtParityDiff = Math.max(
    Math.round(Math.abs(bankLoanTot - propFinTot) * 10000) / 10000,
    Number(par.bs_debt_diff ?? 0)
  );
  const cipParityDiff = Number(par.bs_cip_diff ?? 0);
  const arParityDiff = Number(par.bs_ar_diff ?? 0);
  const bookValueParityDiff = Number(par.bs_book_diff ?? 0);

  const viewDefs: Array<[string, number]> = [
    ["dim_property", cnt.v_dim_prop ?? 0],
    ["dim_property_tenant", cnt.v_dim_ten ?? 0],
    ["dim_development_project", cnt.v_dim_proj ?? 0],
    ["fact_property_daily_performance", cnt.v_fact_perf ?? 0],
    ["fact_property_rental_ledger", cnt.v_fact_rent ?? 0],
    ["v_property_portfolio_summary", cnt.v_port ?? 0],
    ["v_property_division_pnl", cnt.v_div ?? 0],
    ["v_property_investment_valuation", cnt.v_val ?? 0],
    ["v_property_development_scorecard", cnt.v_dev ?? 0],
    ["v_property_tenant_scorecard", cnt.v_ten ?? 0],
    ["v_property_diagnostics", cnt.v_diag ?? 0],
  ];

  return {
    generatedAt: new Date().toISOString(),
    dbStatus: "connected",
    dbLatencyMs,
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "development",
    region: process.env.VERCEL_REGION ?? "local",
    nodeVersion: process.version,
    simClock: {
      currentSimDay,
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
    viewCounts: viewDefs.map(([viewName, rowCount]) => ({
      viewName,
      rowCount,
      sourceTables: VIEW_SOURCE_MAP[viewName] ?? "",
    })),
    consistency: {
      maxAbsDrift,
      maxLedgerImbalance,
      maxBsImbalance,
      holdingEliminationVariance,
      occupiedUnitsParityDiff,
      cashParityDiff,
      debtParityDiff,
      cipParityDiff,
      arParityDiff,
      bookValueParityDiff,
      simDayParityDiff,
      bsLatestSimDay,
      isReconciled:
        maxAbsDrift <= 0.0001 &&
        maxLedgerImbalance <= 0.0001 &&
        maxBsImbalance <= 0.0001 &&
        holdingEliminationVariance <= 0.0001 &&
        occupiedUnitsParityDiff === 0 &&
        cashParityDiff <= 0.01 &&
        debtParityDiff <= 0.01 &&
        cipParityDiff <= 0.01 &&
        arParityDiff <= 0.01 &&
        bookValueParityDiff <= 0.01 &&
        simDayParityDiff === 0,
    },
    intercompany: {
      bankAccountCode: ic.bank_acc_code ? String(ic.bank_acc_code) : null,
      bankAccountBalance: bankAccBal,
      bizCashBalance: bizCash,
      cashParityDiff: bankCashDiff,
      activeCreLoansCount: Number(ic.cre_loans_cnt ?? 0),
      bankLoanPrincipalTotal: bankLoanTot,
      propFinancingTotal: propFinTot,
      cairnLeaseCode: ic.cairn_code ? String(ic.cairn_code) : null,
      cairnLeaseStatus: ic.cairn_status ? String(ic.cairn_status) : null,
      cairnMonthlyRent: Number(ic.cairn_rent ?? 0),
      intercompanyLeases: (icLeaseRows as Array<Record<string, unknown>>).map((r) => ({
        leaseCode: String(r.lease_code),
        tenantName: String(r.tenant_name),
        counterpartySlug: String(r.counterparty_slug),
        propertyCode: String(r.property_code),
        status: String(r.status),
        monthlyTotal: Number(r.monthly_total ?? 0),
        startDay: Number(r.start_day ?? 0),
        endDay: Number(r.end_day ?? 0),
      })),
    },
  };
}
