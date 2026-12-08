"use client";

import { useMemo, useState } from "react";
import { Download, BarChart3, Layers } from "lucide-react";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type { BusinessSummary, DailyPnlRow } from "@/lib/types";

interface ConsolidatedDayRow {
  sim_day: number;
  sim_date: string;
  standalone_net_revenue: number;
  intercompany_eliminated_revenue: number;
  consolidated_net_revenue: number;
  consolidated_net_profit: number;
  elimination_variance: number;
}

interface CannibalizationRow {
  sector: string;
  slug: string;
  active_customers: number;
  brand_orders: number;
  multi_brand_switchers: number;
  cross_shop_rate_pct: number;
}

interface AnalyticsClientProps {
  businesses: BusinessSummary[];
  allPnl: DailyPnlRow[];
  consolidatedDaily: ConsolidatedDayRow[];
  cannibalization: CannibalizationRow[];
}

const STAR_SCHEMA_EXPORTS = [
  { name: "dim_business", label: "dim_business (10 Entities)" },
  { name: "dim_sector", label: "dim_sector (6 Sectors)" },
  { name: "dim_date", label: "dim_date (Calendar)" },
  { name: "dim_customer", label: "dim_customer (300 Pool)" },
  { name: "dim_product", label: "dim_product (SKU Catalog)" },
  { name: "fact_holding_daily_pnl", label: "fact_holding_daily_pnl" },
  {
    name: "fact_intercompany_eliminations",
    label: "fact_intercompany_eliminations",
  },
  { name: "v_holding_consolidated_daily", label: "v_holding_consolidated_daily" },
  { name: "v_market_share_daily", label: "v_market_share_daily" },
  { name: "v_cannibalization_matrix", label: "v_cannibalization_matrix" },
  { name: "v_courier_sla_customer_impact", label: "v_courier_sla_customer_impact" },
  { name: "v_bank_credit_risk_cohorts", label: "v_bank_credit_risk_cohorts" },
  { name: "v_clothing_size_performance", label: "v_clothing_size_performance" },
  {
    name: "v_holding_accounting_reconciliation",
    label: "v_holding_accounting_reconciliation",
  },
  { name: "v_bank_credit_lifecycle", label: "v_bank_credit_lifecycle (Loan Book)" },
  { name: "fact_bank_underwriting", label: "fact_bank_underwriting (Apps Funnel)" },
  { name: "fact_bank_transactions", label: "fact_bank_transactions (Bank Ledger)" },
  { name: "fact_orders_header", label: "fact_orders_header (Orders Microdata)" },
  { name: "fact_shipments_sla", label: "fact_shipments_sla (Parcels Microdata)" },
  { name: "v_fnb_inventory_waste", label: "v_fnb_inventory_waste (Spoilage)" },
  {
    name: "v_supplier_reliability_summary",
    label: "v_supplier_reliability_summary (Procurement & SLA)",
  },
  {
    name: "v_logistics_route_contract_perf",
    label: "v_logistics_route_contract_perf (Zone SLA & Margin)",
  },
  {
    name: "v_bank_branch_performance",
    label: "v_bank_branch_performance (Branch LDR & NPL)",
  },
  {
    name: "v_bank_repayment_schedule_health",
    label: "v_bank_repayment_schedule_health (Loan Installments)",
  },
  {
    name: "v_brand_cohort_retention",
    label: "v_brand_cohort_retention (Weekly Cohort Retention)",
  },
  {
    name: "v_brand_customer_rfm",
    label: "v_brand_customer_rfm (RFM Segmentation)",
  },
  {
    name: "v_brand_purchase_frequency",
    label: "v_brand_purchase_frequency (Order Buckets)",
  },
  {
    name: "v_brand_product_profitability",
    label: "v_brand_product_profitability (SKU Profit & Margin)",
  },
  {
    name: "v_cairn_sender_scorecard",
    label: "v_cairn_sender_scorecard (All 25 Senders & SLA)",
  },
  {
    name: "v_cairn_shipper_cohort_retention",
    label: "v_cairn_shipper_cohort_retention (Shipper Cohorts)",
  },
  {
    name: "v_cairn_delivery_latency_stats",
    label: "v_cairn_delivery_latency_stats (P50/P90/P95 Latency)",
  },
  {
    name: "v_cairn_sla_volume_correlation",
    label: "v_cairn_sla_volume_correlation (Daily Vol vs SLA)",
  },
  {
    name: "v_cairn_3pl_vs_internal_econ",
    label: "v_cairn_3pl_vs_internal_econ (IC vs 3PL Margin)",
  },
  {
    name: "v_cairn_fleet_unit_economics",
    label: "v_cairn_fleet_unit_economics (Monthly Fleet KPIs)",
  },
  { name: "dim_property", label: "dim_property (Property Assets)" },
  { name: "dim_property_tenant", label: "dim_property_tenant (Tenant Directory)" },
  { name: "dim_development_project", label: "dim_development_project (Dev Pipeline)" },
  { name: "fact_property_daily_performance", label: "fact_property_daily_performance (Daily Property KPIs)" },
  { name: "fact_property_rental_ledger", label: "fact_property_rental_ledger (Rental Ledger)" },
  { name: "v_property_portfolio_summary", label: "v_property_portfolio_summary (Portfolio & NOI)" },
  { name: "v_property_division_pnl", label: "v_property_division_pnl (Commercial vs Dev vs Res)" },
  { name: "v_property_investment_valuation", label: "v_property_investment_valuation (NAV, Cap Rate, DSCR)" },
  { name: "v_property_development_scorecard", label: "v_property_development_scorecard (Project ROI)" },
  { name: "v_property_tenant_scorecard", label: "v_property_tenant_scorecard (Leases & Arrears)" },
  { name: "v_property_diagnostics", label: "v_property_diagnostics (Real Estate Signals)" },
];

