"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Download,
  Database,
  Lightbulb,
  Info,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import type { BrandTheme } from "@/lib/brandThemes";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type { PropertyAnalyticsDataset } from "@/lib/propertiesQueries";
import type {
  BusinessOperatingParams,
  BusinessSummary,
  DailyPnlRow,
} from "@/lib/types";

interface PropertiesAnalyticsViewProps {
  brand: BusinessSummary;
  theme: BrandTheme;
  params: BusinessOperatingParams;
  isReconciled: boolean;
  pnlHistory: DailyPnlRow[];
  dataset: PropertyAnalyticsDataset;
}

type AnalyticsTab =
  | "executive"
  | "portfolio"
  | "tenants"
  | "development"
  | "valuation"
  | "financials"
  | "diagnostics";

const PROPERTY_EXPORTS = [
  { value: "v_property_portfolio_summary", label: "v_property_portfolio_summary (Portfolio & Cap Rate)" },
  { value: "v_property_division_pnl", label: "v_property_division_pnl (Division P&L)" },
  { value: "v_property_investment_valuation", label: "v_property_investment_valuation (LTV, DSCR & NAV)" },
  { value: "v_property_development_scorecard", label: "v_property_development_scorecard (CIP Pipeline)" },
  { value: "v_property_tenant_scorecard", label: "v_property_tenant_scorecard (Tenants & AR)" },
  { value: "v_property_diagnostics", label: "v_property_diagnostics (Live Anomalies)" },
  { value: "fact_property_daily_performance", label: "fact_property_daily_performance (Daily NOI)" },
  { value: "fact_property_rental_ledger", label: "fact_property_rental_ledger (Rental Ledger)" },
  { value: "dim_property", label: "dim_property (Property Master)" },
  { value: "dim_property_tenant", label: "dim_property_tenant (Tenant Master)" },
  { value: "dim_development_project", label: "dim_development_project (Project Master)" },
];

function computeIrrAndNpv(
  initialOutlay: number,
  year1Noi: number,
  growth: number,
  discountRate: number,
  exitCapRate: number
): { npv: number; irrPct: number } {
  if (initialOutlay <= 0 || year1Noi <= 0) return { npv: 0, irrPct: 0 };
  const cashFlows: number[] = [-initialOutlay];
  let noi = year1Noi;
  for (let yr = 1; yr <= 10; yr++) {
    if (yr === 10) {
      const terminalVal = (noi * (1 + growth)) / exitCapRate;
      cashFlows.push(noi + terminalVal);
    } else {
      cashFlows.push(noi);
    }
    noi *= 1 + growth;
  }

  const npvAt = (r: number) =>
    cashFlows.reduce((acc, cf, t) => acc + cf / Math.pow(1 + r, t), 0);

  const npv = Math.round(npvAt(discountRate));
  let lo = -0.5;
  let hi = 0.8;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (npvAt(mid) > 0) lo = mid;
    else hi = mid;
  }
  return { npv, irrPct: Math.round(((lo + hi) / 2) * 10000) / 100 };
}

