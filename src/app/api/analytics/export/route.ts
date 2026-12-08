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

const ALLOWED_EXPORT_QUERIES: Record<
  string,
  { base: string; filteredBySlug?: string }
> = {
  dim_business: {
    base: "SELECT * FROM dim_business ORDER BY id",
    filteredBySlug: "SELECT * FROM dim_business WHERE slug = $1 ORDER BY id",
  },
  dim_sector: {
    base: "SELECT * FROM dim_sector ORDER BY sector",
  },
  dim_date: {
    base: "SELECT * FROM dim_date ORDER BY sim_day",
  },
  dim_customer: {
    base: "SELECT * FROM dim_customer ORDER BY id",
  },
  dim_product: {
    base: "SELECT * FROM dim_product ORDER BY business_id, product_id",
    filteredBySlug:
      "SELECT * FROM dim_product WHERE business_slug = $1 ORDER BY product_id",
  },
  fact_holding_daily_pnl: {
    base: "SELECT * FROM fact_holding_daily_pnl ORDER BY sim_day, business_id",
    filteredBySlug:
      "SELECT * FROM fact_holding_daily_pnl WHERE slug = $1 ORDER BY sim_day",
  },
  fact_intercompany_eliminations: {
    base: "SELECT * FROM fact_intercompany_eliminations ORDER BY sim_day, business_id",
    filteredBySlug:
      "SELECT * FROM fact_intercompany_eliminations WHERE reporting_entity = $1 ORDER BY sim_day",
  },
  v_holding_consolidated_daily: {
    base: "SELECT * FROM v_holding_consolidated_daily ORDER BY sim_day",
  },
  v_market_share_daily: {
    base: "SELECT * FROM v_market_share_daily ORDER BY sim_day, sector, slug",
    filteredBySlug:
      "SELECT * FROM v_market_share_daily WHERE slug = $1 ORDER BY sim_day",
  },
  v_cannibalization_matrix: {
    base: "SELECT * FROM v_cannibalization_matrix ORDER BY sector, slug",
    filteredBySlug:
      "SELECT * FROM v_cannibalization_matrix WHERE slug = $1",
  },
  v_courier_sla_customer_impact: {
    base: "SELECT * FROM v_courier_sla_customer_impact ORDER BY sim_day, sender_slug",
    filteredBySlug:
      "SELECT * FROM v_courier_sla_customer_impact WHERE sender_slug = $1 ORDER BY sim_day",
  },
  v_bank_credit_risk_cohorts: {
    base: "SELECT * FROM v_bank_credit_risk_cohorts ORDER BY loan_scope, risk_tier",
  },
  v_clothing_size_performance: {
    base: "SELECT * FROM v_clothing_size_performance ORDER BY slug, product_sku, size_label",
    filteredBySlug:
      "SELECT * FROM v_clothing_size_performance WHERE slug = $1 ORDER BY product_sku, size_label",
  },
  v_holding_accounting_reconciliation: {
    base: "SELECT * FROM v_holding_accounting_reconciliation ORDER BY sim_day, slug",
    filteredBySlug:
      "SELECT * FROM v_holding_accounting_reconciliation WHERE slug = $1 ORDER BY sim_day",
  },
  v_bank_credit_lifecycle: {
    base: "SELECT * FROM v_bank_credit_lifecycle ORDER BY originated_day, loan_code",
  },
  fact_bank_underwriting: {
    base: "SELECT * FROM fact_bank_underwriting ORDER BY sim_day, id",
  },
  fact_bank_transactions: {
    base: "SELECT * FROM fact_bank_transactions ORDER BY sim_day, id",
  },
  fact_orders_header: {
    base: "SELECT * FROM fact_orders_header ORDER BY sim_day, order_id",
    filteredBySlug:
      "SELECT * FROM fact_orders_header WHERE slug = $1 ORDER BY sim_day, order_id",
  },
  fact_shipments_sla: {
    base: "SELECT * FROM fact_shipments_sla ORDER BY sim_day, shipment_id",
    filteredBySlug:
      "SELECT * FROM fact_shipments_sla WHERE sender_slug = $1 ORDER BY sim_day, shipment_id",
  },
  v_fnb_inventory_waste: {
    base: "SELECT * FROM v_fnb_inventory_waste ORDER BY slug, code",
    filteredBySlug:
      "SELECT * FROM v_fnb_inventory_waste WHERE slug = $1 ORDER BY code",
  },
  v_supplier_reliability_summary: {
    base: "SELECT * FROM v_supplier_reliability_summary ORDER BY slug, supplier_code",
    filteredBySlug:
      "SELECT * FROM v_supplier_reliability_summary WHERE slug = $1 ORDER BY supplier_code",
  },
  v_logistics_route_contract_perf: {
    base: "SELECT * FROM v_logistics_route_contract_perf ORDER BY route_code",
    filteredBySlug:
      "SELECT * FROM v_logistics_route_contract_perf WHERE slug = $1 ORDER BY route_code",
  },
  v_bank_branch_performance: {
    base: "SELECT * FROM v_bank_branch_performance ORDER BY branch_code",
  },
  v_bank_repayment_schedule_health: {
    base: "SELECT * FROM v_bank_repayment_schedule_health ORDER BY branch_code, risk_tier, schedule_status",
  },
  v_brand_cohort_retention: {
    base: "SELECT * FROM v_brand_cohort_retention ORDER BY slug, cohort_week, week_offset",
    filteredBySlug:
      "SELECT * FROM v_brand_cohort_retention WHERE slug = $1 ORDER BY cohort_week, week_offset",
  },
  v_brand_customer_rfm: {
    base: "SELECT * FROM v_brand_customer_rfm ORDER BY slug, total_revenue DESC",
    filteredBySlug:
      "SELECT * FROM v_brand_customer_rfm WHERE slug = $1 ORDER BY total_revenue DESC",
  },
  v_brand_purchase_frequency: {
    base: "SELECT * FROM v_brand_purchase_frequency ORDER BY slug, bucket_order",
    filteredBySlug:
      "SELECT * FROM v_brand_purchase_frequency WHERE slug = $1 ORDER BY bucket_order",
  },
  v_brand_product_profitability: {
    base: "SELECT * FROM v_brand_product_profitability ORDER BY slug, contribution_profit DESC",
    filteredBySlug:
      "SELECT * FROM v_brand_product_profitability WHERE slug = $1 ORDER BY contribution_profit DESC",
  },
  v_cairn_sender_scorecard: {
    base: "SELECT * FROM v_cairn_sender_scorecard ORDER BY total_shipments DESC",
  },
  v_cairn_shipper_cohort_retention: {
    base: "SELECT * FROM v_cairn_shipper_cohort_retention ORDER BY cohort_week, week_offset",
  },
  v_cairn_delivery_latency_stats: {
    base: "SELECT * FROM v_cairn_delivery_latency_stats ORDER BY dimension_type, shipment_count DESC",
  },
  v_cairn_sla_volume_correlation: {
    base: "SELECT * FROM v_cairn_sla_volume_correlation ORDER BY sim_day",
  },
  v_cairn_3pl_vs_internal_econ: {
    base: "SELECT * FROM v_cairn_3pl_vs_internal_econ ORDER BY shipment_count DESC",
  },
  v_cairn_fleet_unit_economics: {
    base: "SELECT * FROM v_cairn_fleet_unit_economics ORDER BY month_idx",
  },
  dim_property: {
    base: "SELECT * FROM dim_property ORDER BY property_id",
  },
  dim_property_tenant: {
    base: "SELECT * FROM dim_property_tenant ORDER BY tenant_id",
  },
  dim_development_project: {
    base: "SELECT * FROM dim_development_project ORDER BY project_id",
  },
  fact_property_daily_performance: {
    base: "SELECT * FROM fact_property_daily_performance ORDER BY sim_day, property_id",
  },
  fact_property_rental_ledger: {
    base: "SELECT * FROM fact_property_rental_ledger ORDER BY sim_day, rental_tx_id",
  },
  v_property_portfolio_summary: {
    base: "SELECT * FROM v_property_portfolio_summary ORDER BY property_id",
  },
  v_property_division_pnl: {
    base: "SELECT * FROM v_property_division_pnl ORDER BY total_division_revenue DESC",
  },
  v_property_investment_valuation: {
    base: "SELECT * FROM v_property_investment_valuation",
  },
  v_property_development_scorecard: {
    base: "SELECT * FROM v_property_development_scorecard ORDER BY project_id",
  },
  v_property_tenant_scorecard: {
    base: "SELECT * FROM v_property_tenant_scorecard ORDER BY total_collected DESC",
  },
  v_property_diagnostics: {
    base: "SELECT * FROM v_property_diagnostics ORDER BY diagnostic_code, entity_code",
  },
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
  const slug = req.nextUrl.searchParams.get("slug")?.trim() ?? "";
  const spec = ALLOWED_EXPORT_QUERIES[table];

  if (!spec) {
    return NextResponse.json(
      {
        error: `Unsupported or restricted export table "${table}".`,
      },
      { status: 400 }
    );
  }

  try {
    const pool = getExportPool();
    const res =
      slug && spec.filteredBySlug
        ? await pool.query(spec.filteredBySlug, [slug])
        : await pool.query(spec.base);

    const cols = res.fields.map((f) => f.name);
    const lines: string[] = [cols.map(escapeCsvCell).join(",")];

    for (const row of res.rows as Record<string, unknown>[]) {
      lines.push(cols.map((c) => escapeCsvCell(row[c])).join(","));
    }

    const fileName = slug ? `${slug}_${table}.csv` : `${table}.csv`;
    const csv = lines.join("\r\n");
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "CSV export failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
