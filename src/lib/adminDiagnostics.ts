import { getSql } from "@/lib/db";

export interface AdminDiagnosticsPayload {
  accessLevel: "admin" | "analyst";
  generatedAt: string;
  systemOverview: {
    platformStatus: "healthy" | "degraded";
    currentSimDay: number;
    simDate: string;
    isRunning: boolean;
    activeBusinesses: number;
    totalUsers: number;
    totalCustomers: number;
    totalOrders: number;
    totalShipments: number;
    totalBankTx: number;
    totalLedgerEntries: number;
    appliedMigrationsCount: number;
    dbLatencyMs: number;
  };
  dataIntegrity: {
    maxAbsDrift: number;
    driftRowsCount: number;
    reconciliationStatus: "RECONCILED" | "DRIFT_DETECTED";
    intercompanyEliminationVariance: number;
    nullCustomerOrders: number;
    orphanedLoanSchedules: number;
    perBrandAudit: Array<{
      slug: string;
      brandName: string;
      sector: string;
      latestDay: number;
      endingCash: number;
      maxAbsDrift: number;
      status: string;
    }>;
  };
  databaseMonitoring: {
    dbSizeMb: number;
    freeTierLimitMb: number;
    usagePct: number;
    activeConnections: number;
    tableCount: number;
    viewCount: number;
    topTables: Array<{
      tableName: string;
      rowEstimate: number;
      totalSizeMb: number;
    }>;
  } | null;
  schemaExplorer: Array<{
    tableName: string;
    tableType: "BASE TABLE" | "VIEW";
    rowEstimate: number;
    sizeMb: number;
    primaryKeys: string[];
    foreignKeys: Array<{
      column: string;
      refTable: string;
      refColumn: string;
    }>;
    columns: Array<{
      name: string;
      dataType: string;
      nullable: boolean;
    }>;
  }> | null;
  activityLog: {
    total24h: number;
    warnings24h: number;
    errors24h: number;
    entries: Array<{
      id: number;
      createdAt: string;
      category: string;
      action: string;
      actorEmail: string | null;
      actorRole: string | null;
      statusCode: number;
      durationMs: number;
      severity: "info" | "warn" | "error";
      details: Record<string, unknown>;
    }>;
  } | null;
  infrastructure: {
    nodeVersion: string;
    platform: string;
    vercelEnv: string;
    vercelRegion: string;
    envPresence: Array<{ key: string; present: boolean }>;
    migrations: Array<{ filename: string; appliedAt: string }>;
  } | null;
  configuration: Array<{
    configKey: string;
    configValue: string;
    valueType: "string" | "number" | "boolean" | "enum";
    category: string;
    description: string;
    updatedByEmail: string | null;
    updatedAt: string;
  }> | null;
}

