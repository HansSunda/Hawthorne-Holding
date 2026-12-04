import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";

export const dynamic = "force-dynamic";

let exportPool: Pool | null = null;
function getExportPool(): Pool {
  if (!exportPool) {
    const conn = process.env.DATABASE_URL ?? process.env.DATABASE_URL_UNPOOLED;
    if (!conn) throw new Error("Missing DATABASE_URL.");
    exportPool = new Pool({ connectionString: conn, max: 2 });
  }
  return exportPool;
}

const ALLOWED_EXPORT_QUERIES: Record<string, string> = {
  dim_business: "SELECT * FROM dim_business ORDER BY id",
  dim_sector: "SELECT * FROM dim_sector ORDER BY sector",
  dim_date: "SELECT * FROM dim_date ORDER BY sim_day",
  dim_customer: "SELECT * FROM dim_customer ORDER BY id",
  dim_product: "SELECT * FROM dim_product ORDER BY business_id, product_id",
  fact_holding_daily_pnl:
    "SELECT * FROM fact_holding_daily_pnl ORDER BY sim_day, business_id",
  fact_intercompany_eliminations:
    "SELECT * FROM fact_intercompany_eliminations ORDER BY sim_day, business_id",
  v_holding_consolidated_daily:
    "SELECT * FROM v_holding_consolidated_daily ORDER BY sim_day",
  v_market_share_daily:
    "SELECT * FROM v_market_share_daily ORDER BY sim_day, sector, slug",
  v_cannibalization_matrix:
    "SELECT * FROM v_cannibalization_matrix ORDER BY sector, slug",
  v_courier_sla_customer_impact:
    "SELECT * FROM v_courier_sla_customer_impact ORDER BY sim_day, sender_slug",
  v_bank_credit_risk_cohorts:
    "SELECT * FROM v_bank_credit_risk_cohorts ORDER BY loan_scope, risk_tier",
  v_clothing_size_performance:
    "SELECT * FROM v_clothing_size_performance ORDER BY slug, product_sku, size_label",
  v_holding_accounting_reconciliation:
    "SELECT * FROM v_holding_accounting_reconciliation ORDER BY sim_day, slug",
};

function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return "";
  const str =
    val instanceof Date
      ? val.toISOString().slice(0, 10)
      : typeof val === "object"
      ? JSON.stringify(val)
      : String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(req: NextRequest) {
  const table = req.nextUrl.searchParams.get("table") ?? "";
  const query = ALLOWED_EXPORT_QUERIES[table];

  if (!query) {
    return NextResponse.json(
      {
        error: `Unsupported or restricted export table "${table}". Allowed: ${Object.keys(
          ALLOWED_EXPORT_QUERIES
        ).join(", ")}`,
      },
      { status: 400 }
    );
  }

  try {
    const pool = getExportPool();
    const res = await pool.query(query);
    const cols = res.fields.map((f) => f.name);
    const lines: string[] = [cols.map(escapeCsvCell).join(",")];

    for (const row of res.rows as Record<string, unknown>[]) {
      lines.push(cols.map((c) => escapeCsvCell(row[c])).join(","));
    }

    const csv = lines.join("\r\n");
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${table}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "CSV export failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