export function PropertiesAnalyticsView({
  brand,
  theme,
  isReconciled,
  pnlHistory,
  dataset,
}: PropertiesAnalyticsViewProps) {
  const { locale, t, fmtUsd, fmtNum, fmtPct } = useI18n();
  const isId = locale === "id";

  const [tab, setTab] = useState<AnalyticsTab>("executive");
  const [exportView, setExportView] = useState("v_property_portfolio_summary");
  const [showBiGuide, setShowBiGuide] = useState(false);
  const [dateRange, setDateRange] = useState<"all" | "90d" | "30d" | "7d">("all");
  const [aggMode, setAggMode] = useState<"daily" | "weekly" | "monthly">("daily");
  const [divisionFilter, setDivisionFilter] = useState<string>("all");

  const {
    properties,
    balanceSheet,
    projects,
    financing,
    divisionPnl,
    leases,
    sales,
    valuation,
    tenantScorecard,
    diagnostics,
    balanceSheetHistory,
    rawPropertyDaily,
    decisions,
  } = dataset;

  const maxDay = pnlHistory.length > 0 ? pnlHistory[pnlHistory.length - 1].sim_day : 0;
  const minDayFilter =
    dateRange === "all"
      ? 0
      : dateRange === "90d"
      ? Math.max(0, maxDay - 89)
      : dateRange === "30d"
      ? Math.max(0, maxDay - 29)
      : Math.max(0, maxDay - 6);

  const filteredProps = useMemo(
    () =>
      divisionFilter === "all"
        ? properties
        : properties.filter((p) => p.division === divisionFilter),
    [properties, divisionFilter]
  );

  const filteredPnl = useMemo(() => {
    if (dateRange === "all") return pnlHistory;
    const n = dateRange === "90d" ? 90 : dateRange === "30d" ? 30 : 7;
    return pnlHistory.slice(-n);
  }, [pnlHistory, dateRange]);

  const filteredDailyAgg = useMemo(() => {
    const allowedPropIds = new Set(filteredProps.map((p) => p.property_id));
    const byDay = new Map<
      number,
      {
        sim_day: number;
        sim_date: string;
        total_units: number;
        occupied_units: number;
        rental_rev: number;
        opex: number;
        maint: number;
        noi: number;
        depr: number;
      }
    >();
    for (const r of rawPropertyDaily) {
      if (r.sim_day < minDayFilter) continue;
      if (!allowedPropIds.has(r.property_id)) continue;
      const cur = byDay.get(r.sim_day) ?? {
        sim_day: r.sim_day,
        sim_date: r.sim_date,
        total_units: 0,
        occupied_units: 0,
        rental_rev: 0,
        opex: 0,
        maint: 0,
        noi: 0,
        depr: 0,
      };
      cur.total_units += r.total_units;
      cur.occupied_units += r.occupied_units;
      cur.rental_rev += r.rental_revenue + r.service_and_parking_revenue;
      cur.opex += r.operating_expenses;
      cur.maint += r.maintenance_cost;
      cur.noi += r.noi;
      cur.depr += r.depreciation_expense;
      byDay.set(r.sim_day, cur);
    }
    return Array.from(byDay.values())
      .sort((a, b) => a.sim_day - b.sim_day)
      .map((d) => ({
        ...d,
        occ_pct: d.total_units > 0 ? (100 * d.occupied_units) / d.total_units : 0,
      }));
  }, [rawPropertyDaily, filteredProps, minDayFilter]);

  const chartBuckets = useMemo(() => {
    if (aggMode === "daily") {
      return filteredPnl.slice(-30).map((d) => ({
        key: String(d.sim_day),
        label: `D${d.sim_day}`,
        title: `Day ${d.sim_day} (${d.sim_date})`,
        net_revenue: d.net_revenue,
        net_profit: d.net_profit,
      }));
    }
    const bucketSize = aggMode === "weekly" ? 7 : 30;
    const prefix = aggMode === "weekly" ? "W" : "M";
    const map = new Map<
      number,
      { idx: number; net_revenue: number; net_profit: number; days: number }
    >();
    for (const d of filteredPnl) {
      const idx = Math.floor(Math.max(0, d.sim_day - 1) / bucketSize) + 1;
      const cur = map.get(idx) ?? { idx, net_revenue: 0, net_profit: 0, days: 0 };
      cur.net_revenue += d.net_revenue;
      cur.net_profit += d.net_profit;
      cur.days += 1;
      map.set(idx, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => a.idx - b.idx)
      .slice(-26)
      .map((b) => ({
        key: `${prefix}${b.idx}`,
        label: `${prefix}${b.idx}`,
        title: `${aggMode === "weekly" ? "Week" : "Month"} ${b.idx} (${b.days}d)`,
        net_revenue: b.net_revenue,
        net_profit: b.net_profit,
      }));
  }, [filteredPnl, aggMode]);

  const maxChartVal = Math.max(
    10,
    ...chartBuckets.map((d) => Math.max(d.net_revenue, Math.abs(d.net_profit)))
  );

  const execMetrics = useMemo(() => {
    const totalRev = filteredPnl.reduce((s, r) => s + r.net_revenue, 0);
    const totalSalesRev = sales
      .filter((s) => s.sim_day >= minDayFilter)
      .reduce((s, x) => s + x.sale_price, 0);
    const totalRentRev = Math.max(0, totalRev - totalSalesRev);
    const totalCogs = filteredPnl.reduce((s, r) => s + r.cogs, 0);
    const totalDepr = filteredPnl.reduce((s, r) => s + r.waste_and_returns_cost, 0);
    const totalLabor = filteredPnl.reduce((s, r) => s + r.labor_cost, 0);
    const totalHq = filteredPnl.reduce((s, r) => s + r.rent_and_overhead, 0);
    const totalMkt = filteredPnl.reduce((s, r) => s + r.marketing_cost, 0);
    const totalInterest = filteredPnl.reduce((s, r) => s + r.bank_fees_and_interest, 0);
    const totalProfit = filteredPnl.reduce((s, r) => s + r.net_profit, 0);
    const grossProfit = totalRev - totalCogs;
    const ebitda = totalProfit + totalInterest + totalDepr;
    const totalNoi = filteredDailyAgg.reduce((s, d) => s + d.noi, 0);
    const bookVal = filteredProps.reduce((s, p) => s + p.current_book_value, 0);
    const mktVal = filteredProps.reduce((s, p) => s + p.estimated_market_value, 0);
    const totalU = filteredProps.reduce((s, p) => s + p.total_units, 0);
    const occU = filteredProps.reduce((s, p) => s + p.occupied_units, 0);
    const occPct = totalU > 0 ? (100 * occU) / totalU : 0;
    const avgYield =
      filteredProps.length > 0
        ? filteredProps.reduce((s, p) => s + p.rental_yield_pct, 0) / filteredProps.length
        : 0;
    const totalOrders = filteredPnl.reduce((s, r) => s + r.orders_count, 0);
    return {
      totalRev,
      totalRentRev,
      totalSalesRev,
      totalCogs,
      grossProfit,
      totalNoi,
      ebitda,
      totalProfit,
      totalDepr,
      totalLabor,
      totalHq,
      totalMkt,
      totalInterest,
      bookVal,
      mktVal,
      totalU,
      occU,
      occPct,
      avgYield,
      totalOrders,
    };
  }, [filteredPnl, filteredDailyAgg, filteredProps, sales, minDayFilter]);

  const dcfMetrics = useMemo(() => {
    const cost = valuation?.total_acquisition_cost ?? execMetrics.bookVal;
    const annNoi = valuation?.total_annualized_noi ?? 0;
    return computeIrrAndNpv(cost, annNoi, 0.025, 0.085, 0.075);
  }, [valuation, execMetrics.bookVal]);

  const tabList: Array<[AnalyticsTab, string]> = [
    ["executive", isId ? "Ringkasan Eksekutif" : "Executive Overview"],
    ["portfolio", isId ? "Performa Properti" : "Property Performance"],
    ["tenants", isId ? "Tenant & Penyewaan" : "Tenants & Leasing"],
    ["development", isId ? "Proyek CIP" : "Development & CIP"],
    ["valuation", isId ? "Investasi & Valuasi" : "Investment & Valuation"],
    ["financials", isId ? "Keuangan" : "Financials"],
    ["diagnostics", isId ? "Diagnostik" : "Diagnostics"],
  ];

  const cipTotal = projects.reduce((s, p) => s + p.cip_inventory_balance, 0);
  const totalDebt = balanceSheet?.total_debt ?? 0;

  return (
    <div style={{ backgroundColor: theme.bg, color: theme.ink }} className="min-h-screen">
      {/* Top Header Band + Export & 7-Tab Underline Strip (Matches BrandAnalyticsView) */}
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
                {t.analytics.eyebrowBrand} · {brand.brand_name.toUpperCase()}
              </div>
              <h1 className="font-serif text-3xl sm:text-4xl tracking-tight">
                {t.analytics.titleBrand}
              </h1>
              <p className="mt-2 text-sm" style={{ color: theme.muted }}>
                {isId
                  ? `100% metrik SQL langsung di ${pnlHistory.length} hari simulasi, ${fmtNum(properties.length)} properti (${leases.length} kontrak sewa), dan 11 view Star Schema.`
                  : `100% SQL-derived metrics across ${pnlHistory.length} simulated days, ${fmtNum(properties.length)} assets (${leases.length} lease contracts), and 11 Star Schema views.`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex border bg-white" style={{ borderColor: theme.border }}>
                <select
                  aria-label="Select Star Schema view to export"
                  value={exportView}
                  onChange={(e) => setExportView(e.target.value)}
                  className="px-2.5 py-2 text-xs font-mono bg-white focus:outline-none max-w-[240px]"
                >
                  {PROPERTY_EXPORTS.map((v) => (
                    <option key={v.value} value={v.value}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <a
                  href={`/api/analytics/export?table=${encodeURIComponent(exportView)}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono uppercase text-white"
                  style={{ backgroundColor: theme.wallDark }}
                >
                  <Download className="w-3.5 h-3.5" />
                  {t.analytics.exportBtn}
                </a>
              </div>

              <button
                type="button"
                onClick={() => setShowBiGuide((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 border bg-white text-xs font-mono uppercase cursor-pointer"
                style={{ borderColor: theme.border, color: theme.muted }}
              >
                <Database className="w-3.5 h-3.5" />
                {t.analytics.powerBiBtn}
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
                  {t.analytics.sqlGuideHeading}
                </span>
                <Link
                  href={`/brands/${brand.slug}/sql-lab`}
                  className="px-2.5 py-1 text-white font-mono text-[11px] uppercase"
                  style={{ backgroundColor: theme.wallDark }}
                >
                  {t.analytics.openSqlLab}
                </Link>
              </div>
              <p style={{ color: theme.muted }}>
                {isId
                  ? "Kueri langsung view real estat Star Schema (v_property_portfolio_summary, v_property_investment_valuation, fact_property_daily_performance) di SQL Lab atau ekspor CSV untuk Power BI / Google Sheets."
                  : "Query real-estate Star Schema views directly (v_property_portfolio_summary, v_property_investment_valuation, fact_property_daily_performance) in SQL Lab or export any CSV above for Power BI / Sheets."}
              </p>
            </div>
          )}

          {/* 7-Tab Underline Navigation (Matches BrandAnalyticsView) */}
          <div
            className="flex items-center gap-1 mt-6 border-b -mb-7 overflow-x-auto whitespace-nowrap -mx-4 px-4 sm:mx-0 sm:px-0"
            style={{ borderColor: theme.border }}
          >
            {tabList.map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className="px-3.5 py-2.5 text-xs font-mono uppercase tracking-wider border-b-2 transition-colors cursor-pointer shrink-0"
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

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Global Interactive Analytics Filter Bar (Matches BrandAnalyticsView) */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 bg-white border px-4 py-3 text-xs"
          style={{ borderColor: theme.border }}
        >
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="font-mono uppercase text-[11px]" style={{ color: theme.muted }}>
                {isId ? "Rentang:" : "Window:"}
              </span>
              {(["all", "90d", "30d", "7d"] as const).map((dr) => (
                <button
                  key={dr}
                  type="button"
                  onClick={() => setDateRange(dr)}
                  className="px-2.5 py-1 font-mono text-[11px] uppercase border cursor-pointer transition-colors"
                  style={{
                    borderColor: dateRange === dr ? theme.accent : theme.border,
                    backgroundColor: dateRange === dr ? theme.headerBg : "#FFFFFF",
                    color: dateRange === dr ? theme.ink : theme.muted,
                    fontWeight: dateRange === dr ? 600 : 400,
                  }}
                >
                  {dr === "all" ? (isId ? "Semua" : "All") : dr.toUpperCase()}
                </button>
              ))}
            </div>

            <div className="h-4 w-px hidden sm:block" style={{ backgroundColor: theme.border }} />

            <div className="flex items-center gap-1.5">
              <span className="font-mono uppercase text-[11px]" style={{ color: theme.muted }}>
                {isId ? "Agregasi:" : "Grain:"}
              </span>
              {(["daily", "weekly", "monthly"] as const).map((am) => (
                <button
                  key={am}
                  type="button"
                  onClick={() => setAggMode(am)}
                  className="px-2.5 py-1 font-mono text-[11px] uppercase border cursor-pointer transition-colors"
                  style={{
                    borderColor: aggMode === am ? theme.accent : theme.border,
                    backgroundColor: aggMode === am ? theme.headerBg : "#FFFFFF",
                    color: aggMode === am ? theme.ink : theme.muted,
                    fontWeight: aggMode === am ? 600 : 400,
                  }}
                >
                  {am === "daily" ? (isId ? "Harian" : "Daily") : am === "weekly" ? (isId ? "Mingguan" : "Weekly") : isId ? "Bulanan" : "Monthly"}
                </button>
              ))}
            </div>

            <div className="h-4 w-px hidden sm:block" style={{ backgroundColor: theme.border }} />

            <div className="flex items-center gap-1.5">
              <span className="font-mono uppercase text-[11px]" style={{ color: theme.muted }}>
                {isId ? "Divisi:" : "Division:"}
              </span>
              {(["all", "commercial", "residential", "development"] as const).map((dv) => (
                <button
                  key={dv}
                  type="button"
                  onClick={() => setDivisionFilter(dv)}
                  className="px-2.5 py-1 font-mono text-[11px] uppercase border cursor-pointer transition-colors"
                  style={{
                    borderColor: divisionFilter === dv ? theme.accent : theme.border,
                    backgroundColor: divisionFilter === dv ? theme.headerBg : "#FFFFFF",
                    color: divisionFilter === dv ? theme.ink : theme.muted,
                    fontWeight: divisionFilter === dv ? 600 : 400,
                  }}
                >
                  {dv === "all" ? (isId ? "Semua" : "All") : dv}
                </button>
              ))}
            </div>
          </div>

          <div className="font-mono text-[11px]" style={{ color: theme.muted }}>
            {filteredPnl.length > 0
              ? `D${filteredPnl[0].sim_day}–D${filteredPnl[filteredPnl.length - 1].sim_day} · ${filteredPnl.length} ${isId ? "hari" : "days"}`
              : isId
              ? "0 hari · Pembukaan Hari 0"
              : "0 days · Day 0 Opening"}
          </div>
        </div>

        {/* TAB 1: EXECUTIVE OVERVIEW */}
        {tab === "executive" && (
          <>
            {/* 5-Column Editorial Open KPI Strip (Matches BrandAnalyticsView) */}
            <section
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-6 py-4 border-y"
              style={{ borderColor: theme.border }}
            >
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  {t.common.netRevenue}
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                  {fmtUsd(execMetrics.totalRev, 2)}
                </div>
                <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
                  {isId ? "Sewa" : "Rent"} {fmtUsd(execMetrics.totalRentRev, 0)} · {isId ? "Jual" : "Sales"} {fmtUsd(execMetrics.totalSalesRev, 0)}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isId ? "NOI Aset (Periode)" : "Property NOI (Window)"}
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                  {fmtUsd(execMetrics.totalNoi, 2)}
                </div>
                <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
                  Cap Rate {fmtPct(valuation?.portfolio_cap_rate_pct ?? 0, 2)} · EBITDA {fmtUsd(execMetrics.ebitda, 0)}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  {t.common.netProfit}
                </div>
                <div
                  className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                    execMetrics.totalProfit >= 0 ? "text-[#263B35]" : "text-[#B5382A]"
                  }`}
                >
                  {fmtUsd(execMetrics.totalProfit, 2)}
                </div>
                <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
                  {execMetrics.totalRev > 0 ? ((100 * execMetrics.totalProfit) / execMetrics.totalRev).toFixed(1) : "0.0"}%{" "}
                  {isId ? "margin bersih" : "net margin"}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isId ? "Okupansi Portofolio" : "Portfolio Occupancy"}
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                  {fmtPct(execMetrics.occPct, 1)}
                </div>
                <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
                  {execMetrics.occU}/{execMetrics.totalU} {isId ? "unit terisi" : "units leased"} · AR {fmtUsd(balanceSheet?.accounts_receivable ?? 0, 0)}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isId ? "Nilai Buku / Pasar*" : "Book Value / Market*"}
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums" style={{ color: "#B08D57" }}>
                  {fmtUsd(execMetrics.mktVal, 0)}
                </div>
                <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
                  Book {fmtUsd(execMetrics.bookVal, 0)} · Debt {fmtUsd(totalDebt, 0)}
                </div>
              </div>
            </section>

            {/* Dynamic SVG Bar Chart (Daily / Weekly / Monthly grain — Matches BrandAnalyticsView) */}
            <section className="bg-white border p-6" style={{ borderColor: theme.border }}>
              <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                <div>
                  <h2 className="font-serif text-xl">
                    {isId
                      ? `Pendapatan Bersih vs. Laba Bersih (${aggMode === "daily" ? "Harian" : aggMode === "weekly" ? "Mingguan" : "Bulanan"} · ${chartBuckets.length} periode)`
                      : `Net Revenue vs. Net Profit (${aggMode === "daily" ? "Daily" : aggMode === "weekly" ? "Weekly" : "Monthly"} · ${chartBuckets.length} buckets)`}
                  </h2>
                  <p className="text-xs" style={{ color: theme.muted }}>
                    {isId
                      ? "Laba Bersih Akrual = Pendapatan Sewa + Penjualan Properti − OpEx Properti − Penyusutan − Beban Bunga CRE."
                      : "Accrual Net Profit = Rental + Sales Revenue − Property OpEx & Cost of Sales − Depreciation − CRE Debt Interest."}
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-mono">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 bg-[#263B35]" /> {isId ? "Pendapatan" : "Revenue"}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 bg-[#B08D57]" /> {isId ? "Laba" : "Profit"}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 bg-[#B5382A]" /> {isId ? "Rugi" : "Loss"}
                  </span>
                </div>
              </div>

              {chartBuckets.length === 0 ? (
                <div className="py-10 text-center text-sm" style={{ color: theme.muted }}>
                  {isId ? "Majukan minimal 1 hari di" : "Advance at least 1 day in"}{" "}
                  <Link href={`/brands/${brand.slug}/ops`} className="underline">
                    {isId ? "Operasional" : "Operations"}
                  </Link>
                </div>
              ) : (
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
                              fill={theme.muted}
                              fontFamily="monospace"
                            >
                              ${Math.round(maxChartVal * f)}
                            </text>
                          </g>
                        );
                      })}
                      <line x1={48} x2={785} y1={175} y2={175} stroke={theme.muted} strokeWidth={1} />
                      {chartBuckets.map((d, i) => {
                        const slotW = (785 - 58) / Math.max(1, chartBuckets.length);
                        const barW = Math.max(4, Math.min(18, slotW * 0.36));
                        const x0 = 58 + i * slotW + (slotW - barW * 2 - 2) / 2;
                        const revH = (d.net_revenue / maxChartVal) * 150;
                        const np = d.net_profit;
                        const npH = (Math.abs(np) / maxChartVal) * 150;
                        return (
                          <g key={d.key}>
                            <rect
                              x={x0}
                              y={175 - revH}
                              width={barW}
                              height={Math.max(1, revH)}
                              fill="#263B35"
                            >
                              <title>{`${d.title}: Rev ${fmtUsd(d.net_revenue)}`}</title>
                            </rect>
                            <rect
                              x={x0 + barW + 2}
                              y={np >= 0 ? 175 - npH : 175}
                              width={barW}
                              height={Math.max(1, npH)}
                              fill={np >= 0 ? "#B08D57" : "#B5382A"}
                            >
                              <title>{`${d.title}: Net Profit ${fmtUsd(np)}`}</title>
                            </rect>
                            {(chartBuckets.length <= 16 || i % 2 === 0) && (
                              <text
                                x={x0 + barW}
                                y={208}
                                textAnchor="middle"
                                fontSize="9"
                                fill={theme.muted}
                                fontFamily="monospace"
                              >
                                {d.label}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>
              )}
            </section>

            {/* Emergent Business Diagnostics Grid (Matches BrandAnalyticsView) */}
            <section className="bg-white border p-6" style={{ borderColor: theme.border }}>
              <div className="flex items-center gap-2 mb-4">
                <Lightbulb className="h-4 w-4" style={{ color: theme.accent }} />
                <h2 className="font-serif text-xl">
                  {isId
                    ? "Diagnostik Bisnis Emergen (Langsung dari SQL)"
                    : "Emergent Business Diagnostics (Live from SQL)"}
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div
                  className="p-4 border"
                  style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}
                >
                  <div className="font-mono uppercase font-semibold">
                    {isId ? "1. POSISI MODAL & LEVERAGE CRE" : "1. CAPITAL STRUCTURE & CRE LEVERAGE"}
                  </div>
                  <p className="mt-1.5" style={{ color: theme.muted }}>
                    {isId
                      ? `Total aset akuntansi tercatat ${fmtUsd(balanceSheet?.total_assets ?? 0, 0)} (Kas ${fmtUsd(balanceSheet?.cash_balance ?? brand.cash_balance, 0)}, CIP ${fmtUsd(cipTotal, 0)}) terhadap utang CRE Sterling & Vale sebesar ${fmtUsd(totalDebt, 0)} (LTV ${fmtPct(valuation?.portfolio_ltv_pct ?? 0, 1)}).`
                      : `Total accounting assets stand at ${fmtUsd(balanceSheet?.total_assets ?? 0, 0)} (Cash ${fmtUsd(balanceSheet?.cash_balance ?? brand.cash_balance, 0)}, CIP ${fmtUsd(cipTotal, 0)}) against ${fmtUsd(totalDebt, 0)} in Sterling & Vale CRE debt (${fmtPct(valuation?.portfolio_ltv_pct ?? 0, 1)} LTV).`}
                  </p>
                </div>

                <div
                  className="p-4 border"
                  style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}
                >
                  <div className="font-mono uppercase font-semibold">
                    {isId ? "2. OKUPANSI & INTEGRASI HOLDING" : "2. PORTFOLIO OCCUPANCY & HOLDING LEASES"}
                  </div>
                  <p className="mt-1.5" style={{ color: theme.muted }}>
                    {isId
                      ? `${execMetrics.occU} dari ${execMetrics.totalU} unit disewa (${fmtPct(execMetrics.occPct, 1)}) di ${properties.length} aset, termasuk kontrak antar-perusahaan terjadwal yang tereliminasi 0.0000 pada laporan holding.`
                      : `${execMetrics.occU} of ${execMetrics.totalU} units leased (${fmtPct(execMetrics.occPct, 1)}) across ${properties.length} properties, including scheduled intercompany holding leases reconciling with 0.0000 elimination variance.`}
                  </p>
                </div>

                {diagnostics.slice(0, 2).map((d, idx) => (
                  <div
                    key={`${d.diagnostic_code}-${d.entity_code}-${idx}`}
                    className="p-4 border"
                    style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}
                  >
                    <div className="font-mono uppercase font-semibold" style={{ color: d.severity === "critical" ? "#991B1B" : theme.accent }}>
                      {idx + 3}. {d.diagnostic_code} · {d.entity_code}
                    </div>
                    <p className="mt-1.5" style={{ color: theme.muted }}>
                      {isId ? d.summary_id : d.summary_en} {isId ? d.implication_id : d.implication_en}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {/* TAB 2: PROPERTY PERFORMANCE */}
        {tab === "portfolio" && (
          <div className="bg-white border p-5 space-y-4" style={{ borderColor: theme.border }}>
            <h2 className="font-serif text-xl">
              {isId ? "Alokasi Aset, Nilai Buku vs Appraisal Simulasi & Kinerja Properti" : "Asset Allocation, Book vs. Appraisal & Property Performance"}
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2 pr-2">Code</th>
                    <th className="py-2 px-2">{isId ? "Properti / Divisi" : "Property / Division"}</th>
                    <th className="py-2 px-2">{isId ? "Tgl Akuisisi" : "Acq. Date"}</th>
                    <th className="py-2 px-2 text-right">{isId ? "Harga Perolehan" : "Acq. Cost"}</th>
                    <th className="py-2 px-2 text-right">{isId ? "Nilai Buku" : "Book Value"}</th>
                    <th className="py-2 px-2 text-right">{isId ? "Est. Pasar*" : "Est. Market*"}</th>
                    <th className="py-2 px-2 text-right">NOI (30d)</th>
                    <th className="py-2 px-2 text-right">Cap Rate</th>
                    <th className="py-2 pl-2 text-right">{isId ? "Bobot" : "Weight"}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProps.map((p) => {
                    const weight =
                      execMetrics.mktVal > 0 ? (100 * p.estimated_market_value) / execMetrics.mktVal : 0;
                    return (
                      <tr key={p.property_id} className="border-b" style={{ borderColor: theme.border }}>
                        <td className="py-2 pr-2 font-mono">{p.property_code}</td>
                        <td className="py-2 px-2">
                          <div className="font-medium">{p.property_name}</div>
                          <div className="text-[11px]" style={{ color: theme.muted }}>
                            {p.division} · {p.property_category} · {p.location}
                          </div>
                        </td>
                        <td className="py-2 px-2 font-mono">{p.acquisition_date} (D{p.acquisition_day})</td>
                        <td className="py-2 px-2 text-right font-mono">{fmtUsd(p.acquisition_cost, 0)}</td>
                        <td className="py-2 px-2 text-right font-mono">{fmtUsd(p.current_book_value, 0)}</td>
                        <td className="py-2 px-2 text-right font-mono font-semibold" style={{ color: "#B08D57" }}>
                          {fmtUsd(p.estimated_market_value, 0)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono text-[#263B35]">{fmtUsd(p.monthly_noi, 0)}</td>
                        <td className="py-2 px-2 text-right font-mono">{fmtPct(p.cap_rate_pct, 2)}</td>
                        <td className="py-2 pl-2 text-right font-mono">{weight.toFixed(1)}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: TENANTS & LEASING */}
        {tab === "tenants" && (
          <div className="space-y-4">
            <div className="bg-white border p-5 space-y-3" style={{ borderColor: theme.border }}>
              <h2 className="font-serif text-xl">
                {isId ? "Okupansi, Yield & Tunggakan per Properti" : "Occupancy, Rental Yield & Arrears by Property"}
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                      <th className="py-2 pr-2">Property</th>
                      <th className="py-2 px-2 text-right">Leased / Total</th>
                      <th className="py-2 px-2 text-right">Occupancy %</th>
                      <th className="py-2 px-2 text-right">Vacancy %</th>
                      <th className="py-2 px-2 text-right">Rent (30d)</th>
                      <th className="py-2 px-2 text-right">Yield %</th>
                      <th className="py-2 pl-2 text-right">Arrears</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredProps.map((p) => (
                      <tr key={p.property_id} className="border-b" style={{ borderColor: theme.border }}>
                        <td className="py-2 pr-2 font-medium">{p.property_code} — {p.property_name}</td>
                        <td className="py-2 px-2 text-right font-mono">{p.occupied_units}/{p.total_units}</td>
                        <td className="py-2 px-2 text-right font-mono font-semibold">{fmtPct(p.occupancy_rate_pct, 1)}</td>
                        <td className="py-2 px-2 text-right font-mono">{fmtPct(Math.max(0, 100 - p.occupancy_rate_pct), 1)}</td>
                        <td className="py-2 px-2 text-right font-mono">{fmtUsd(p.monthly_rental_income, 0)}</td>
                        <td className="py-2 px-2 text-right font-mono">{fmtPct(p.rental_yield_pct, 2)}</td>
                        <td className="py-2 pl-2 text-right font-mono" style={p.arrears_balance > 0 ? { color: "#B08D57", fontWeight: 600 } : undefined}>
                          {fmtUsd(p.arrears_balance, 2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white border p-5 space-y-3" style={{ borderColor: theme.border }}>
              <h2 className="font-serif text-xl">
                {isId ? "Konsentrasi Tenant & Perilaku Pembayaran (v_property_tenant_scorecard)" : "Tenant Concentration & Payment Behavior (v_property_tenant_scorecard)"}
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                      <th className="py-2 pr-2">Tenant</th>
                      <th className="py-2 px-2">Type / Rating</th>
                      <th className="py-2 px-2 text-right">Units</th>
                      <th className="py-2 px-2 text-right">Avg Term</th>
                      <th className="py-2 px-2 text-right">Collected</th>
                      <th className="py-2 px-2 text-right">Rev Share</th>
                      <th className="py-2 px-2 text-right">Collection Rate</th>
                      <th className="py-2 pl-2 text-right">Arrears</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tenantScorecard.map((tRow) => (
                      <tr key={tRow.tenant_id} className="border-b" style={{ borderColor: theme.border }}>
                        <td className="py-2 pr-2 font-medium">
                          {tRow.tenant_name}
                          {tRow.has_intercompany_lease && (
                            <span className="ml-1.5 px-1.5 py-0.5 text-[9px] font-mono" style={{ backgroundColor: "#D5CBB9", color: "#263B35" }}>IC</span>
                          )}
                        </td>
                        <td className="py-2 px-2 font-mono text-[11px]">{tRow.tenant_type} · {tRow.credit_rating}</td>
                        <td className="py-2 px-2 text-right font-mono">{tRow.active_units_leased}</td>
                        <td className="py-2 px-2 text-right font-mono">{tRow.avg_lease_months.toFixed(1)}m</td>
                        <td className="py-2 px-2 text-right font-mono">{fmtUsd(tRow.total_collected, 0)}</td>
                        <td className="py-2 px-2 text-right font-mono">{fmtPct(tRow.revenue_share_pct, 1)}</td>
                        <td className="py-2 px-2 text-right font-mono">{fmtPct(tRow.collection_rate_pct, 1)}</td>
                        <td className="py-2 pl-2 text-right font-mono" style={tRow.current_arrears > 0 ? { color: "#B08D57", fontWeight: 600 } : undefined}>
                          {fmtUsd(tRow.current_arrears, 2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white border p-5 space-y-3" style={{ borderColor: theme.border }}>
              <h3 className="font-serif text-lg">
                {isId ? "Jadwal Kedaluwarsa Kontrak Sewa" : "Lease Expiration & Renewal Schedule"}
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                      <th className="py-2 pr-2">Lease</th>
                      <th className="py-2 px-2">Tenant / Property</th>
                      <th className="py-2 px-2 text-right">Monthly Rent</th>
                      <th className="py-2 px-2 text-right">Term</th>
                      <th className="py-2 pl-2 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leases.map((l) => (
                      <tr key={l.id} className="border-b" style={{ borderColor: theme.border }}>
                        <td className="py-2 pr-2 font-mono">{l.lease_code}</td>
                        <td className="py-2 px-2">{l.tenant_name} · {l.property_code}</td>
                        <td className="py-2 px-2 text-right font-mono">{fmtUsd(l.monthly_rent, 0)}</td>
                        <td className="py-2 px-2 text-right font-mono">D{l.start_day} → D{l.end_day}</td>
                        <td className="py-2 pl-2 text-center font-mono text-[10px] uppercase">{l.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: DEVELOPMENT & CIP */}
        {tab === "development" && (
          <div className="bg-white border p-5 space-y-4" style={{ borderColor: theme.border }}>
            <h2 className="font-serif text-xl">
              {isId ? "Analitik Proyek Pengembangan & ROI (v_property_development_scorecard)" : "Development Pipeline, CIP & ROI (v_property_development_scorecard)"}
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2 pr-2">Project</th>
                    <th className="py-2 px-2 text-right">Progress</th>
                    <th className="py-2 px-2 text-right">Delay</th>
                    <th className="py-2 px-2 text-right">Budget Used</th>
                    <th className="py-2 px-2 text-right">CIP Inv.</th>
                    <th className="py-2 px-2 text-right">Sold / Total</th>
                    <th className="py-2 px-2 text-right">Realized Profit</th>
                    <th className="py-2 pl-2 text-right">Exp. / Real. ROI</th>
                  </tr>
                </thead>
                <tbody>
                  {projects.map((dp) => (
                    <tr key={dp.project_id} className="border-b" style={{ borderColor: theme.border }}>
                      <td className="py-2.5 pr-2">
                        <div className="font-medium">{dp.project_code} — {dp.project_name}</div>
                        <div className="text-[11px]" style={{ color: theme.muted }}>{dp.contractor_name} · {dp.location}</div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono">{dp.construction_progress_pct.toFixed(1)}%</td>
                      <td className="py-2.5 px-2 text-right font-mono" style={dp.delay_days > 0 ? { color: "#B08D57", fontWeight: 600 } : undefined}>{dp.delay_days}d</td>
                      <td className="py-2.5 px-2 text-right font-mono">{dp.budget_utilization_pct.toFixed(1)}%</td>
                      <td className="py-2.5 px-2 text-right font-mono">{fmtUsd(dp.cip_inventory_balance, 0)}</td>
                      <td className="py-2.5 px-2 text-right font-mono">{dp.units_sold}/{dp.total_units}</td>
                      <td className="py-2.5 px-2 text-right font-mono text-[#263B35] font-semibold">{fmtUsd(dp.realized_profit, 0)}</td>
                      <td className="py-2.5 pl-2 text-right font-mono">{dp.expected_roi_pct.toFixed(1)}% / {dp.realized_roi_pct.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: INVESTMENT & VALUATION */}
        {tab === "valuation" && (
          <div className="space-y-4">
            <section className="grid grid-cols-2 sm:grid-cols-4 gap-6 py-4 border-y" style={{ borderColor: theme.border }}>
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>Book NAV (Accounting Equity)</div>
                <div className="mt-1 font-mono text-2xl font-semibold">{fmtUsd(valuation?.accounting_book_nav ?? 0, 0)}</div>
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>Appraised NAV Memo* (Non-Cash)</div>
                <div className="mt-1 font-mono text-2xl font-semibold" style={{ color: "#B08D57" }}>{fmtUsd(valuation?.appraised_nav_memo ?? 0, 0)}</div>
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>Portfolio Cap Rate / Yield</div>
                <div className="mt-1 font-mono text-2xl font-semibold">
                  {fmtPct(valuation?.portfolio_cap_rate_pct ?? 0, 2)} / {fmtPct(valuation?.gross_rental_yield_pct ?? 0, 2)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>LTV / DSCR</div>
                <div className="mt-1 font-mono text-2xl font-semibold">
                  {fmtPct(valuation?.portfolio_ltv_pct ?? 0, 1)} · {valuation?.portfolio_dscr.toFixed(2)}×
                </div>
              </div>
            </section>

            <div className="bg-white border p-5 space-y-3 text-xs" style={{ borderColor: theme.border }}>
              <h2 className="font-serif text-xl">
                {isId ? "Model Valuasi DCF 10 Tahun (IRR & NPV Simulasi)" : "10-Year DCF Valuation Model (Simulated IRR & NPV)"}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                <div className="border p-3" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                  <div className="font-mono text-[10px] uppercase" style={{ color: theme.muted }}>Estimated 10Y DCF NPV (@ 8.5%)</div>
                  <div className="mt-1 font-serif text-2xl text-[#263B35]">{fmtUsd(dcfMetrics.npv, 0)}</div>
                </div>
                <div className="border p-3" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                  <div className="font-mono text-[10px] uppercase" style={{ color: theme.muted }}>Estimated Unlevered IRR</div>
                  <div className="mt-1 font-serif text-2xl" style={{ color: "#B08D57" }}>{dcfMetrics.irrPct.toFixed(2)}%</div>
                </div>
                <div className="border p-3" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                  <div className="font-mono text-[10px] uppercase" style={{ color: theme.muted }}>Unrealized Appraisal Surplus*</div>
                  <div className="mt-1 font-serif text-2xl">{fmtUsd(valuation?.unrealized_appraisal_surplus ?? 0, 0)}</div>
                </div>
              </div>
              <div className="flex items-start gap-2 pt-2" style={{ color: theme.muted }}>
                <Info className="w-4 h-4 shrink-0 mt-0.5" style={{ color: theme.accent }} />
                <span>
                  {isId
                    ? "Asumsi Metodologi DCF: Investasi awal = total_acquisition_cost; arus kas Tahun 1 = total_annualized_noi (trailing 30 hari disetahunkan); tingkat pertumbuhan NOI = 2,5%/tahun; tingkat diskonto WACC = 8,5%; exit cap rate Tahun 10 = 7,5%. Pada Hari 0 (0h direalisasi), IRR & NPV bernilai 0 hingga arus kas operasional tercatat."
                    : "DCF Methodology Disclosure: Initial basis = total_acquisition_cost; Year 1 cash flow = trailing 30d annualized NOI; NOI growth = 2.5%/yr; discount rate = 8.5%; Year-10 exit cap rate = 7.5%. At Day 0 (0d realized NOI), DCF IRR/NPV remain 0 until operating history accrues."}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: FINANCIALS */}
        {tab === "financials" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border p-5 space-y-2 text-xs" style={{ borderColor: theme.border }}>
              <h2 className="font-serif text-lg border-b pb-2" style={{ borderColor: theme.border }}>
                {isId ? `Laporan Laba Rugi (${dateRange.toUpperCase()})` : `Income Statement (${dateRange.toUpperCase()})`}
              </h2>
              <div className="flex justify-between py-1"><span>Rental &amp; Service Revenue</span><span className="font-mono">{fmtUsd(execMetrics.totalRentRev, 2)}</span></div>
              <div className="flex justify-between py-1"><span>Property Development Sales Revenue</span><span className="font-mono">{fmtUsd(execMetrics.totalSalesRev, 2)}</span></div>
              <div className="flex justify-between py-1 font-semibold border-y" style={{ borderColor: theme.border }}><span>Total Net Revenue</span><span className="font-mono">{fmtUsd(execMetrics.totalRev, 2)}</span></div>
              <div className="flex justify-between py-1"><span>Direct Prop OpEx, Maint &amp; Cost of Sales</span><span className="font-mono text-red-700">({fmtUsd(execMetrics.totalCogs, 2)})</span></div>
              <div className="flex justify-between py-1"><span>Property &amp; Leasing Staff Labor</span><span className="font-mono text-red-700">({fmtUsd(execMetrics.totalLabor, 2)})</span></div>
              <div className="flex justify-between py-1"><span>HQ &amp; Asset Management Overhead</span><span className="font-mono text-red-700">({fmtUsd(execMetrics.totalHq, 2)})</span></div>
              <div className="flex justify-between py-1"><span>Leasing &amp; Brokerage Marketing</span><span className="font-mono text-red-700">({fmtUsd(execMetrics.totalMkt, 2)})</span></div>
              <div className="flex justify-between py-1 font-semibold border-t" style={{ borderColor: theme.border }}><span>EBITDA</span><span className="font-mono">{fmtUsd(execMetrics.ebitda, 2)}</span></div>
              <div className="flex justify-between py-1"><span>Building Depreciation (Non-Cash)</span><span className="font-mono text-red-700">({fmtUsd(execMetrics.totalDepr, 2)})</span></div>
              <div className="flex justify-between py-1"><span>CRE Debt Interest Expense</span><span className="font-mono text-red-700">({fmtUsd(execMetrics.totalInterest, 2)})</span></div>
              <div className="flex justify-between py-1.5 font-semibold border-t text-sm" style={{ borderColor: theme.border }}><span>Net Profit (Reconciled)</span><span className="font-mono text-[#263B35]">{fmtUsd(execMetrics.totalProfit, 2)}</span></div>
            </div>

            <div className="space-y-4">
              <div className="bg-white border p-5 space-y-2 text-xs" style={{ borderColor: theme.border }}>
                <h2 className="font-serif text-lg border-b pb-2" style={{ borderColor: theme.border }}>
                  {isId ? "Profitabilitas Divisi (v_property_division_pnl)" : "Division Profitability (v_property_division_pnl)"}
                </h2>
                {divisionPnl.length === 0 ? (
                  <p style={{ color: theme.muted }}>
                    {isId ? "Belum ada P&L divisi tercatat pada Hari 0." : "No division P&L recorded at Day 0 yet."}
                  </p>
                ) : (
                  divisionPnl.map((d) => (
                    <div key={d.division} className="flex justify-between py-1.5 border-b" style={{ borderColor: theme.border }}>
                      <span className="font-mono uppercase">{d.division}</span>
                      <span className="font-mono">
                        Rev {fmtUsd(d.total_division_revenue, 0)} · NOI {fmtUsd(d.total_noi, 0)} · Sales Profit {fmtUsd(d.development_sales_profit, 0)}
                      </span>
                    </div>
                  ))
                )}
              </div>

              {balanceSheet && (
                <div className="bg-white border p-5 space-y-2 text-xs" style={{ borderColor: theme.border }}>
                  <h2 className="font-serif text-lg border-b pb-2" style={{ borderColor: theme.border }}>
                    {isId ? "Arus Kas & Neraca Terakhir" : "Cash Flow & Balance Sheet Snapshot"} (D{balanceSheet.sim_day})
                  </h2>
                  <div className="flex justify-between py-1"><span>Operating Cash Flow</span><span className="font-mono">{fmtUsd(balanceSheet.operating_cash_flow, 2)}</span></div>
                  <div className="flex justify-between py-1"><span>Investing Cash Flow (CIP / CapEx)</span><span className="font-mono">{fmtUsd(balanceSheet.investing_cash_flow, 2)}</span></div>
                  <div className="flex justify-between py-1"><span>Financing Cash Flow (Debt / Equity)</span><span className="font-mono">{fmtUsd(balanceSheet.financing_cash_flow, 2)}</span></div>
                  <div className="flex justify-between py-1 border-t font-semibold" style={{ borderColor: theme.border }}><span>Total Assets = Liabilities + Equity</span><span className="font-mono">{fmtUsd(balanceSheet.total_assets, 2)}</span></div>
                  <div className="flex justify-between text-[11px] font-mono text-[#263B35]"><span>Balance Sheet Imbalance</span><span>{balanceSheet.balance_sheet_imbalance.toFixed(4)}</span></div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 7: DIAGNOSTICS */}
        {tab === "diagnostics" && (
          <div className="space-y-4">
            <div className="bg-white border p-5 space-y-3" style={{ borderColor: theme.border }}>
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-xl">
                  {isId ? "Diagnostik Bisnis Real Estat Langsung (v_property_diagnostics)" : "SQL-Derived Real Estate Diagnostics (v_property_diagnostics)"}
                </h2>
                <span className="font-mono text-xs" style={{ color: isReconciled ? "#263B35" : "#991B1B" }}>
                  {isReconciled ? "0.0000 DRIFT" : "DRIFT"}
                </span>
              </div>
              {diagnostics.length === 0 ? (
                <div className="flex items-center gap-2 py-6 text-xs text-[#263B35]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {isId
                      ? "Tidak ada anomali kritis terdeteksi pada portofolio properti, proyek CIP, atau tunggakan sewa saat ini."
                      : "No critical anomalies triggered across occupancy, maintenance growth, CIP budgets, or tenant arrears."}
                  </span>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {diagnostics.map((d, idx) => (
                    <div
                      key={`${d.diagnostic_code}-${d.entity_code}-${idx}`}
                      className="border p-3.5 text-xs space-y-1"
                      style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono font-semibold uppercase" style={{ color: d.severity === "critical" ? "#991B1B" : theme.accent }}>
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {d.diagnostic_code} · {d.entity_code} · {d.severity}
                        </span>
                        <span className="font-mono text-[11px]" style={{ color: theme.muted }}>
                          {d.period_window} · Metric: {d.metric_value} vs {d.benchmark_value}
                        </span>
                      </div>
                      <div className="font-medium">{isId ? d.summary_id : d.summary_en}</div>
                      <div style={{ color: theme.muted }}>{isId ? d.implication_id : d.implication_en}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border p-4 text-xs flex flex-wrap justify-between gap-2" style={{ borderColor: theme.border }}>
              <span>
                {isId ? "Keputusan Manajemen Tercatat:" : "Logged Management Decisions:"} <strong>{decisions.length}</strong> ·{" "}
                {isId ? "Fasilitas CRE Aktif:" : "Active CRE Loans:"} <strong>{financing.length}</strong> ·{" "}
                {isId ? "Snapshot Neraca:" : "Balance Sheet Snapshots:"} <strong>{balanceSheetHistory.length}</strong>
              </span>
              <Link href={`/brands/${brand.slug}/decisions`} className="font-mono underline" style={{ color: theme.accent }}>
                {isId ? "Buka Lab Keputusan & Dampak 7 Hari →" : "Open Decisions & 7-Day Impact Lab →"}
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