export async function loadAdminDiagnostics(
  role: "admin" | "analyst"
): Promise<AdminDiagnosticsPayload> {
  const sql = getSql();
  const t0 = Date.now();

  const [overviewRows, integrityRows, elimRows, brandAuditRows] =
    await Promise.all([
      sql`
        SELECT
          c.current_sim_day,
          c.sim_date::text AS sim_date,
          c.is_running,
          (SELECT COUNT(*)::int FROM businesses WHERE status = 'active') AS active_businesses,
          (SELECT COUNT(*)::int FROM users) AS total_users,
          (SELECT COUNT(*)::int FROM market_customers) AS total_customers,
          (SELECT COUNT(*)::int FROM orders) AS total_orders,
          (SELECT COUNT(*)::int FROM shipments) AS total_shipments,
          (SELECT COUNT(*)::int FROM bank_daily_transactions) AS total_bank_tx,
          (SELECT COUNT(*)::int FROM ledger_entries) AS total_ledger_entries,
          (SELECT COUNT(*)::int FROM schema_migrations) AS applied_migrations_count
        FROM sim_global_clock c
        WHERE c.id = 1
        LIMIT 1
      `,
      sql`
        SELECT
          COALESCE(MAX(ABS(accounting_drift)), 0)::float8 AS max_abs_drift,
          SUM(CASE WHEN ABS(accounting_drift) > 0.0001 THEN 1 ELSE 0 END)::int AS drift_rows_count,
          (SELECT COUNT(*)::int FROM orders WHERE customer_id IS NULL) AS null_customer_orders,
          (
            SELECT COUNT(*)::int
            FROM bank_loan_schedules s
            LEFT JOIN bank_loans l ON l.id = s.loan_id
            WHERE l.id IS NULL
          ) AS orphaned_loan_schedules
        FROM daily_business_pnl
      `,
      sql`
        SELECT COALESCE(ROUND(SUM(ABS(elimination_variance))::numeric, 4), 0)::float8 AS elim_var
        FROM v_holding_consolidated_daily
      `,
      sql`
        SELECT
          b.slug,
          b.brand_name,
          b.sector,
          COALESCE(MAX(p.sim_day), 0)::int AS latest_day,
          b.cash_balance::float8 AS ending_cash,
          COALESCE(MAX(ABS(p.accounting_drift)), 0)::float8 AS max_abs_drift
        FROM businesses b
        LEFT JOIN daily_business_pnl p ON p.business_id = b.id
        GROUP BY b.id, b.slug, b.brand_name, b.sector, b.cash_balance
        ORDER BY b.id ASC
      `,
    ]);

  const dbLatencyMs = Date.now() - t0;
  const ov = (overviewRows[0] ?? {}) as Record<string, unknown>;
  const integ = (integrityRows[0] ?? {}) as Record<string, unknown>;
  const maxAbsDrift = Number(integ.max_abs_drift ?? 0);
  const elimVar = Number((elimRows[0] as { elim_var?: number } | undefined)?.elim_var ?? 0);

  const systemOverview: AdminDiagnosticsPayload["systemOverview"] = {
    platformStatus: maxAbsDrift <= 0.0001 ? "healthy" : "degraded",
    currentSimDay: Number(ov.current_sim_day ?? 0),
    simDate: String(ov.sim_date ?? ""),
    isRunning: Boolean(ov.is_running),
    activeBusinesses: Number(ov.active_businesses ?? 0),
    totalUsers: Number(ov.total_users ?? 0),
    totalCustomers: Number(ov.total_customers ?? 0),
    totalOrders: Number(ov.total_orders ?? 0),
    totalShipments: Number(ov.total_shipments ?? 0),
    totalBankTx: Number(ov.total_bank_tx ?? 0),
    totalLedgerEntries: Number(ov.total_ledger_entries ?? 0),
    appliedMigrationsCount: Number(ov.applied_migrations_count ?? 0),
    dbLatencyMs,
  };

  const dataIntegrity: AdminDiagnosticsPayload["dataIntegrity"] = {
    maxAbsDrift,
    driftRowsCount: Number(integ.drift_rows_count ?? 0),
    reconciliationStatus: maxAbsDrift <= 0.0001 ? "RECONCILED" : "DRIFT_DETECTED",
    intercompanyEliminationVariance: elimVar,
    nullCustomerOrders: Number(integ.null_customer_orders ?? 0),
    orphanedLoanSchedules: Number(integ.orphaned_loan_schedules ?? 0),
    perBrandAudit: (brandAuditRows as Array<Record<string, unknown>>).map((r) => {
      const d = Number(r.max_abs_drift ?? 0);
      return {
        slug: String(r.slug),
        brandName: String(r.brand_name),
        sector: String(r.sector),
        latestDay: Number(r.latest_day ?? 0),
        endingCash: Number(r.ending_cash ?? 0),
        maxAbsDrift: d,
        status: d <= 0.0001 ? "RECONCILED" : "DRIFT_DETECTED",
      };
    }),
  };

  if (role !== "admin") {
    return {
      accessLevel: role,
      generatedAt: new Date().toISOString(),
      systemOverview,
      dataIntegrity,
      databaseMonitoring: null,
      schemaExplorer: null,
      activityLog: null,
      infrastructure: null,
      configuration: null,
    };
  }

  // Admin-only sections
  const [
    dbStatsRows,
    topTableRows,
    schemaTablesRows,
    schemaColsRows,
    pkRows,
    fkRows,
    actStatsRows,
    actRows,
    migRows,
    cfgRows,
  ] = await Promise.all([
    sql`
      SELECT
        ROUND((pg_database_size(current_database())::numeric / 1048576.0), 2)::float8 AS db_size_mb,
        (SELECT COUNT(*)::int FROM pg_stat_activity WHERE datname = current_database()) AS active_connections,
        (SELECT COUNT(*)::int FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE') AS table_count,
        (SELECT COUNT(*)::int FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'VIEW') AS view_count
    `,
    sql`
      SELECT
        relname AS table_name,
        GREATEST(0, n_live_tup)::int AS row_estimate,
        ROUND((pg_total_relation_size(relid)::numeric / 1048576.0), 2)::float8 AS total_size_mb
      FROM pg_stat_user_tables
      ORDER BY pg_total_relation_size(relid) DESC
      LIMIT 15
    `,
    sql`
      SELECT
        t.table_name,
        t.table_type,
        COALESCE(s.n_live_tup, 0)::int AS row_estimate,
        CASE
          WHEN t.table_type = 'BASE TABLE' AND c.oid IS NOT NULL
            THEN ROUND((pg_total_relation_size(c.oid)::numeric / 1048576.0), 2)::float8
          ELSE 0
        END AS size_mb
      FROM information_schema.tables t
      LEFT JOIN pg_class c
        ON c.relname = t.table_name
       AND c.relnamespace = 'public'::regnamespace
      LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
      WHERE t.table_schema = 'public'
        AND t.table_name <> 'user_sessions'
      ORDER BY t.table_type, t.table_name
    `,
    sql`
      SELECT
        table_name,
        column_name,
        data_type,
        (is_nullable = 'YES') AS nullable
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name <> 'user_sessions'
      ORDER BY table_name, ordinal_position
    `,
    sql`
      SELECT
        tc.table_name,
        kcu.column_name
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name
       AND tc.table_schema = kcu.table_schema
      WHERE tc.table_schema = 'public'
        AND tc.constraint_type = 'PRIMARY KEY'
    `,
    sql`
      SELECT
        tc.table_name,
        kcu.column_name,
        ccu.table_name AS ref_table,
        ccu.column_name AS ref_column
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name
       AND tc.table_schema = kcu.table_schema
      JOIN information_schema.constraint_column_usage ccu
        ON ccu.constraint_name = tc.constraint_name
       AND ccu.table_schema = tc.table_schema
      WHERE tc.table_schema = 'public'
        AND tc.constraint_type = 'FOREIGN KEY'
    `,
    sql`
      SELECT
        COUNT(*)::int AS total_24h,
        SUM(CASE WHEN severity = 'warn' THEN 1 ELSE 0 END)::int AS warnings_24h,
        SUM(CASE WHEN severity = 'error' THEN 1 ELSE 0 END)::int AS errors_24h
      FROM system_activity_log
      WHERE created_at >= now() - interval '24 hours'
    `,
    sql`
      SELECT
        id::int AS id,
        created_at::text AS created_at,
        category,
        action,
        actor_email,
        actor_role,
        status_code,
        duration_ms,
        severity,
        details
      FROM system_activity_log
      ORDER BY created_at DESC, id DESC
      LIMIT 50
    `,
    sql`
      SELECT filename, applied_at::text AS applied_at
      FROM schema_migrations
      ORDER BY filename DESC
    `,
    sql`
      SELECT
        config_key,
        config_value,
        value_type,
        category,
        description,
        updated_by_email,
        updated_at::text AS updated_at
      FROM system_configuration
      ORDER BY category ASC, config_key ASC
    `,
  ]);

  const dbStat = (dbStatsRows[0] ?? {}) as Record<string, unknown>;
  const dbSizeMb = Number(dbStat.db_size_mb ?? 0);
  const freeTierLimitMb = 512;

  const databaseMonitoring: NonNullable<AdminDiagnosticsPayload["databaseMonitoring"]> = {
    dbSizeMb,
    freeTierLimitMb,
    usagePct: Math.round((dbSizeMb / freeTierLimitMb) * 1000) / 10,
    activeConnections: Number(dbStat.active_connections ?? 1),
    tableCount: Number(dbStat.table_count ?? 0),
    viewCount: Number(dbStat.view_count ?? 0),
    topTables: (topTableRows as Array<Record<string, unknown>>).map((r) => ({
      tableName: String(r.table_name),
      rowEstimate: Number(r.row_estimate ?? 0),
      totalSizeMb: Number(r.total_size_mb ?? 0),
    })),
  };

  const pkByTable = new Map<string, string[]>();
  for (const r of pkRows as Array<{ table_name: string; column_name: string }>) {
    const arr = pkByTable.get(r.table_name) ?? [];
    arr.push(r.column_name);
    pkByTable.set(r.table_name, arr);
  }

  const fkByTable = new Map<
    string,
    Array<{ column: string; refTable: string; refColumn: string }>
  >();
  for (const r of fkRows as Array<{
    table_name: string;
    column_name: string;
    ref_table: string;
    ref_column: string;
  }>) {
    const arr = fkByTable.get(r.table_name) ?? [];
    arr.push({
      column: r.column_name,
      refTable: r.ref_table,
      refColumn: r.ref_column,
    });
    fkByTable.set(r.table_name, arr);
  }

  const colsByTable = new Map<
    string,
    Array<{ name: string; dataType: string; nullable: boolean }>
  >();
  for (const r of schemaColsRows as Array<{
    table_name: string;
    column_name: string;
    data_type: string;
    nullable: boolean;
  }>) {
    const arr = colsByTable.get(r.table_name) ?? [];
    arr.push({
      name: r.column_name,
      dataType: r.data_type,
      nullable: r.nullable,
    });
    colsByTable.set(r.table_name, arr);
  }

  const schemaExplorer: NonNullable<AdminDiagnosticsPayload["schemaExplorer"]> = (
    schemaTablesRows as Array<{
      table_name: string;
      table_type: "BASE TABLE" | "VIEW";
      row_estimate: number;
      size_mb: number;
    }>
  ).map((t) => ({
    tableName: t.table_name,
    tableType: t.table_type,
    rowEstimate: Number(t.row_estimate ?? 0),
    sizeMb: Number(t.size_mb ?? 0),
    primaryKeys: pkByTable.get(t.table_name) ?? [],
    foreignKeys: fkByTable.get(t.table_name) ?? [],
    columns: colsByTable.get(t.table_name) ?? [],
  }));

  const actStat = (actStatsRows[0] ?? {}) as Record<string, unknown>;
  const activityLog: NonNullable<AdminDiagnosticsPayload["activityLog"]> = {
    total24h: Number(actStat.total_24h ?? 0),
    warnings24h: Number(actStat.warnings_24h ?? 0),
    errors24h: Number(actStat.errors_24h ?? 0),
    entries: (actRows as Array<Record<string, unknown>>).map((r) => ({
      id: Number(r.id),
      createdAt: String(r.created_at),
      category: String(r.category),
      action: String(r.action),
      actorEmail: r.actor_email ? String(r.actor_email) : null,
      actorRole: r.actor_role ? String(r.actor_role) : null,
      statusCode: Number(r.status_code ?? 200),
      durationMs: Number(r.duration_ms ?? 0),
      severity: (r.severity as "info" | "warn" | "error") ?? "info",
      details:
        typeof r.details === "object" && r.details !== null
          ? (r.details as Record<string, unknown>)
          : {},
    })),
  };

  const infrastructure: NonNullable<AdminDiagnosticsPayload["infrastructure"]> = {
    nodeVersion: process.version,
    platform: process.platform,
    vercelEnv: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "development",
    vercelRegion: process.env.VERCEL_REGION ?? "local",
    envPresence: [
      { key: "DATABASE_URL", present: Boolean(process.env.DATABASE_URL) },
      { key: "DATABASE_URL_UNPOOLED", present: Boolean(process.env.DATABASE_URL_UNPOOLED) },
      { key: "VERCEL", present: Boolean(process.env.VERCEL) },
      { key: "NEXT_PUBLIC_APP_URL", present: Boolean(process.env.NEXT_PUBLIC_APP_URL) },
    ],
    migrations: (migRows as Array<{ filename: string; applied_at: string }>).map(
      (m) => ({
        filename: m.filename,
        appliedAt: m.applied_at,
      })
    ),
  };

  const configuration: NonNullable<AdminDiagnosticsPayload["configuration"]> = (
    cfgRows as Array<Record<string, unknown>>
  ).map((c) => ({
    configKey: String(c.config_key),
    configValue: String(c.config_value),
    valueType: c.value_type as "string" | "number" | "boolean" | "enum",
    category: String(c.category),
    description: String(c.description),
    updatedByEmail: c.updated_by_email ? String(c.updated_by_email) : null,
    updatedAt: String(c.updated_at),
  }));

  return {
    accessLevel: "admin",
    generatedAt: new Date().toISOString(),
    systemOverview,
    dataIntegrity,
    databaseMonitoring,
    schemaExplorer,
    activityLog,
    infrastructure,
    configuration,
  };
}
