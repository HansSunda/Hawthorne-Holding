"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Building2,
  Download,
  Terminal,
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
  | "financials"
  | "diagnostics";

type Granularity = "daily" | "weekly" | "monthly";

const PROPERTY_EXPORTS = [
  "v_property_portfolio_summary",
  "v_property_division_pnl",
  "v_property_investment_valuation",
  "v_property_development_scorecard",
  "v_property_tenant_scorecard",
  "v_property_diagnostics",
  "fact_property_daily_performance",
  "fact_property_rental_ledger",
  "dim_property",
  "dim_property_tenant",
  "dim_development_project",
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
  const { locale, fmtUsd, fmtPct } = useI18n();
  const isId = locale === "id";

  const [tab, setTab] = useState<AnalyticsTab>("executive");
  const [dateRange, setDateRange] = useState<"all" | "60d" | "30d" | "14d">("all");
  const [granularity, setGranularity] = useState<Granularity>("daily");
  const [divisionFilter, setDivisionFilter] = useState<string>("all");
  const [selectedExport, setSelectedExport] = useState<string>("v_property_portfolio_summary");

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
      : dateRange === "60d"
      ? Math.max(0, maxDay - 59)
      : dateRange === "30d"
      ? Math.max(0, maxDay - 29)
      : Math.max(0, maxDay - 13);

  const filteredProps = useMemo(
    () =>
      divisionFilter === "all"
        ? properties
        : properties.filter((p) => p.division === divisionFilter),
    [properties, divisionFilter]
  );

  const filteredPnl = useMemo(
    () => pnlHistory.filter((r) => r.sim_day >= minDayFilter),
    [pnlHistory, minDayFilter]
  );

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

  const aggregatedSeries = useMemo(() => {
    const bucketKey = (day: number) => {
      if (granularity === "daily") return day;
      if (granularity === "weekly") return Math.floor(Math.max(0, day - 1) / 7) + 1;
      return Math.floor(Math.max(0, day - 1) / 30) + 1;
    };
    const bucketLabel = (key: number) =>
      granularity === "daily" ? `D${key}` : granularity === "weekly" ? `W${key}` : `M${key}`;

    const revBuckets = new Map<number, { key: number; label: string; net_revenue: number; net_profit: number }>();
    for (const r of filteredPnl) {
      const k = bucketKey(r.sim_day);
      const cur = revBuckets.get(k) ?? { key: k, label: bucketLabel(k), net_revenue: 0, net_profit: 0 };
      cur.net_revenue += r.net_revenue;
      cur.net_profit += r.net_profit;
      revBuckets.set(k, cur);
    }

    const noiBuckets = new Map<
      number,
      { key: number; label: string; noi: number; opex: number; rental_rev: number; occ_sum: number; cnt: number }
    >();
    for (const d of filteredDailyAgg) {
      const k = bucketKey(d.sim_day);
      const cur = noiBuckets.get(k) ?? {
        key: k,
        label: bucketLabel(k),
        noi: 0,
        opex: 0,
        rental_rev: 0,
        occ_sum: 0,
        cnt: 0,
      };
      cur.noi += d.noi;
      cur.opex += d.opex + d.maint;
      cur.rental_rev += d.rental_rev;
      cur.occ_sum += d.occ_pct;
      cur.cnt += 1;
      noiBuckets.set(k, cur);
    }

    return {
      revSeries: Array.from(revBuckets.values()).sort((a, b) => a.key - b.key),
      noiSeries: Array.from(noiBuckets.values())
        .sort((a, b) => a.key - b.key)
        .map((x) => ({ ...x, avg_occ_pct: x.cnt > 0 ? x.occ_sum / x.cnt : 0 })),
    };
  }, [filteredPnl, filteredDailyAgg, granularity]);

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
      occPct,
      avgYield,
    };
  }, [filteredPnl, filteredDailyAgg, filteredProps, sales, minDayFilter]);

  const dcfMetrics = useMemo(() => {
    const cost = valuation?.total_acquisition_cost ?? execMetrics.bookVal;
    const annNoi = valuation?.total_annualized_noi ?? 0;
    return computeIrrAndNpv(cost, annNoi, 0.025, 0.085, 0.075);
  }, [valuation, execMetrics.bookVal]);

  const tabItems: Array<{ key: AnalyticsTab; label: string }> = [
    { key: "executive", label: isId ? "Ringkasan Eksekutif" : "Executive Overview" },
    { key: "portfolio", label: isId ? "Performa Properti" : "Property Performance" },
    { key: "tenants", label: isId ? "Tenant & Penyewaan" : "Tenant & Leasing" },
    { key: "development", label: isId ? "Pengembangan Proyek" : "Development" },
    { key: "financials", label: isId ? "Keuangan & Valuasi" : "Financials & Valuation" },
    { key: "diagnostics", label: isId ? "Diagnostik SQL" : "SQL Diagnostics" },
  ];

  const maxRevBar = Math.max(1, ...aggregatedSeries.revSeries.map((r) => r.net_revenue));
  const maxNoiBar = Math.max(1, ...aggregatedSeries.noiSeries.map((d) => Math.abs(d.noi)));

  return (
    <div style={{ backgroundColor: theme.bg, color: theme.ink }} className="min-h-screen">
      {/* Header */}
      <section
        className="border-b px-4 sm:px-6 lg:px-8 py-6"
        style={{ backgroundColor: theme.headerBg, borderColor: theme.border }}
      >
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em]" style={{ color: theme.accent }}>
              <Building2 className="w-3.5 h-3.5" />
              <span>STAR SCHEMA REAL ESTATE BI · 11 SQL VIEWS</span>
              <span>·</span>
              <span className={isReconciled ? "text-[#263B35]" : "text-red-700"}>
                {isReconciled ? "0.0000 DRIFT" : "DRIFT"}
              </span>
            </div>
            <h1 className="font-serif text-3xl tracking-tight">
              {brand.brand_name} — {isId ? "Meja Kerja Analitik Properti" : "Real Estate Analytics Workbench"}
            </h1>
            <p className="text-sm" style={{ color: theme.muted }}>
              {isId
                ? `100% metrik SQL di ${pnlHistory.length} hari simulasi, ${properties.length} properti, ${leases.length} kontrak sewa, dan 11 view Star Schema.`
                : `100% SQL-derived metrics across ${pnlHistory.length} simulated days, ${properties.length} assets, ${leases.length} lease contracts, and 11 Star Schema views.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <select
              value={selectedExport}
              onChange={(e) => setSelectedExport(e.target.value)}
              className="px-2.5 py-2 border bg-white text-xs"
              style={{ borderColor: theme.border }}
            >
              {PROPERTY_EXPORTS.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
            <a
              href={`/api/analytics/export?table=${encodeURIComponent(selectedExport)}`}
              className="inline-flex items-center gap-1.5 px-3 py-2 border bg-white hover:opacity-85"
              style={{ borderColor: theme.border }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </a>
            <Link
              href={`/brands/${brand.slug}/sql-lab`}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-white hover:opacity-90"
              style={{ backgroundColor: theme.wallDark }}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>SQL Lab →</span>
            </Link>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Global Filters, Aggregation Toggle & Tab Bar */}
        <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-mono uppercase mr-1" style={{ color: theme.muted }}>
                {isId ? "Rentang:" : "Window:"}
              </span>
              {(["all", "60d", "30d", "14d"] as const).map((dr) => (
                <button
                  key={dr}
                  type="button"
                  onClick={() => setDateRange(dr)}
                  className="px-2.5 py-1 text-[11px] font-mono uppercase border cursor-pointer"
                  style={{
                    borderColor: dateRange === dr ? theme.accent : theme.border,
                    backgroundColor: dateRange === dr ? theme.headerBg : "#FFFFFF",
                  }}
                >
                  {dr === "all" ? (isId ? "Semua" : "All") : dr.toUpperCase()}
                </button>
              ))}

              <div className="h-4 w-px mx-2" style={{ backgroundColor: theme.border }} />

              <span className="text-[11px] font-mono uppercase mr-1" style={{ color: theme.muted }}>
                {isId ? "Agregasi:" : "Granularity:"}
              </span>
              {(
                [
                  ["daily", isId ? "Harian" : "Daily"],
                  ["weekly", isId ? "Mingguan" : "Weekly"],
                  ["monthly", isId ? "Bulanan" : "Monthly"],
                ] as const
              ).map(([gr, lbl]) => (
                <button
                  key={gr}
                  type="button"
                  onClick={() => setGranularity(gr)}
                  className="px-2.5 py-1 text-[11px] font-mono uppercase border cursor-pointer"
                  style={{
                    borderColor: granularity === gr ? theme.accent : theme.border,
                    backgroundColor: granularity === gr ? theme.headerBg : "#FFFFFF",
                  }}
                >
                  {lbl}
                </button>
              ))}

              <div className="h-4 w-px mx-2" style={{ backgroundColor: theme.border }} />

              <span className="text-[11px] font-mono uppercase mr-1" style={{ color: theme.muted }}>
                {isId ? "Divisi:" : "Division:"}
              </span>
              {(["all", "commercial", "residential", "development"] as const).map((dv) => (
                <button
                  key={dv}
                  type="button"
                  onClick={() => setDivisionFilter(dv)}
                  className="px-2.5 py-1 text-[11px] font-mono uppercase border cursor-pointer"
                  style={{
                    borderColor: divisionFilter === dv ? theme.accent : theme.border,
                    backgroundColor: divisionFilter === dv ? theme.headerBg : "#FFFFFF",
                  }}
                >
                  {dv === "all" ? (isId ? "Semua" : "All") : dv}
                </button>
              ))}
            </div>
            <span className="text-[11px] font-mono" style={{ color: theme.muted }}>
              {filteredPnl.length} {isId ? "hari ditampilkan" : "days in window"}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-2 border-t" style={{ borderColor: theme.border }}>
            {tabItems.map((tItem) => {
              const active = tab === tItem.key;
              return (
                <button
                  key={tItem.key}
                  type="button"
                  onClick={() => setTab(tItem.key)}
                  className="px-3 py-1.5 text-xs font-mono border cursor-pointer"
                  style={{
                    borderColor: active ? theme.accent : theme.border,
                    backgroundColor: active ? theme.wallDark : "#FFFFFF",
                    color: active ? "#FFFFFF" : theme.ink,
                  }}
                >
                  {tItem.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* TAB 1: EXECUTIVE OVERVIEW */}
        {tab === "executive" && (
          <div className="space-y-5">
            {pnlHistory.length === 0 && (
              <div
                className="flex items-start gap-2.5 px-4 py-3 border bg-white text-xs"
                style={{ borderColor: theme.border, color: theme.muted }}
              >
                <Info className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "#B08D57" }} />
                <span>
                  {isId
                    ? "Dataset berada pada Hari 0 (Neraca Pembukaan). Metrik portofolio aset, nilai buku, utang CRE, CIP proyek, dan sewa aktif mencerminkan posisi Hari 0 aktual; majukan simulasi (+1/+7 Hari) di Keputusan atau Operasional untuk mengisi seri pendapatan & NOI."
                    : "Dataset is currently at Day 0 (Opening Balance Sheet). Book Value, CRE Debt, Development CIP, and Occupancy reflect exact Day 0 positions; advance the simulation (+1/+7 Days) on Decisions or Operations to populate realized revenue & NOI series."}
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
              <div className="bg-white border p-3.5" style={{ borderColor: theme.border }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isId ? "Nilai Buku Portofolio" : "Portfolio Book Value"}
                </div>
                <div className="mt-1 font-serif text-xl tabular-nums">{fmtUsd(execMetrics.bookVal, 0)}</div>
              </div>
              <div className="bg-white border p-3.5" style={{ borderColor: theme.border }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isId ? "Est. Nilai Pasar*" : "Est. Market Value*"}
                </div>
                <div className="mt-1 font-serif text-xl tabular-nums" style={{ color: "#B08D57" }}>
                  {fmtUsd(execMetrics.mktVal, 0)}
                </div>
              </div>
              <div className="bg-white border p-3.5" style={{ borderColor: theme.border }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isId ? "Total Aset Buku" : "Total Accounting Assets"}
                </div>
                <div className="mt-1 font-serif text-xl tabular-nums">
                  {fmtUsd(balanceSheet?.total_assets ?? 0, 0)}
                </div>
              </div>
              <div className="bg-white border p-3.5" style={{ borderColor: theme.border }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isId ? "Total Pendapatan" : "Total Revenue"}
                </div>
                <div className="mt-1 font-serif text-xl tabular-nums">{fmtUsd(execMetrics.totalRev, 0)}</div>
              </div>
              <div className="bg-white border p-3.5" style={{ borderColor: theme.border }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isId ? "Pendapatan Sewa" : "Rental Revenue"}
                </div>
                <div className="mt-1 font-serif text-xl tabular-nums">{fmtUsd(execMetrics.totalRentRev, 0)}</div>
              </div>
              <div className="bg-white border p-3.5" style={{ borderColor: theme.border }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isId ? "Penjualan Properti" : "Property Sales Rev"}
                </div>
                <div className="mt-1 font-serif text-xl tabular-nums">{fmtUsd(execMetrics.totalSalesRev, 0)}</div>
              </div>
              <div className="bg-white border p-3.5" style={{ borderColor: theme.border }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isId ? "Laba Kotor" : "Gross Profit"}
                </div>
                <div className="mt-1 font-serif text-xl tabular-nums">{fmtUsd(execMetrics.grossProfit, 0)}</div>
              </div>
              <div className="bg-white border p-3.5" style={{ borderColor: theme.border }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isId ? "NOI Aset (Periode)" : "Property NOI (Window)"}
                </div>
                <div className="mt-1 font-serif text-xl tabular-nums text-[#263B35]">{fmtUsd(execMetrics.totalNoi, 0)}</div>
              </div>
              <div className="bg-white border p-3.5" style={{ borderColor: theme.border }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>EBITDA</div>
                <div className="mt-1 font-serif text-xl tabular-nums">{fmtUsd(execMetrics.ebitda, 0)}</div>
              </div>
              <div className="bg-white border p-3.5" style={{ borderColor: theme.border }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isId ? "Laba Bersih" : "Net Profit"}
                </div>
                <div className="mt-1 font-serif text-xl tabular-nums">{fmtUsd(execMetrics.totalProfit, 0)}</div>
              </div>
              <div className="bg-white border p-3.5" style={{ borderColor: theme.border }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isId ? "Okupansi / Yield" : "Occupancy / Yield"}
                </div>
                <div className="mt-1 font-serif text-xl tabular-nums">
                  {fmtPct(execMetrics.occPct, 1)} · {fmtPct(execMetrics.avgYield, 1)}
                </div>
              </div>
              <div className="bg-white border p-3.5" style={{ borderColor: theme.border }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isId ? "Piutang Tertunggak" : "Outstanding AR"}
                </div>
                <div className="mt-1 font-serif text-xl tabular-nums" style={{ color: "#B08D57" }}>
                  {fmtUsd(balanceSheet?.accounts_receivable ?? 0, 2)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white border p-4 space-y-2" style={{ borderColor: theme.border }}>
                <div className="flex justify-between items-center">
                  <h3 className="font-serif text-lg">
                    {isId ? "Pendapatan Perusahaan (Sewa + Penjualan Unit)" : "Corporate Revenue (Rental + Unit Sales)"}
                  </h3>
                  <span className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>{granularity}</span>
                </div>
                {aggregatedSeries.revSeries.length === 0 ? (
                  <p className="text-xs py-10 text-center" style={{ color: theme.muted }}>
                    {isId ? "Belum ada transaksi pendapatan pada Hari 0." : "No revenue transactions recorded at Day 0."}
                  </p>
                ) : (
                  <div className="flex items-end gap-0.5 h-36 pt-3 border-b" style={{ borderColor: theme.border }}>
                    {aggregatedSeries.revSeries.map((r) => (
                      <div
                        key={r.key}
                        title={`${r.label}: Rev ${fmtUsd(r.net_revenue, 0)} | Net Profit ${fmtUsd(r.net_profit, 0)}`}
                        className="flex-1 flex flex-col justify-end h-full"
                      >
                        <div
                          style={{
                            height: `${Math.max(5, Math.round((r.net_revenue / maxRevBar) * 100))}%`,
                            backgroundColor: r.net_revenue > 20000 ? "#263B35" : "#B08D57",
                          }}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white border p-4 space-y-2" style={{ borderColor: theme.border }}>
                <div className="flex justify-between items-center">
                  <h3 className="font-serif text-lg">
                    {isId ? "Tren NOI Portofolio (fact_property_daily_performance)" : "Property NOI Trend (fact_property_daily_performance)"}
                  </h3>
                  <span className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>{granularity}</span>
                </div>
                {aggregatedSeries.noiSeries.length === 0 ? (
                  <p className="text-xs py-10 text-center" style={{ color: theme.muted }}>
                    {isId ? "Belum ada NOI aset direalisasi pada Hari 0." : "No realized property NOI recorded at Day 0."}
                  </p>
                ) : (
                  <div className="flex items-end gap-0.5 h-36 pt-3 border-b" style={{ borderColor: theme.border }}>
                    {aggregatedSeries.noiSeries.map((d) => (
                      <div
                        key={d.key}
                        title={`${d.label}: NOI ${fmtUsd(d.noi, 2)} | Occ ${d.avg_occ_pct.toFixed(1)}%`}
                        className="flex-1 flex flex-col justify-end h-full"
                      >
                        <div
                          style={{
                            height: `${Math.max(8, Math.round((Math.abs(d.noi) / maxNoiBar) * 100))}%`,
                            backgroundColor: d.noi >= 0 ? "#263B35" : "#B91C1C",
                          }}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: PROPERTY PERFORMANCE */}
        {tab === "portfolio" && (
          <div className="space-y-4">
            <div className="bg-white border p-4 space-y-4" style={{ borderColor: theme.border }}>
              <h2 className="font-serif text-xl">
                {isId ? "Alokasi Aset, Nilai Buku vs Appraisal Simulasi & Riwayat Akuisisi" : "Asset Allocation, Book vs. Appraisal & Valuation"}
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
          </div>
        )}

        {/* TAB 3: TENANT & LEASING */}
        {tab === "tenants" && (
          <div className="space-y-4">
            <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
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

            <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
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

            <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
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

        {/* TAB 4: DEVELOPMENT */}
        {tab === "development" && (
          <div className="bg-white border p-4 space-y-4" style={{ borderColor: theme.border }}>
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

        {/* TAB 5: FINANCIALS & INVESTMENT VALUATION */}
        {tab === "financials" && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>Book NAV (Accounting Equity)</div>
                <div className="mt-1 font-serif text-2xl">{fmtUsd(valuation?.accounting_book_nav ?? 0, 0)}</div>
              </div>
              <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>Appraised NAV Memo* (Non-Cash)</div>
                <div className="mt-1 font-serif text-2xl" style={{ color: "#B08D57" }}>{fmtUsd(valuation?.appraised_nav_memo ?? 0, 0)}</div>
              </div>
              <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>Portfolio Cap Rate / Rental Yield</div>
                <div className="mt-1 font-serif text-2xl">
                  {fmtPct(valuation?.portfolio_cap_rate_pct ?? 0, 2)} / {fmtPct(valuation?.gross_rental_yield_pct ?? 0, 2)}
                </div>
              </div>
              <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>LTV / DSCR</div>
                <div className="mt-1 font-serif text-2xl">
                  {fmtPct(valuation?.portfolio_ltv_pct ?? 0, 1)} · {valuation?.portfolio_dscr.toFixed(2)}×
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white border p-4 space-y-2 text-xs" style={{ borderColor: theme.border }}>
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
                <div className="bg-white border p-4 space-y-2 text-xs" style={{ borderColor: theme.border }}>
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
                  <div className="bg-white border p-4 space-y-2 text-xs" style={{ borderColor: theme.border }}>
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

        {/* TAB 6: SQL DIAGNOSTICS */}
        {tab === "diagnostics" && (
          <div className="space-y-4">
            <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
              <h2 className="font-serif text-xl">
                {isId ? "Diagnostik Bisnis Real Estat Langsung (v_property_diagnostics)" : "SQL-Derived Real Estate Diagnostics (v_property_diagnostics)"}
              </h2>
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
