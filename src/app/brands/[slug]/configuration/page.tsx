import { getCurrentUser } from "@/lib/auth";
import { getBrandTheme } from "@/lib/brandThemes";
import { loadBrandBaseContext } from "@/lib/brandQueries";
import { getSql } from "@/lib/db";
import { loadPropertyConfigurationDiagnostics } from "@/lib/propertyDiagnostics";
import { AppShell } from "@/components/AppShell";
import { PropertiesConfigurationView } from "@/components/PropertiesConfigurationView";
import {
  SubsidiaryConfigurationView,
  type SubsidiaryDiagnosticsSummary,
} from "@/components/SubsidiaryConfigurationView";

export const dynamic = "force-dynamic";

export default async function BrandConfigurationPage(context: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await context.params;
  const [user, ctx] = await Promise.all([
    getCurrentUser(),
    loadBrandBaseContext(slug),
  ]);

  const theme = getBrandTheme(ctx.brand.slug);

  if (ctx.brand.slug === "hawthorne-properties") {
    const diagnostics = await loadPropertyConfigurationDiagnostics(ctx.brand.id);
    return (
      <AppShell
        user={user}
        clock={ctx.clock}
        consolidatedCash={ctx.consolidatedCash}
        activeBrandSlug={ctx.brand.slug}
      >
        <PropertiesConfigurationView
          user={user}
          brand={ctx.brand}
          theme={theme}
          diagnostics={diagnostics}
        />
      </AppShell>
    );
  }

  const sql = getSql();
  const t0 = Date.now();
  const bizId = ctx.brand.id;
  const [cntRows, acctRows] = await Promise.all([
    sql`
      SELECT
        (SELECT COUNT(*)::int FROM daily_business_pnl WHERE business_id = ${bizId}) AS c_pnl,
        (SELECT COUNT(*)::int FROM ledger_entries WHERE business_id = ${bizId}) AS c_ledger,
        (SELECT COUNT(*)::int FROM orders WHERE business_id = ${bizId}) AS c_orders,
        (SELECT COUNT(*)::int FROM products WHERE business_id = ${bizId}) AS c_products,
        (SELECT COUNT(*)::int FROM shipments WHERE courier_business_id = ${bizId}) AS c_shipments,
        (SELECT COUNT(*)::int FROM bank_loans WHERE bank_business_id = ${bizId}) AS c_bank_loans,
        (SELECT COUNT(*)::int FROM management_decisions WHERE business_id = ${bizId}) AS c_decisions
    `,
    sql`
      SELECT account_code, COALESCE(balance, 0)::float8 AS balance
      FROM bank_accounts
      WHERE owner_business_id = ${bizId} AND account_scope = 'internal_subsidiary'
      LIMIT 1
    `,
  ]);
  const dbLatencyMs = Date.now() - t0;
  const cnt = (cntRows[0] ?? {}) as Record<string, number>;
  const acct = acctRows[0] as { account_code?: string; balance?: number } | undefined;

  const subDiagnostics: SubsidiaryDiagnosticsSummary = {
    dbStatus: "connected",
    dbLatencyMs,
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "development",
    region: process.env.VERCEL_REGION ?? "local",
    nodeVersion: process.version,
    tableCounts: [
      { tableName: "daily_business_pnl", rowCount: cnt.c_pnl ?? 0 },
      { tableName: "ledger_entries", rowCount: cnt.c_ledger ?? 0 },
      { tableName: "orders", rowCount: cnt.c_orders ?? 0 },
      { tableName: "products", rowCount: cnt.c_products ?? 0 },
      ...(ctx.brand.sector === "logistics"
        ? [{ tableName: "shipments", rowCount: cnt.c_shipments ?? 0 }]
        : []),
      ...(ctx.brand.sector === "banking"
        ? [{ tableName: "bank_loans", rowCount: cnt.c_bank_loans ?? 0 }]
        : []),
      { tableName: "management_decisions", rowCount: cnt.c_decisions ?? 0 },
    ],
    bankAccountCode: acct?.account_code ?? null,
    bankAccountBalance: Number(acct?.balance ?? ctx.brand.cash_balance),
  };

  return (
    <AppShell
      user={user}
      clock={ctx.clock}
      consolidatedCash={ctx.consolidatedCash}
      activeBrandSlug={ctx.brand.slug}
    >
      <SubsidiaryConfigurationView
        user={user}
        brand={ctx.brand}
        clock={ctx.clock}
        theme={theme}
        params={ctx.params}
        maxAbsDrift={ctx.maxAbsDrift}
        maxLedgerImbalance={ctx.maxLedgerImbalance}
        isReconciled={ctx.isReconciled}
        diagnostics={subDiagnostics}
      />
    </AppShell>
  );
}
