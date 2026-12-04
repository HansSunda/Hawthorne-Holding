import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { Client } from "pg";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

const EXPORT_VIEWS: Record<string, string> = {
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
  v_bank_credit_lifecycle:
    "SELECT * FROM v_bank_credit_lifecycle ORDER BY originated_day, loan_code",
  fact_bank_underwriting:
    "SELECT * FROM fact_bank_underwriting ORDER BY sim_day, id",
  fact_bank_transactions:
    "SELECT * FROM fact_bank_transactions ORDER BY sim_day, id",
  fact_orders_header:
    "SELECT * FROM fact_orders_header ORDER BY sim_day, order_id",
  fact_shipments_sla:
    "SELECT * FROM fact_shipments_sla ORDER BY sim_day, shipment_id",
  v_fnb_inventory_waste:
    "SELECT * FROM v_fnb_inventory_waste ORDER BY slug, code",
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

async function main() {
  const connectionString =
    process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Missing DATABASE_URL_UNPOOLED / DATABASE_URL.");
  }

  const outDir = path.join(process.cwd(), "analytics", "exports");
  fs.mkdirSync(outDir, { recursive: true });

  const client = new Client({ connectionString });
  await client.connect();

  try {
    const summary: Array<{ file: string; rows: number }> = [];
    for (const [name, query] of Object.entries(EXPORT_VIEWS)) {
      const res = await client.query(query);
      const cols = res.fields.map((f) => f.name);
      const lines = [cols.map(escapeCsvCell).join(",")];
      for (const row of res.rows as Record<string, unknown>[]) {
        lines.push(cols.map((c) => escapeCsvCell(row[c])).join(","));
      }
      const filePath = path.join(outDir, `${name}.csv`);
      fs.writeFileSync(filePath, lines.join("\r\n"), "utf8");
      summary.push({ file: `${name}.csv`, rows: res.rows.length });
    }
    console.log("Exported 20 Star Schema CSVs to analytics/exports/:");
    console.table(summary);
  } finally {
    await client.end();
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Export failed:", err);
    process.exit(1);
  });
