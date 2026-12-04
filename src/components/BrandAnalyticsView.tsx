"use client";

import Link from "next/link";
import { useState } from "react";
import { Download, Database, Lightbulb } from "lucide-react";
import type { BrandTheme } from "@/lib/brandThemes";
import type { BusinessSummary, DailyPnlRow } from "@/lib/types";

interface BrandAnalyticsViewProps {
  brand: BusinessSummary;
  theme: BrandTheme;
  pnlHistory: DailyPnlRow[];
  latestSectorSharePct: number | null;
  productBreakdown: Array<{
    sku: string;
    name: string;
    category: string;
    units_sold: number;
    gross_sales: number;
    cogs: number;
  }>;
  channelBreakdown: Array<{
    channel: string;
    orders_count: number;
    revenue: number;
    avg_csat: number;
  }>;
  bankCohorts: Array<{
    risk_tier: string;
    loan_count: number;
    total_outstanding: number;
    avg_apy_pct: number;
    npl_count: number;
    npl_ratio_pct: number;
    written_off_count: number;
    total_recovered: number;
  }>;
  logisticsBreakdown: Array<{
    sender_slug: string;
    total_parcels: number;
    late_parcels: number;
    avg_on_time_pct: number;
    avg_csat: number | null;
  }>;
}

const BRAND_EXPORT_VIEWS = [
  { value: "fact_holding_daily_pnl", label: "fact_holding_daily_pnl (Brand P&L)" },
  { value: "fact_orders_header", label: "fact_orders_header (Orders Microdata)" },
  { value: "dim_product", label: "dim_product (Brand Catalog)" },
  { value: "v_market_share_daily", label: "v_market_share_daily (Share)" },
  { value: "v_clothing_size_performance", label: "v_clothing_size_performance" },
  { value: "v_fnb_inventory_waste", label: "v_fnb_inventory_waste (Spoilage)" },
  { value: "v_holding_accounting_reconciliation", label: "v_holding_accounting_reconciliation" },
  { value: "v_bank_credit_risk_cohorts", label: "v_bank_credit_risk_cohorts" },
  { value: "v_bank_credit_lifecycle", label: "v_bank_credit_lifecycle (Loan Book)" },
  { value: "fact_bank_underwriting", label: "fact_bank_underwriting (Apps Funnel)" },
  { value: "fact_bank_transactions", label: "fact_bank_transactions (Bank Ledger)" },
  { value: "v_courier_sla_customer_impact", label: "v_courier_sla_customer_impact" },
  { value: "fact_shipments_sla", label: "fact_shipments_sla (Parcels Microdata)" },
];