function fmtUsd(val: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(val);
}

export function AnalyticsClient({
  businesses,
  allPnl,
  consolidatedDaily,
  cannibalization,
}: AnalyticsClientProps) {
  const { t, locale, fmtUsd: formatUsd, fmtPct } = useI18n();
  const [scope, setScope] = useState<string>("all");

  const filteredPnl = useMemo(() => {
    if (scope === "all") return allPnl;
    if (scope.startsWith("sector:")) {
      const sec = scope.replace("sector:", "");
      return allPnl.filter((p) => p.sector === sec);
    }
    return allPnl.filter((p) => p.slug === scope);
  }, [allPnl, scope]);

  const dailyTrend = useMemo(() => {
    if (scope === "all") {
      return consolidatedDaily.map((d) => ({
        sim_day: d.sim_day,
        revenue: d.consolidated_net_revenue,
        profit: d.consolidated_net_profit,
      }));
    }
    const byDay = new Map<
      number,
      { sim_day: number; revenue: number; profit: number }
    >();
    for (const row of filteredPnl) {
      const cur = byDay.get(row.sim_day) ?? {
        sim_day: row.sim_day,
        revenue: 0,
        profit: 0,
      };
      cur.revenue += row.net_revenue;
      cur.profit += row.net_profit;
      byDay.set(row.sim_day, cur);
    }
    return Array.from(byDay.values()).sort((a, b) => a.sim_day - b.sim_day);
  }, [consolidatedDaily, filteredPnl, scope]);

  const leaderboard = useMemo(() => {
    const map = new Map<
      string,
      {
        slug: string;
        brand_name: string;
        sector: string;
        orders: number;
        net_revenue: number;
        net_profit: number;
      }
    >();
    for (const row of allPnl) {
      const cur = map.get(row.slug) ?? {
        slug: row.slug,
        brand_name: row.brand_name,
        sector: row.sector,
        orders: 0,
        net_revenue: 0,
        net_profit: 0,
      };
      cur.orders += row.orders_count;
      cur.net_revenue += row.net_revenue;
      cur.net_profit += row.net_profit;
      map.set(row.slug, cur);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.net_revenue - a.net_revenue
    );
  }, [allPnl]);

  const maxRev = Math.max(1, ...dailyTrend.map((d) => d.revenue));
  const totals = useMemo(() => {
    const rev = dailyTrend.reduce((a, b) => a + b.revenue, 0);
    const prof = dailyTrend.reduce((a, b) => a + b.profit, 0);
    const ic =
      scope === "all"
        ? consolidatedDaily.reduce(
            (a, b) => a + b.intercompany_eliminated_revenue,
            0
          )
        : 0;
    return {
      rev,
      prof,
      margin: rev > 0 ? (prof / rev) * 100 : 0,
      ic,
    };
  }, [consolidatedDaily, dailyTrend, scope]);

  return (
    <div className="space-y-8">
      {/* Header + Filter */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#262D3B] pb-5">
        <div className="space-y-1">
          <div className="text-xs font-mono uppercase tracking-[0.14em] text-[#C8A252]">
            {t.analytics.eyebrowHolding}
          </div>
          <h1 className="font-serif text-3xl tracking-tight text-[#F2ECE1]">
            {t.analytics.titleHolding}
          </h1>
          <p className="text-sm text-[#9AA4B2]">
            {t.analytics.subtitleHolding}
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="font-mono uppercase text-[#9AA4B2]">{locale === "id" ? "Cakupan:" : "Scope:"}</span>
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            className="px-3 py-2 border border-[#262D3B] bg-[#141820] text-[#F2ECE1] font-mono focus:outline-none focus:border-[#C8A252]"
          >
            <option value="all">{locale === "id" ? "Semua Holding (Konsolidasi)" : "All Holding (Consolidated)"}</option>
            <option value="sector:coffee">{t.sectors.short.coffee} (3)</option>
            <option value="sector:restaurant">{t.sectors.short.restaurant} (2)</option>
            <option value="sector:clothing">{t.sectors.short.clothing} (2)</option>
            <option value="sector:logistics">{t.sectors.short.logistics} (1)</option>
            <option value="sector:banking">{t.sectors.short.banking} (1)</option>
            <option value="sector:real_estate">{t.sectors.short.real_estate} (1)</option>
            {businesses.map((b) => (
              <option key={b.slug} value={b.slug}>
                {b.brand_name}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Summary KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="border border-[#262D3B] bg-[#141820] p-4">
          <div className="text-[11px] font-mono uppercase text-[#9AA4B2]">
            {scope === "all" ? t.home.consolidatedRev : t.common.netRevenue}
          </div>
          <div className="mt-1 font-serif text-2xl tabular-nums text-[#F2ECE1]">
            {formatUsd(totals.rev, 0)}
          </div>
        </div>
        <div className="border border-[#262D3B] bg-[#141820] p-4">
          <div className="text-[11px] font-mono uppercase text-[#9AA4B2]">
            {t.common.netProfit}
          </div>
          <div
            className={`mt-1 font-serif text-2xl tabular-nums ${
              totals.prof >= 0 ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {formatUsd(totals.prof, 0)}
          </div>
        </div>
        <div className="border border-[#262D3B] bg-[#141820] p-4">
          <div className="text-[11px] font-mono uppercase text-[#9AA4B2]">
            {t.common.netMargin}
          </div>
          <div className="mt-1 font-serif text-2xl tabular-nums text-[#F2ECE1]">
            {fmtPct(totals.margin, 1)}
          </div>
        </div>
        <div className="border border-[#262D3B] bg-[#141820] p-4">
          <div className="text-[11px] font-mono uppercase text-[#9AA4B2]">
            {t.home.intercompanyElim}
          </div>
          <div className="mt-1 font-serif text-2xl tabular-nums text-[#E5C57B]">
            {formatUsd(totals.ic, 0)}
          </div>
        </div>
      </section>

      {/* Revenue vs Profit Trend */}
      <section className="border border-[#262D3B] bg-[#141820] p-5 space-y-4">
        <div className="flex items-center gap-2 font-serif text-xl text-[#F2ECE1]">
          <BarChart3 className="w-5 h-5 text-[#C8A252]" />
          <span>{t.analytics.dailyRevVsProfit} ({dailyTrend.length} {t.common.day})</span>
        </div>

        <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
          {dailyTrend.map((d) => {
            const widthPct = Math.max(2, Math.round((d.revenue / maxRev) * 100));
            return (
              <div
                key={d.sim_day}
                className="grid grid-cols-[52px_1fr_92px_92px] items-center gap-3 text-xs font-mono"
              >
                <span className="text-[#9AA4B2]">
                  D{String(d.sim_day).padStart(3, "0")}
                </span>
                <div className="h-4 bg-[#191F29] border border-[#262D3B] overflow-hidden">
                  <div
                    className="h-full bg-[#C8A252]"
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
                <span className="text-right tabular-nums text-[#F2ECE1]">
                  {fmtUsd(d.revenue)}
                </span>
                <span
                  className={`text-right tabular-nums font-semibold ${
                    d.profit >= 0 ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  {fmtUsd(d.profit)}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Leaderboard + Cannibalization */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="border border-[#262D3B] bg-[#141820] p-5 space-y-3">
          <h2 className="font-serif text-xl text-[#F2ECE1]">
            {locale === "id" ? "Peringkat Anak Perusahaan (Kumulatif)" : "Subsidiary Leaderboard (Cumulative)"}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#262D3B] font-mono uppercase text-[#9AA4B2]">
                  <th className="py-2 pr-3">{locale === "id" ? "Entitas" : "Entity"}</th>
                  <th className="py-2 pr-3">{locale === "id" ? "Sektor" : "Sector"}</th>
                  <th className="py-2 pr-3 text-right">{t.common.netRevenue}</th>
                  <th className="py-2 pr-3 text-right">{t.common.netProfit}</th>
                  <th className="py-2 text-right">{t.common.margin}</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.map((row) => {
                  const m =
                    row.net_revenue > 0
                      ? (row.net_profit / row.net_revenue) * 100
                      : 0;
                  return (
                    <tr key={row.slug} className="border-b border-[#1E2430] text-[#F2ECE1]">
                      <td className="py-2 pr-3 font-medium">{row.brand_name}</td>
                      <td className="py-2 pr-3 font-mono uppercase text-[#C8A252]">
                        {row.sector}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">
                        {fmtUsd(row.net_revenue)}
                      </td>
                      <td
                        className={`py-2 pr-3 text-right font-mono font-semibold tabular-nums ${
                          row.net_profit >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {fmtUsd(row.net_profit)}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-[#9AA4B2]">
                        {m.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="border border-[#262D3B] bg-[#141820] p-5 space-y-3">
          <h2 className="font-serif text-xl text-[#F2ECE1]">
            Shared Customer Pool &amp; Cross-Shopping Matrix
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#262D3B] font-mono uppercase text-[#9AA4B2]">
                  <th className="py-2 pr-3">Sector</th>
                  <th className="py-2 pr-3">Brand</th>
                  <th className="py-2 pr-3 text-right">Active Cust</th>
                  <th className="py-2 pr-3 text-right">Switchers</th>
                  <th className="py-2 text-right">Cross-Shop %</th>
                </tr>
              </thead>
              <tbody>
                {cannibalization.map((c) => (
                  <tr
                    key={`${c.sector}-${c.slug}`}
                    className="border-b border-[#1E2430] text-[#F2ECE1]"
                  >
                    <td className="py-2 pr-3 font-mono uppercase text-[#C8A252]">
                      {c.sector}
                    </td>
                    <td className="py-2 pr-3 font-mono">{c.slug}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">
                      {c.active_customers}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">
                      {c.multi_brand_switchers}
                    </td>
                    <td className="py-2 text-right font-mono font-semibold tabular-nums text-[#E5C57B]">
                      {c.cross_shop_rate_pct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Star Schema CSV Export Deck */}
      <section className="border border-[#262D3B] bg-[#141820] p-6 space-y-4">
        <div className="flex items-center gap-2 font-serif text-xl text-[#F2ECE1]">
          <Layers className="w-5 h-5 text-[#C8A252]" />
          <span>
            {locale === "id"
              ? `Ekspor CSV Power BI & Google Sheets (${STAR_SCHEMA_EXPORTS.length} Tabel & View)`
              : `Power BI & Google Sheets CSV Export Deck (${STAR_SCHEMA_EXPORTS.length} Tables & Views)`}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {STAR_SCHEMA_EXPORTS.map((exp) => (
            <a
              key={exp.name}
              href={`/api/analytics/export?table=${exp.name}`}
              className="flex items-center justify-between gap-2 px-3 py-2 border border-[#262D3B] bg-[#191F29] hover:border-[#C8A252] text-xs font-mono text-[#F2ECE1] transition-colors"
            >
              <span className="truncate">{exp.label}</span>
              <Download className="w-3.5 h-3.5 text-[#C8A252] shrink-0" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