function fmtUsd(val: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

export function BrandAnalyticsView({
  brand,
  theme,
  pnlHistory,
  latestSectorSharePct,
  productBreakdown,
  channelBreakdown,
  bankCohorts,
  logisticsBreakdown,
}: BrandAnalyticsViewProps) {
  const [tab, setTab] = useState<
    "executive" | "sales" | "products" | "financial"
  >("executive");
  const [exportView, setExportView] = useState("fact_holding_daily_pnl");
  const [showBiGuide, setShowBiGuide] = useState(false);

  const netRev = pnlHistory.reduce((s, d) => s + d.net_revenue, 0);
  const cogs = pnlHistory.reduce((s, d) => s + d.cogs, 0);
  const grossProfit = netRev - cogs;
  const netProfit = pnlHistory.reduce((s, d) => s + d.net_profit, 0);
  const waste = pnlHistory.reduce((s, d) => s + d.waste_and_returns_cost, 0);
  const totalOrders = pnlHistory.reduce((s, d) => s + d.orders_count, 0);
  const aov = totalOrders > 0 ? netRev / totalOrders : 0;
  const grossMargin = netRev > 0 ? (grossProfit / netRev) * 100 : 0;
  const netMargin = netRev > 0 ? (netProfit / netRev) * 100 : 0;

  const chartDays = pnlHistory.slice(-30);
  const maxChartVal = Math.max(
    1,
    ...chartDays.map((d) => Math.max(d.net_revenue, Math.abs(d.net_profit)))
  );

  return (
    <div>
      {/* Header Band Matching Screenshot #4 */}
      <section
        className="border-b"
        style={{ backgroundColor: theme.headerBg, borderColor: theme.border }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div>
              <div
                className="text-xs font-mono uppercase tracking-[0.14em] mb-1.5"
                style={{ color: theme.muted }}
              >
                STAR SCHEMA WAREHOUSE · {brand.brand_name.toUpperCase()} · POWER BI READY
              </div>
              <h1 className="font-serif text-3xl sm:text-4xl tracking-tight">
                Business Analytics Workbench
              </h1>
              <p className="mt-2 text-sm" style={{ color: theme.muted }}>
                100% SQL-derived metrics across {pnlHistory.length} simulated days and{" "}
                {totalOrders.toLocaleString()} volume rows for {brand.brand_name}.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex border bg-white"
                style={{ borderColor: theme.border }}
              >
                <select
                  value={exportView}
                  onChange={(e) => setExportView(e.target.value)}
                  className="px-2.5 py-2 text-xs font-mono bg-white focus:outline-none max-w-[230px]"
                >
                  {BRAND_EXPORT_VIEWS.map((v) => (
                    <option key={v.value} value={v.value}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <a
                  href={`/api/analytics/export?table=${exportView}&slug=${brand.slug}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono uppercase text-white"
                  style={{ backgroundColor: theme.ink }}
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </a>
              </div>

              <button
                type="button"
                onClick={() => setShowBiGuide((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 border bg-white text-xs font-mono uppercase cursor-pointer"
                style={{ borderColor: theme.border, color: theme.muted }}
              >
                <Database className="w-3.5 h-3.5" />
                Power BI / SQL
              </button>
            </div>
          </div>

          {showBiGuide && (
            <div
              className="mt-4 p-4 bg-white border text-xs space-y-2"
              style={{ borderColor: theme.border }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold uppercase">
                  Direct Brand SQL Filtering
                </span>
                <Link
                  href={`/brands/${brand.slug}/sql-lab`}
                  className="px-2.5 py-1 text-white font-mono text-[11px] uppercase"
                  style={{ backgroundColor: theme.ink }}
                >
                  Open {brand.slug} SQL Lab →
                </Link>
              </div>
              <p style={{ color: theme.muted }}>
                Filter Star Schema views directly on{" "}
                <code>slug = &apos;{brand.slug}&apos;</code> in <code>fact_holding_daily_pnl</code>,{" "}
                <code>v_market_share_daily</code>, or download scoped CSV exports above for Power BI Desktop.
              </p>
            </div>
          )}

          {/* Underline Sub-Tabs */}
          <div
            className="flex items-center gap-1 mt-6 border-b -mb-7 overflow-x-auto whitespace-nowrap"
            style={{ borderColor: theme.border }}
          >
            {(
              [
                ["executive", "Executive Overview"],
                ["sales", "Sales & Channels"],
                ["products", brand.sector === "banking" ? "Credit Cohorts" : brand.sector === "logistics" ? "Sender SLA" : "Products"],
                ["financial", "Financials"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className="px-3.5 py-2.5 text-xs font-mono uppercase tracking-wider border-b-2 transition-colors cursor-pointer"
                style={{
                  borderColor: tab === key ? theme.accent : "transparent",
                  color: tab === key ? theme.ink : theme.muted,
                  backgroundColor: tab === key ? theme.bg : "transparent",
                  fontWeight: tab === key ? 600 : 400,
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {tab === "executive" && (
          <>
            {/* 5-Column Editorial KPI Row (Matches Screenshot #4) */}
            <section
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-6 py-4 border-y"
              style={{ borderColor: theme.border }}
            >
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  Net Revenue
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                  {fmtUsd(netRev)}
                </div>
                <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
                  {totalOrders.toLocaleString()} volume · AOV {fmtUsd(aov)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  Gross Profit
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                  {fmtUsd(grossProfit)}
                </div>
                <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
                  {grossMargin.toFixed(1)}% gross margin
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  Net Profit
                </div>
                <div
                  className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                    netProfit >= 0 ? "text-[#235E45]" : "text-[#B5382A]"
                  }`}
                >
                  {fmtUsd(netProfit)}
                </div>
                <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
                  {netMargin.toFixed(1)}% net margin
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  Sector Share
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                  {latestSectorSharePct !== null
                    ? `${latestSectorSharePct.toFixed(1)}%`
                    : "100%"}
                </div>
                <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
                  within {brand.sector} pool
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  Waste / Returns / Prov
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#B5382A]">
                  {fmtUsd(waste)}
                </div>
                <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
                  Cash {fmtUsd(brand.cash_balance)}
                </div>
              </div>
            </section>

            {/* Exact Alder-style SVG Vertical Bar Chart */}
            <section
              className="bg-white border p-6"
              style={{ borderColor: theme.border }}
            >
              <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                <div>
                  <h2 className="font-serif text-xl">
                    Daily Net Revenue vs. Net Profit (Last {chartDays.length} Days)
                  </h2>
                  <p className="text-xs" style={{ color: theme.muted }}>
                    Accrual Net Profit = Gross Profit − Waste / Returns / Provisions − Operating Expenses.
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-mono">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 bg-[#1C1714]" /> Revenue
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 bg-[#235E45]" /> Profit
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 bg-[#B5382A]" /> Loss
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <div className="min-w-[560px]">
                  <svg viewBox="0 0 800 220" className="w-full h-56">
                    {[0.25, 0.5, 0.75, 1].map((f) => {
                      const y = 175 - f * 150;
                      return (
                        <g key={f}>
                          <line
                            x1={48}
                            x2={785}
                            y1={y}
                            y2={y}
                            stroke={theme.border}
                            strokeDasharray="3 3"
                          />
                          <text
                            x={42}
                            y={y + 4}
                            textAnchor="end"
                            fontSize="10"
                            fill="#8C7A6B"
                            fontFamily="monospace"
                          >
                            ${Math.round(maxChartVal * f)}
                          </text>
                        </g>
                      );
                    })}
                    <line x1={48} x2={785} y1={175} y2={175} stroke={theme.muted} strokeWidth={1} />
                    {chartDays.map((d, i) => {
                      const slotW = (785 - 58) / Math.max(1, chartDays.length);
                      const barW = Math.max(4, Math.min(18, slotW * 0.36));
                      const x0 = 58 + i * slotW + (slotW - barW * 2 - 2) / 2;
                      const revH = (d.net_revenue / maxChartVal) * 150;
                      const np = d.net_profit;
                      const npH = (Math.abs(np) / maxChartVal) * 150;
                      return (
                        <g key={d.sim_day}>
                          <rect
                            x={x0}
                            y={175 - revH}
                            width={barW}
                            height={Math.max(1, revH)}
                            fill="#1C1714"
                          >
                            <title>{`Day ${d.sim_day}: Rev ${fmtUsd(d.net_revenue)}`}</title>
                          </rect>
                          <rect
                            x={x0 + barW + 2}
                            y={np >= 0 ? 175 - npH : 175}
                            width={barW}
                            height={Math.max(1, npH)}
                            fill={np >= 0 ? "#235E45" : "#B5382A"}
                          >
                            <title>{`Day ${d.sim_day}: Net Profit ${fmtUsd(np)}`}</title>
                          </rect>
                          {(chartDays.length <= 16 || i % 2 === 0) && (
                            <text
                              x={x0 + barW}
                              y={208}
                              textAnchor="middle"
                              fontSize="9"
                              fill="#5C4B3E"
                              fontFamily="monospace"
                            >
                              D{d.sim_day}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>
            </section>

            {/* Emergent Business Diagnostics Card */}
            <section className="bg-white border p-6 space-y-3" style={{ borderColor: theme.border }}>
              <div className="flex items-center gap-2 font-serif text-xl">
                <Lightbulb className="w-4 h-4" style={{ color: theme.accent }} />
                <span>Emergent Business Diagnostics (Live from SQL)</span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: theme.muted }}>
                Across {pnlHistory.length} days, <strong>{brand.brand_name}</strong> generated{" "}
                <strong>{fmtUsd(netRev)}</strong> net revenue with{" "}
                <strong>{grossMargin.toFixed(1)}%</strong> gross margin and{" "}
                <strong>{fmtUsd(waste)}</strong> in perishable spoilage / returns / credit provisions. Open{" "}
                <Link href={`/brands/${brand.slug}/decisions`} className="underline">
                  Decisions
                </Link>{" "}
                or{" "}
                <Link href={`/brands/${brand.slug}/sql-lab`} className="underline">
                  SQL Lab
                </Link>{" "}
                to test root causes directly.
              </p>
            </section>
          </>
        )}

        {tab === "sales" && (
          <section className="bg-white border p-6 space-y-3" style={{ borderColor: theme.border }}>
            <h2 className="font-serif text-xl">Sales &amp; Order Channels</h2>
            {channelBreakdown.length === 0 ? (
              <p className="text-xs font-mono" style={{ color: theme.muted }}>
                Use Dispatch / Banking tabs for non-retail channel activity.
              </p>
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2">Channel</th>
                    <th className="py-2 text-right">Orders</th>
                    <th className="py-2 text-right">Revenue</th>
                    <th className="py-2 text-right">Avg CSAT</th>
                  </tr>
                </thead>
                <tbody>
                  {channelBreakdown.map((c) => (
                    <tr key={c.channel} className="border-b" style={{ borderColor: theme.headerBg }}>
                      <td className="py-2 font-mono uppercase">{c.channel}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{c.orders_count}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{fmtUsd(c.revenue)}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{c.avg_csat.toFixed(2)}★</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}

        {tab === "products" && (
          <section className="bg-white border p-6 space-y-3" style={{ borderColor: theme.border }}>
            <h2 className="font-serif text-xl">
              {brand.sector === "banking"
                ? "Commercial & SME Credit Risk Cohorts"
                : brand.sector === "logistics"
                ? "Courier SLA Performance by Sender Subsidiary"
                : "Product Mix & Margin Breakdown"}
            </h2>

            {brand.sector === "banking" ? (
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2">Risk Tier</th>
                    <th className="py-2 text-right">Loans</th>
                    <th className="py-2 text-right">Outstanding</th>
                    <th className="py-2 text-right">Avg APY</th>
                    <th className="py-2 text-right">NPL Ratio</th>
                    <th className="py-2 text-right">Written-Off</th>
                    <th className="py-2 text-right">Recovered</th>
                  </tr>
                </thead>
                <tbody>
                  {bankCohorts.map((c) => (
                    <tr key={c.risk_tier} className="border-b" style={{ borderColor: theme.headerBg }}>
                      <td className="py-2 font-medium">{c.risk_tier}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{c.loan_count}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{fmtUsd(c.total_outstanding)}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{c.avg_apy_pct.toFixed(2)}%</td>
                      <td className="py-2 text-right font-mono tabular-nums text-[#B5382A]">
                        {c.npl_ratio_pct.toFixed(2)}%
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums">
                        {c.written_off_count}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-[#2B5B44]">
                        {fmtUsd(c.total_recovered)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : brand.sector === "logistics" ? (
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2">Sender</th>
                    <th className="py-2 text-right">Parcels</th>
                    <th className="py-2 text-right">Late</th>
                    <th className="py-2 text-right">Avg On-Time</th>
                    <th className="py-2 text-right">Sender CSAT</th>
                  </tr>
                </thead>
                <tbody>
                  {logisticsBreakdown.map((l) => (
                    <tr key={l.sender_slug} className="border-b" style={{ borderColor: theme.headerBg }}>
                      <td className="py-2 font-mono">{l.sender_slug}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{l.total_parcels}</td>
                      <td className="py-2 text-right font-mono tabular-nums text-[#B5382A]">{l.late_parcels}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{l.avg_on_time_pct.toFixed(1)}%</td>
                      <td className="py-2 text-right font-mono tabular-nums">
                        {l.avg_csat ? `${l.avg_csat.toFixed(2)}★` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2">SKU</th>
                    <th className="py-2">Product</th>
                    <th className="py-2 text-right">Units Sold</th>
                    <th className="py-2 text-right">Gross Sales</th>
                    <th className="py-2 text-right">COGS</th>
                  </tr>
                </thead>
                <tbody>
                  {productBreakdown.map((p) => (
                    <tr key={p.sku} className="border-b" style={{ borderColor: theme.headerBg }}>
                      <td className="py-2 font-mono">{p.sku}</td>
                      <td className="py-2 font-medium">{p.name}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{p.units_sold}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{fmtUsd(p.gross_sales)}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{fmtUsd(p.cogs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}

        {tab === "financial" && (
          <section className="bg-white border p-6 overflow-x-auto" style={{ borderColor: theme.border }}>
            <h2 className="font-serif text-xl mb-3">Full Daily Financial Ledger</h2>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                  <th className="py-2 pr-3">Day</th>
                  <th className="py-2 pr-3 text-right">Net Rev</th>
                  <th className="py-2 pr-3 text-right">COGS</th>
                  <th className="py-2 pr-3 text-right">Labor</th>
                  <th className="py-2 pr-3 text-right">Rent</th>
                  <th className="py-2 pr-3 text-right">IC Exp</th>
                  <th className="py-2 text-right">Net Profit</th>
                </tr>
              </thead>
              <tbody>
                {[...pnlHistory].reverse().map((p) => (
                  <tr key={p.sim_day} className="border-b" style={{ borderColor: theme.headerBg }}>
                    <td className="py-2 pr-3 font-mono">D{String(p.sim_day).padStart(3, "0")}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtUsd(p.net_revenue)}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtUsd(p.cogs)}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtUsd(p.labor_cost)}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtUsd(p.rent_and_overhead)}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">
                      {fmtUsd(p.shipping_expense + p.bank_fees_and_interest)}
                    </td>
                    <td
                      className={`py-2 text-right font-mono font-semibold tabular-nums ${
                        p.net_profit >= 0 ? "text-[#235E45]" : "text-[#B5382A]"
                      }`}
                    >
                      {fmtUsd(p.net_profit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </div>
    </div>
  );
}
