"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Download, Database, Lightbulb, CheckCircle2 } from "lucide-react";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type { Locale } from "@/lib/i18n/types";
import type { BrandTheme } from "@/lib/brandThemes";
import type { BrandAnalyticsExtras } from "@/lib/brandQueries";
import type {
  BusinessOperatingParams,
  BusinessSummary,
  DailyPnlRow,
  SectorType,
} from "@/lib/types";

interface BrandAnalyticsViewProps {
  brand: BusinessSummary;
  theme: BrandTheme;
  params: BusinessOperatingParams;
  isReconciled: boolean;
  pnlHistory: DailyPnlRow[];
  extras: BrandAnalyticsExtras;
}

type AnalyticsTab =
  | "executive"
  | "sales"
  | "customers"
  | "products"
  | "inventory"
  | "marketing"
  | "financial";

function getExportViews(sector: SectorType) {
  const base = [
    { value: "fact_holding_daily_pnl", label: "fact_holding_daily_pnl (Daily P&L & Cash)" },
    { value: "v_holding_accounting_reconciliation", label: "v_holding_accounting_reconciliation" },
    { value: "dim_date", label: "dim_date (Calendar Dimension)" },
  ];
  if (sector === "banking") {
    return [
      ...base,
      { value: "v_bank_credit_risk_cohorts", label: "v_bank_credit_risk_cohorts (NPL Cohorts)" },
      { value: "v_bank_credit_lifecycle", label: "v_bank_credit_lifecycle (Loan Book)" },
      { value: "v_bank_branch_performance", label: "v_bank_branch_performance (Branch LDR & NPL)" },
      { value: "v_bank_repayment_schedule_health", label: "v_bank_repayment_schedule_health (Loan Installments)" },
      { value: "fact_bank_underwriting", label: "fact_bank_underwriting (Apps Funnel)" },
      { value: "fact_bank_transactions", label: "fact_bank_transactions (Bank Ledger)" },
      { value: "fact_intercompany_eliminations", label: "fact_intercompany_eliminations" },
    ];
  }
  if (sector === "logistics") {
    return [
      ...base,
      { value: "v_courier_sla_customer_impact", label: "v_courier_sla_customer_impact (SLA)" },
      { value: "v_logistics_route_contract_perf", label: "v_logistics_route_contract_perf (Zone SLA & Margin)" },
      { value: "fact_shipments_sla", label: "fact_shipments_sla (Parcels Microdata)" },
      { value: "fact_intercompany_eliminations", label: "fact_intercompany_eliminations" },
    ];
  }
  if (sector === "clothing") {
    return [
      ...base,
      { value: "fact_orders_header", label: "fact_orders_header (Orders Microdata)" },
      { value: "dim_product", label: "dim_product (SKU Catalog)" },
      { value: "v_clothing_size_performance", label: "v_clothing_size_performance (S/M/L/XL)" },
      { value: "v_supplier_reliability_summary", label: "v_supplier_reliability_summary (Procurement)" },
      { value: "v_market_share_daily", label: "v_market_share_daily (Sector Share)" },
      { value: "v_cannibalization_matrix", label: "v_cannibalization_matrix" },
      { value: "dim_customer", label: "dim_customer (Shared Pool)" },
    ];
  }
  return [
    ...base,
    { value: "fact_orders_header", label: "fact_orders_header (Orders Microdata)" },
    { value: "dim_product", label: "dim_product (Product & BOM Cost)" },
    { value: "v_fnb_inventory_waste", label: "v_fnb_inventory_waste (Spoilage)" },
    { value: "v_supplier_reliability_summary", label: "v_supplier_reliability_summary (Procurement)" },
    { value: "v_market_share_daily", label: "v_market_share_daily (Sector Share)" },
    { value: "v_cannibalization_matrix", label: "v_cannibalization_matrix" },
    { value: "dim_customer", label: "dim_customer (Shared Pool)" },
  ];
}

function getTabLabels(sector: SectorType, locale: Locale): Array<[AnalyticsTab, string]> {
  const isId = locale === "id";
  if (sector === "banking") {
    return [
      ["executive", isId ? "Ringkasan Eksekutif" : "Executive Overview"],
      ["sales", isId ? "Arus Pendapatan" : "Revenue Streams"],
      ["customers", isId ? "Debitur & Risiko" : "Borrowers & Risk"],
      ["products", isId ? "Portofolio Kredit" : "Credit Book"],
      ["inventory", isId ? "Underwriting & Rugi" : "Underwriting & Loss"],
      ["marketing", isId ? "Acquiring & Biaya" : "Acquiring & Fees"],
      ["financial", isId ? "Keuangan" : "Financials"],
    ];
  }
  if (sector === "logistics") {
    return [
      ["executive", isId ? "Ringkasan Eksekutif" : "Executive Overview"],
      ["sales", isId ? "Volume Pengiriman" : "Dispatch Volume"],
      ["customers", isId ? "Akun Pengirim" : "Sender Accounts"],
      ["products", isId ? "SLA Pengirim" : "Sender SLA"],
      ["inventory", isId ? "Armada & Kapasitas" : "Fleet & Capacity"],
      ["marketing", isId ? "Pertumbuhan & Tarif 3PL" : "3PL Growth & Rates"],
      ["financial", isId ? "Keuangan" : "Financials"],
    ];
  }
  if (sector === "clothing") {
    return [
      ["executive", isId ? "Ringkasan Eksekutif" : "Executive Overview"],
      ["sales", isId ? "Penjualan & Kanal" : "Sales & Channels"],
      ["customers", isId ? "Pelanggan & Kohort" : "Customers & Cohorts"],
      ["products", isId ? "Produk & Ukuran" : "Products & Sizes"],
      ["inventory", isId ? "Stok & Retur" : "Stock & Returns"],
      ["marketing", isId ? "Pemasaran & Promo" : "Marketing & Promo"],
      ["financial", isId ? "Keuangan" : "Financials"],
    ];
  }
  return [
    ["executive", isId ? "Ringkasan Eksekutif" : "Executive Overview"],
    ["sales", isId ? "Penjualan" : "Sales"],
    ["customers", isId ? "Pelanggan & Kohort" : "Customers & Cohorts"],
    ["products", isId ? "Produk" : "Products"],
    ["inventory", isId ? "Persediaan & Pasokan" : "Inventory & Supply"],
    ["marketing", isId ? "ROI Pemasaran" : "Marketing ROI"],
    ["financial", isId ? "Keuangan" : "Financials"],
  ];
}

function fmtUsd(val: number, decimals = 2): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val);
}

function fmtNum(val: number, decimals = 0): string {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val);
}

function formatLabel(raw: string): string {
  return raw.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
}

export function BrandAnalyticsView({
  brand,
  theme,
  params,
  isReconciled,
  pnlHistory,
  extras,
}: BrandAnalyticsViewProps) {
  const { locale, t, fmtUsd: localeUsd, fmtNum: localeNum } = useI18n();
  const isId = locale === "id";
  const [tab, setTab] = useState<AnalyticsTab>("executive");
  const [exportView, setExportView] = useState("fact_holding_daily_pnl");
  const [showBiGuide, setShowBiGuide] = useState(false);

  const exportViews = useMemo(() => getExportViews(brand.sector), [brand.sector]);
  const tabList = useMemo(() => getTabLabels(brand.sector, locale), [brand.sector, locale]);

  const isFnb = brand.sector === "coffee" || brand.sector === "restaurant";
  const isClothing = brand.sector === "clothing";
  const isLogistics = brand.sector === "logistics";
  const isBanking = brand.sector === "banking";

  const grossRev = pnlHistory.reduce((s, d) => s + d.gross_revenue, 0);
  const discounts = pnlHistory.reduce((s, d) => s + d.discounts, 0);
  const netRev = pnlHistory.reduce((s, d) => s + d.net_revenue, 0);
  const cogs = pnlHistory.reduce((s, d) => s + d.cogs, 0);
  const grossProfit = netRev - cogs;
  const waste = pnlHistory.reduce((s, d) => s + d.waste_and_returns_cost, 0);
  const labor = pnlHistory.reduce((s, d) => s + d.labor_cost, 0);
  const rent = pnlHistory.reduce((s, d) => s + d.rent_and_overhead, 0);
  const marketingSpend = pnlHistory.reduce((s, d) => s + d.marketing_cost, 0);
  const shippingExp = pnlHistory.reduce((s, d) => s + d.shipping_expense, 0);
  const bankExp = pnlHistory.reduce((s, d) => s + d.bank_fees_and_interest, 0);
  const totalOpex = labor + rent + marketingSpend + shippingExp + bankExp;
  const netProfit = pnlHistory.reduce((s, d) => s + d.net_profit, 0);
  const totalOrders = pnlHistory.reduce((s, d) => s + d.orders_count, 0);

  const aov = totalOrders > 0 ? netRev / totalOrders : 0;
  const grossMargin = netRev > 0 ? (grossProfit / netRev) * 100 : 0;
  const netMargin = netRev > 0 ? (netProfit / netRev) * 100 : 0;

  const chartDays = pnlHistory.slice(-30);
  const maxChartVal = Math.max(
    10,
    ...chartDays.map((d) => Math.max(d.net_revenue, Math.abs(d.net_profit)))
  );

  // Hourly Demand Chart (7 AM - 9 PM or full hours with activity)
  const hours = useMemo(() => {
    const activeHours = extras.hourlyDemand.map((h) => h.sim_hour);
    const minH = activeHours.length > 0 ? Math.min(7, ...activeHours) : 7;
    const maxH = activeHours.length > 0 ? Math.max(19, ...activeHours) : 19;
    return Array.from({ length: maxH - minH + 1 }, (_, i) => minH + i);
  }, [extras.hourlyDemand]);

  const hourlyMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const h of extras.hourlyDemand) {
      m.set(`${h.sim_hour}_${h.day_type}`, h.order_count);
    }
    return m;
  }, [extras.hourlyDemand]);

  const maxHourlyOrders = Math.max(
    1,
    ...extras.hourlyDemand.map((h) => h.order_count)
  );

  // Cohort Heatmap Matrix preparation
  const cohortWeeks = useMemo(
    () =>
      Array.from(
        new Set(extras.cohortRetention.map((r) => r.cohort_week))
      ).sort((a, b) => a - b),
    [extras.cohortRetention]
  );
  const maxOffset = Math.max(
    0,
    ...extras.cohortRetention.map((r) => r.week_offset)
  );

  // Emergent Business Diagnostics (first 7d vs last 7d + sector insights)
  const earlyDays = pnlHistory.slice(0, Math.min(7, pnlHistory.length));
  const lateDays = pnlHistory.slice(Math.max(0, pnlHistory.length - 7));
  const earlyAvgNp = earlyDays.length
    ? earlyDays.reduce((s, d) => s + d.net_profit, 0) / earlyDays.length
    : 0;
  const lateAvgNp = lateDays.length
    ? lateDays.reduce((s, d) => s + d.net_profit, 0) / lateDays.length
    : 0;

  const topProd = extras.productBreakdown[0];
  const topWaste = extras.fnbWasteRows[0];
  const topReturnReason = extras.returnReasons[0];
  const worstSender = [...extras.logisticsBreakdown].sort(
    (a, b) => a.avg_on_time_pct - b.avg_on_time_pct
  )[0];
  const subprimeCohort = extras.bankCohorts.find((c) => c.risk_tier === "Subprime");
  const primeCohort = extras.bankCohorts.find((c) => c.risk_tier === "Prime");

  // 10-day period rollups for Tab 6 (Marketing ROI / 3PL / Acquiring)
  const periodRollups = useMemo(() => {
    const out: Array<{
      label: string;
      volume: number;
      grossRev: number;
      discounts: number;
      mktSpend: number;
      netRev: number;
      netProfit: number;
    }> = [];
    for (let i = 0; i < pnlHistory.length; i += 10) {
      const slice = pnlHistory.slice(i, i + 10);
      if (slice.length === 0) continue;
      out.push({
        label: `D${String(slice[0].sim_day).padStart(3, "0")}–D${String(
          slice[slice.length - 1].sim_day
        ).padStart(3, "0")}`,
        volume: slice.reduce((a, b) => a + b.orders_count, 0),
        grossRev: slice.reduce((a, b) => a + b.gross_revenue, 0),
        discounts: slice.reduce((a, b) => a + b.discounts, 0),
        mktSpend: slice.reduce((a, b) => a + b.marketing_cost, 0),
        netRev: slice.reduce((a, b) => a + b.net_revenue, 0),
        netProfit: slice.reduce((a, b) => a + b.net_profit, 0),
      });
    }
    return out.reverse();
  }, [pnlHistory]);

  // Clothing size rollup summary
  const clothingSizeSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        size: string;
        qtyOnHand: number;
        unitsSold: number;
        grossSales: number;
        returns: number;
        writeOff: number;
      }
    >();
    for (const row of extras.clothingSizeRows) {
      const cur = map.get(row.size_label) ?? {
        size: row.size_label,
        qtyOnHand: 0,
        unitsSold: 0,
        grossSales: 0,
        returns: 0,
        writeOff: 0,
      };
      cur.qtyOnHand += row.qty_on_hand;
      cur.unitsSold += row.units_sold;
      cur.grossSales += row.gross_sales;
      cur.returns += row.return_count;
      cur.writeOff += row.write_off_total;
      map.set(row.size_label, cur);
    }
    return ["S", "M", "L", "XL"]
      .map((sz) => map.get(sz))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [extras.clothingSizeRows]);

  const maxFreqCount = Math.max(
    1,
    ...extras.frequencyBuckets.map((b) => b.count)
  );
  const totalFreqCount = extras.frequencyBuckets.reduce((s, b) => s + b.count, 0);

  return (
    <div>
      {/* Top Header Band + Export & 7-Tab Strip (Matches Alder & Roast) */}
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
                {locale === "id"
                  ? `100% metrik SQL langsung di ${pnlHistory.length} hari simulasi, ${localeNum(totalOrders)} ${isLogistics ? t.common.shipments : isBanking ? t.common.ledgerTx : t.common.orders}, dan ${exportViews.length} view Star Schema.`
                  : `100% SQL-derived metrics across ${pnlHistory.length} simulated days, ${localeNum(totalOrders)} ${isLogistics ? "shipments" : isBanking ? "ledger tx" : "orders"}, and ${exportViews.length} Star Schema views.`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex border bg-white"
                style={{ borderColor: theme.border }}
              >
                <select
                  aria-label="Select Star Schema view to export"
                  value={exportView}
                  onChange={(e) => setExportView(e.target.value)}
                  className="px-2.5 py-2 text-xs font-mono bg-white focus:outline-none max-w-[240px]"
                >
                  {exportViews.map((v) => (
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
                  style={{ backgroundColor: theme.ink }}
                >
                  {t.analytics.openSqlLab}
                </Link>
              </div>
              <p style={{ color: theme.muted }}>
                {locale === "id" ? "Filter view Star Schema langsung pada" : "Filter Star Schema views directly on"}{" "}
                <code>slug = &apos;{brand.slug}&apos;</code>{" "}
                {locale === "id"
                  ? "di fact_holding_daily_pnl atau ekspor view apa pun ke CSV untuk Power BI / Google Sheets."
                  : "in fact_holding_daily_pnl or export any table from the selector above directly for Power BI Desktop, Tableau, or Google Sheets."}
              </p>
            </div>
          )}

          {/* 7-Tab Underline Navigation (Matches Alder & Roast) */}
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

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* TAB 1: EXECUTIVE OVERVIEW */}
        {tab === "executive" && (
          <>
            {/* 5-Column Editorial KPI Row */}
            <section
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-6 py-4 border-y"
              style={{ borderColor: theme.border }}
            >
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  {t.common.netRevenue}
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                  {localeUsd(netRev)}
                </div>
                <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
                  {localeNum(totalOrders)} {isLogistics ? t.common.shipments : isBanking ? t.common.ledgerTx : t.common.orders} · Avg {localeUsd(aov)}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isBanking ? "Net Operating Inc." : t.common.grossProfit}
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                  {fmtUsd(grossProfit)}
                </div>
                <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
                  {grossMargin.toFixed(1)}% {isBanking ? "net spread margin" : "gross margin"}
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
                  {isBanking
                    ? "Bank NIM / LDR"
                    : isLogistics
                    ? "On-Time SLA Rate"
                    : "Customer Retention"}
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                  {isBanking && extras.bankLatestRatios
                    ? `${extras.bankLatestRatios.nim_pct.toFixed(2)}%`
                    : `${extras.retentionSummary.retentionPct.toFixed(1)}%`}
                </div>
                <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
                  {isBanking && extras.bankLatestRatios
                    ? `LDR ${extras.bankLatestRatios.ldr_pct.toFixed(1)}% · NPL ${extras.bankLatestRatios.npl_ratio_pct.toFixed(2)}%`
                    : isLogistics
                    ? `${extras.retentionSummary.activeCount}/${extras.retentionSummary.totalTracked} on-time`
                    : extras.latestSectorSharePct !== null
                    ? `${extras.retentionSummary.activeCount}/${extras.retentionSummary.totalTracked} healthy · ${extras.latestSectorSharePct.toFixed(1)}% share`
                    : `${extras.retentionSummary.activeCount}/${extras.retentionSummary.totalTracked} healthy`}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isBanking
                    ? "Credit Provisions"
                    : isClothing
                    ? "Returns & Write-Off"
                    : isLogistics
                    ? "Late SLA Breaches"
                    : "Waste & Stockouts"}
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#B5382A]">
                  {isLogistics
                    ? `${extras.retentionSummary.atRiskCount}`
                    : fmtUsd(waste)}
                </div>
                <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
                  {isFnb
                    ? `${extras.walkawaysCount} queue walkaways · Cash ${fmtUsd(brand.cash_balance, 0)}`
                    : `Cash ${fmtUsd(brand.cash_balance, 0)}`}
                </div>
              </div>
            </section>

            {/* Alder-style 30-Day SVG Bar Chart */}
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

              {chartDays.length === 0 ? (
                <div className="py-10 text-center text-sm" style={{ color: theme.muted }}>
                  Advance at least 1 day in{" "}
                  <Link href={`/brands/${brand.slug}/ops`} className="underline">
                    Operations
                  </Link>{" "}
                  to populate revenue &amp; profit trajectory.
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
                              fill="#8C7A6B"
                              fontFamily="monospace"
                            >
                              ${Math.round(maxChartVal * f)}
                            </text>
                          </g>
                        );
                      })}
                      <line
                        x1={48}
                        x2={785}
                        y1={175}
                        y2={175}
                        stroke={theme.muted}
                        strokeWidth={1}
                      />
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
              )}
            </section>

            {/* 4-Card Emergent Business Diagnostics Grid (Tailored per Sector) */}
            <section className="bg-white border p-6" style={{ borderColor: theme.border }}>
              <div className="flex items-center gap-2 mb-4">
                <Lightbulb className="h-4 w-4" style={{ color: theme.accent }} />
                <h2 className="font-serif text-xl">
                  Emergent Business Diagnostics (Live from SQL)
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div
                  className="p-4 border"
                  style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}
                >
                  <div className="font-mono uppercase font-semibold">
                    1. Operating Leverage Trajectory
                  </div>
                  <p className="mt-1.5 leading-relaxed" style={{ color: theme.muted }}>
                    First {earlyDays.length || 0} days averaged{" "}
                    <strong className="font-mono" style={{ color: theme.ink }}>
                      {fmtUsd(earlyAvgNp)}/day
                    </strong>{" "}
                    net profit; the latest {lateDays.length || 0} days averaged{" "}
                    <strong
                      className={`font-mono ${
                        lateAvgNp >= 0 ? "text-[#235E45]" : "text-[#B5382A]"
                      }`}
                    >
                      {fmtUsd(lateAvgNp)}/day
                    </strong>{" "}
                    across {pnlHistory.length} simulated days.
                  </p>
                </div>

                <div
                  className="p-4 border"
                  style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}
                >
                  <div className="font-mono uppercase font-semibold">
                    {isBanking
                      ? "2. Credit NPL Concentration Driver"
                      : isLogistics
                      ? "2. SLA Bottleneck Sender"
                      : isClothing
                      ? "2. Primary Apparel Return Driver"
                      : "2. Primary Spoilage Cost Driver"}
                  </div>
                  <p className="mt-1.5 leading-relaxed" style={{ color: theme.muted }}>
                    {isBanking ? (
                      subprimeCohort || primeCohort ? (
                        <>
                          <strong>Subprime</strong> carries{" "}
                          <strong className="font-mono text-[#B5382A]">
                            {subprimeCohort?.npl_ratio_pct.toFixed(2) ?? "0.00"}% NPL
                          </strong>{" "}
                          ({subprimeCohort?.npl_count ?? 0} non-performing loans) vs.{" "}
                          <strong className="font-mono text-[#235E45]">
                            {primeCohort?.npl_ratio_pct.toFixed(2) ?? "0.00"}% NPL
                          </strong>{" "}
                          on Prime SME borrowers.
                        </>
                      ) : (
                        "Underwriting cohorts healthy."
                      )
                    ) : isLogistics ? (
                      worstSender ? (
                        <>
                          <strong>{worstSender.sender_slug}</strong> averaged{" "}
                          <strong className="font-mono text-[#B5382A]">
                            {worstSender.avg_on_time_pct.toFixed(1)}%
                          </strong>{" "}
                          on-time ({worstSender.late_parcels} late parcels). Adding drivers protects group CSAT.
                        </>
                      ) : (
                        "No courier dispatches recorded yet."
                      )
                    ) : isClothing ? (
                      topReturnReason ? (
                        <>
                          <strong>{formatLabel(topReturnReason.reason)}</strong> caused{" "}
                          <strong className="font-mono text-[#B5382A]">
                            {topReturnReason.return_count} returns
                          </strong>{" "}
                          ({fmtUsd(topReturnReason.refund_total)} refunded,{" "}
                          {fmtUsd(topReturnReason.write_off_total)} write-off).
                        </>
                      ) : (
                        "No clothing returns recorded yet."
                      )
                    ) : topWaste ? (
                      <>
                        <strong>{topWaste.name}</strong> generated highest spoilage at{" "}
                        <strong className="font-mono text-[#B5382A]">
                          {fmtUsd(topWaste.spoiled_cost)}
                        </strong>{" "}
                        ({fmtNum(topWaste.spoiled_qty, 1)} {topWaste.unit} spoiled,{" "}
                        {topWaste.spoilage_rate_pct.toFixed(1)}% rate).
                      </>
                    ) : (
                      "No FIFO spoilage waste recorded yet."
                    )}
                  </p>
                </div>

                <div
                  className="p-4 border"
                  style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}
                >
                  <div className="font-mono uppercase font-semibold">
                    {isBanking
                      ? "3. Acquiring Fee & Interest Mix"
                      : isLogistics
                      ? "3. Inter-Company vs. 3PL Revenue Split"
                      : "3. Highest Contribution Margin Product"}
                  </div>
                  <p className="mt-1.5 leading-relaxed" style={{ color: theme.muted }}>
                    {isBanking ? (
                      <>
                        Fee income contributed{" "}
                        <strong className="font-mono text-[#235E45]">
                          {extras.bankLatestRatios?.fee_income_share_pct.toFixed(1) ?? "0.0"}%
                        </strong>{" "}
                        of bank revenue (Group MDR{" "}
                        <strong className="font-mono">
                          {fmtUsd(extras.bankFeeMetrics.mdr_income)}
                        </strong>{" "}
                        vs. Loan Interest{" "}
                        <strong className="font-mono">
                          {fmtUsd(extras.bankFeeMetrics.loan_interest)}
                        </strong>
                        ).
                      </>
                    ) : isLogistics ? (
                      <>
                        Top shipper volume:{" "}
                        <strong>
                          {extras.logisticsBreakdown[0]?.sender_slug ?? "N/A"}
                        </strong>{" "}
                        with{" "}
                        <strong className="font-mono">
                          {extras.logisticsBreakdown[0]?.total_parcels ?? 0} parcels
                        </strong>{" "}
                        ({extras.logisticsBreakdown[0]?.avg_on_time_pct.toFixed(1) ?? "100.0"}% SLA).
                      </>
                    ) : topProd ? (
                      <>
                        <strong>{topProd.name}</strong> leads gross contribution at{" "}
                        <strong className="font-mono text-[#235E45]">
                          {fmtUsd(topProd.gross_sales - topProd.cogs)}
                        </strong>{" "}
                        across {fmtNum(topProd.units_sold)} units sold.
                      </>
                    ) : (
                      "No SKU sales recorded yet."
                    )}
                  </p>
                </div>

                <div
                  className="p-4 border"
                  style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}
                >
                  <div className="font-mono uppercase font-semibold">
                    {isBanking
                      ? "4. Automated Credit Gate Efficiency"
                      : isLogistics
                      ? "4. Fleet Utilization & Driver Headroom"
                      : "4. Commercial Promo & Marketing Leverage"}
                  </div>
                  <p className="mt-1.5 leading-relaxed" style={{ color: theme.muted }}>
                    {isBanking ? (
                      <>
                        Tracked{" "}
                        <strong>
                          {extras.underwritingFunnel.reduce((s, r) => s + r.applied, 0)} SME credit applications
                        </strong>{" "}
                        with{" "}
                        <strong className="font-mono">
                          {extras.underwritingFunnel.reduce((s, r) => s + r.approved, 0)} approved
                        </strong>{" "}
                        under automated DSCR, LTV &amp; score policy.
                      </>
                    ) : isLogistics && extras.fleetHistory[0] ? (
                      <>
                        Latest capacity:{" "}
                        <strong className="font-mono">
                          {extras.fleetHistory[0].total_dispatched}/
                          {extras.fleetHistory[0].max_deliveries_per_day}
                        </strong>{" "}
                        parcels ({extras.fleetHistory[0].active_drivers} active drivers).
                      </>
                    ) : (
                      <>
                        Current setup: price{" "}
                        <strong className="font-mono">×{params.price_multiplier.toFixed(2)}</strong>,
                        promo <strong className="font-mono">{params.promo_discount_pct}%</strong>,
                        ad budget <strong className="font-mono">{fmtUsd(params.daily_marketing_budget)}/d</strong>.{" "}
                        <Link href={`/brands/${brand.slug}/decisions`} className="underline">
                          Inspect Decisions →
                        </Link>
                      </>
                    )}
                  </p>
                </div>
              </div>
            </section>
          </>
        )}

        {/* TAB 2: SALES / DISPATCH VOLUME / REVENUE STREAMS */}
        {tab === "sales" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section
                className="lg:col-span-8 bg-white border p-6"
                style={{ borderColor: theme.border }}
              >
                {isBanking ? (
                  <>
                    <div className="mb-4">
                      <h2 className="font-serif text-xl">
                        Banking Revenue &amp; Expense Streams
                      </h2>
                      <p className="text-xs" style={{ color: theme.muted }}>
                        Cumulative cashflows across Group MDR, SME Loan Interest, Origination, &amp; Provisions
                      </p>
                    </div>
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                          <th className="py-2">Transaction Stream</th>
                          <th className="py-2 text-right">Count</th>
                          <th className="py-2 text-right">Cumulative Volume</th>
                        </tr>
                      </thead>
                      <tbody>
                        {extras.channelBreakdown.map((c) => (
                          <tr key={c.channel} className="border-b" style={{ borderColor: theme.headerBg }}>
                            <td className="py-2.5 font-mono uppercase">{formatLabel(c.channel)}</td>
                            <td className="py-2.5 text-right font-mono tabular-nums">{c.orders_count}</td>
                            <td className="py-2.5 text-right font-mono tabular-nums font-semibold">
                              {fmtUsd(c.revenue)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                      <div>
                        <h2 className="font-serif text-xl">
                          {isLogistics
                            ? "Hourly Dispatch Curve (Weekday vs. Weekend)"
                            : "Hourly Demand Curve (Weekday vs. Weekend)"}
                        </h2>
                        <p className="text-xs" style={{ color: theme.muted }}>
                          Activity by hour of day ({hours[0]}:00 – {hours[hours.length - 1]}:00)
                        </p>
                      </div>
                      <div className="flex items-center gap-4 text-xs font-mono">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 bg-[#1C1714]" /> Weekday
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5" style={{ backgroundColor: theme.accent }} /> Weekend
                        </span>
                      </div>
                    </div>
                    <svg viewBox="0 0 720 210" className="w-full h-52">
                      <line x1={40} x2={705} y1={180} y2={180} stroke={theme.muted} />
                      {hours.map((hr, i) => {
                        const wk = hourlyMap.get(`${hr}_Weekday`) ?? 0;
                        const we = hourlyMap.get(`${hr}_Weekend`) ?? 0;
                        const slot = (705 - 50) / Math.max(1, hours.length);
                        const bw = Math.max(5, slot * 0.34);
                        const x0 = 50 + i * slot + (slot - bw * 2 - 2) / 2;
                        const h1 = (wk / maxHourlyOrders) * 155;
                        const h2 = (we / maxHourlyOrders) * 155;
                        return (
                          <g key={hr}>
                            <rect
                              x={x0}
                              y={180 - h1}
                              width={bw}
                              height={Math.max(1, h1)}
                              fill="#1C1714"
                            >
                              <title>{`${hr}:00 Weekday: ${wk}`}</title>
                            </rect>
                            <rect
                              x={x0 + bw + 2}
                              y={180 - h2}
                              width={bw}
                              height={Math.max(1, h2)}
                              fill={theme.accent}
                            >
                              <title>{`${hr}:00 Weekend: ${we}`}</title>
                            </rect>
                            <text
                              x={x0 + bw}
                              y={196}
                              textAnchor="middle"
                              fontSize="10"
                              fill="#5C4B3E"
                              fontFamily="monospace"
                            >
                              {hr}h
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </>
                )}
              </section>

              <section
                className="lg:col-span-4 bg-white border overflow-x-auto"
                style={{ borderColor: theme.border }}
              >
                <div
                  className="px-5 py-3.5 border-b font-serif text-lg"
                  style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                >
                  Weekday vs. Weekend
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                      <th className="py-2.5 px-4">Type</th>
                      <th className="py-2.5 px-3 text-right">Vol</th>
                      <th className="py-2.5 px-3 text-right">Rev</th>
                      <th className="py-2.5 px-4 text-right">Avg</th>
                    </tr>
                  </thead>
                  <tbody>
                    {extras.dayTypeSummary.map((d) => (
                      <tr key={d.dayType} className="border-b" style={{ borderColor: theme.headerBg }}>
                        <td className="py-3 px-4 font-medium">{d.dayType}</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">{d.orders}</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">{fmtUsd(d.rev, 0)}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{fmtUsd(d.aov)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div
                  className="px-5 py-3 border-y font-serif text-lg"
                  style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                >
                  {isLogistics || isBanking ? "Channel Breakdown" : "Revenue by Category"}
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                      <th className="py-2 px-4">{isLogistics || isBanking ? "Channel" : "Category"}</th>
                      <th className="py-2 px-3 text-right">Vol</th>
                      <th className="py-2 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(isLogistics || isBanking
                      ? extras.channelBreakdown.map((c) => ({
                          name: formatLabel(c.channel),
                          units: c.orders_count,
                          rev: c.revenue,
                        }))
                      : extras.categoryBreakdown.map((c) => ({
                          name: formatLabel(c.category),
                          units: c.units,
                          rev: c.net_rev,
                        }))
                    ).map((row) => (
                      <tr key={row.name} className="border-b" style={{ borderColor: theme.headerBg }}>
                        <td className="py-2.5 px-4 font-medium">{row.name}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{row.units}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                          {fmtUsd(row.rev)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </div>

            <section
              className="bg-white border overflow-x-auto"
              style={{ borderColor: theme.border }}
            >
              <div
                className="px-5 py-3.5 border-b font-serif text-lg"
                style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
              >
                Daily Revenue &amp; Volume Ledger (Recent 20 Days)
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2.5 px-4">Day</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3 text-right">Volume</th>
                    <th className="py-2.5 px-3 text-right">Gross Rev</th>
                    <th className="py-2.5 px-3 text-right">Discounts</th>
                    <th className="py-2.5 px-3 text-right">Net Rev</th>
                    <th className="py-2.5 px-4 text-right">Avg Ticket</th>
                  </tr>
                </thead>
                <tbody>
                  {[...pnlHistory].reverse().slice(0, 20).map((d) => (
                    <tr key={d.sim_day} className="border-b" style={{ borderColor: theme.headerBg }}>
                      <td className="py-2 px-4 font-mono">D{String(d.sim_day).padStart(3, "0")}</td>
                      <td className="py-2 px-3 font-mono" style={{ color: theme.muted }}>{d.sim_date}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{d.orders_count}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{fmtUsd(d.gross_revenue)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums" style={{ color: theme.accent }}>
                        {fmtUsd(d.discounts)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-medium">
                        {fmtUsd(d.net_revenue)}
                      </td>
                      <td className="py-2 px-4 text-right font-mono tabular-nums">
                        {fmtUsd(d.orders_count > 0 ? d.net_revenue / d.orders_count : 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        )}

        {/* TAB 3: CUSTOMERS & COHORTS / SENDER ACCOUNTS / BORROWERS & RISK */}
        {tab === "customers" && (
          <div className="space-y-6">
            {isBanking ? (
              <section
                className="bg-white border overflow-x-auto p-5"
                style={{ borderColor: theme.border }}
              >
                <div className="mb-3">
                  <h2 className="font-serif text-xl">
                    SME Credit Underwriting Funnel by Risk Tier
                  </h2>
                  <p className="text-xs" style={{ color: theme.muted }}>
                    Approval rate, credit score, DSCR, and collateral LTV spread across Prime, Standard &amp; Subprime tiers.
                  </p>
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                      <th className="py-2.5 px-3">Risk Tier</th>
                      <th className="py-2.5 px-3 text-right">Applied</th>
                      <th className="py-2.5 px-3 text-right">Approved</th>
                      <th className="py-2.5 px-3 text-right">Rejected</th>
                      <th className="py-2.5 px-3 text-right">Approval %</th>
                      <th className="py-2.5 px-3 text-right">Avg Score</th>
                      <th className="py-2.5 px-3 text-right">Avg DSCR</th>
                      <th className="py-2.5 px-3 text-right">Avg LTV</th>
                      <th className="py-2.5 px-3 text-right">Requested</th>
                    </tr>
                  </thead>
                  <tbody>
                    {extras.underwritingFunnel.map((u) => (
                      <tr key={u.risk_tier} className="border-b" style={{ borderColor: theme.headerBg }}>
                        <td className="py-2.5 px-3 font-medium">{u.risk_tier}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{u.applied}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#235E45]">{u.approved}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#B5382A]">{u.rejected}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">{u.approval_pct.toFixed(1)}%</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{u.avg_score}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{u.avg_dscr.toFixed(2)}x</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{u.avg_ltv.toFixed(1)}%</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmtUsd(u.requested_total, 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ) : (
              <section
                className="bg-white border overflow-x-auto p-5"
                style={{ borderColor: theme.border }}
              >
                <div className="mb-3">
                  <h2 className="font-serif text-xl">
                    {isLogistics
                      ? "Weekly Repeat Shipper Retention Matrix"
                      : "Weekly Acquisition Cohort Retention Matrix"}
                  </h2>
                  <p className="text-xs" style={{ color: theme.muted }}>
                    Percentage of each weekly cohort active in subsequent simulation weeks.
                  </p>
                </div>
                {cohortWeeks.length === 0 ? (
                  <p className="text-xs font-mono" style={{ color: theme.muted }}>
                    Advance more days to populate weekly retention cohorts.
                  </p>
                ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                        <th className="py-2.5 px-3">Cohort</th>
                        <th className="py-2.5 px-3 text-right">Size</th>
                        {Array.from({ length: maxOffset + 1 }, (_, w) => (
                          <th key={w} className="py-2.5 px-3 text-center">
                            Wk +{w}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {cohortWeeks.map((cw) => {
                        const rows = extras.cohortRetention.filter(
                          (r) => r.cohort_week === cw
                        );
                        const size = rows[0]?.cohort_size ?? 0;
                        return (
                          <tr key={cw} className="border-b" style={{ borderColor: theme.headerBg }}>
                            <td className="py-2.5 px-3 font-mono font-medium">Week {cw}</td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">{size}</td>
                            {Array.from({ length: maxOffset + 1 }, (_, w) => {
                              const cell = rows.find((r) => r.week_offset === w);
                              if (!cell) {
                                return (
                                  <td key={w} className="py-2.5 px-3 text-center font-mono text-[#8C7A6B]">
                                    —
                                  </td>
                                );
                              }
                              const pct = cell.retention_rate_pct;
                              const bgOpacity = Math.min(0.85, Math.max(0.08, pct / 100));
                              return (
                                <td
                                  key={w}
                                  className="py-2.5 px-3 text-center font-mono tabular-nums border border-[#F7F4EE]"
                                  style={{
                                    backgroundColor: `rgba(35, 94, 69, ${bgOpacity})`,
                                    color: bgOpacity > 0.45 ? "#FFFFFF" : "#1C1714",
                                  }}
                                  title={`${cell.active_customers}/${size} active · ${fmtUsd(cell.cohort_revenue)}`}
                                >
                                  {pct.toFixed(0)}%
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </section>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section
                className="lg:col-span-7 bg-white border overflow-x-auto"
                style={{ borderColor: theme.border }}
              >
                <div
                  className="px-5 py-3.5 border-b font-serif text-lg"
                  style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                >
                  {isBanking
                    ? "Borrower Risk Cohort Performance"
                    : isLogistics
                    ? "Sender Account Volume & SLA Health"
                    : "Customer Segment LTV & Churn Risk"}
                </div>
                {isBanking ? (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                        <th className="py-2.5 px-4">Tier</th>
                        <th className="py-2.5 px-3 text-right">Loans</th>
                        <th className="py-2.5 px-3 text-right">Outstanding</th>
                        <th className="py-2.5 px-3 text-right">NPL Ratio</th>
                        <th className="py-2.5 px-4 text-right">Recovered</th>
                      </tr>
                    </thead>
                    <tbody>
                      {extras.bankCohorts.map((c) => (
                        <tr key={c.risk_tier} className="border-b" style={{ borderColor: theme.headerBg }}>
                          <td className="py-2.5 px-4 font-medium">{c.risk_tier}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{c.loan_count}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmtUsd(c.total_outstanding, 0)}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#B5382A]">
                            {c.npl_ratio_pct.toFixed(2)}%
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#235E45]">
                            {fmtUsd(c.total_recovered)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : isLogistics ? (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                        <th className="py-2.5 px-4">Sender</th>
                        <th className="py-2.5 px-3 text-right">Parcels</th>
                        <th className="py-2.5 px-3 text-right">Late</th>
                        <th className="py-2.5 px-3 text-right">On-Time %</th>
                        <th className="py-2.5 px-4 text-right">Sender CSAT</th>
                      </tr>
                    </thead>
                    <tbody>
                      {extras.logisticsBreakdown.map((l) => (
                        <tr key={l.sender_slug} className="border-b" style={{ borderColor: theme.headerBg }}>
                          <td className="py-2.5 px-4 font-mono">{l.sender_slug}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{l.total_parcels}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#B5382A]">{l.late_parcels}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">{l.avg_on_time_pct.toFixed(1)}%</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {l.avg_csat ? `${l.avg_csat.toFixed(2)}★` : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                        <th className="py-2.5 px-4">Segment</th>
                        <th className="py-2.5 px-3 text-right">Pool</th>
                        <th className="py-2.5 px-3 text-right">At Risk</th>
                        <th className="py-2.5 px-3 text-right">Avg Orders</th>
                        <th className="py-2.5 px-3 text-right">Avg LTV</th>
                        <th className="py-2.5 px-4 text-right">Total Rev</th>
                      </tr>
                    </thead>
                    <tbody>
                      {extras.segmentLtv.map((st) => (
                        <tr key={st.segment} className="border-b" style={{ borderColor: theme.headerBg }}>
                          <td className="py-2.5 px-4 font-medium">{formatLabel(st.segment)}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{st.agents}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#B5382A]">{st.at_risk}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{st.avg_orders.toFixed(1)}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmtUsd(st.avg_ltv)}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                            {fmtUsd(st.total_rev)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>

              <section
                className="lg:col-span-5 bg-white border p-5"
                style={{ borderColor: theme.border }}
              >
                <h2 className="font-serif text-lg mb-4">
                  {isBanking
                    ? "Loan Portfolio Status Distribution"
                    : isLogistics
                    ? "Delivery Latency Distribution"
                    : "Purchase Frequency Distribution"}
                </h2>
                <div className="space-y-3">
                  {extras.frequencyBuckets.map((b) => {
                    const pct =
                      totalFreqCount > 0 ? (b.count / totalFreqCount) * 100 : 0;
                    const barW = (b.count / maxFreqCount) * 100;
                    return (
                      <div key={b.label} className="text-xs">
                        <div className="flex justify-between font-mono mb-1">
                          <span>{formatLabel(b.label)}</span>
                          <span>
                            {b.count} ({pct.toFixed(0)}%)
                          </span>
                        </div>
                        <div className="h-2.5" style={{ backgroundColor: theme.headerBg }}>
                          <div
                            className="h-full"
                            style={{ width: `${barW}%`, backgroundColor: theme.ink }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          </div>
        )}

        {/* TAB 4: PRODUCTS / PRODUCTS & SIZES / SENDER SLA / CREDIT BOOK */}
        {tab === "products" && (
          <div className="space-y-6">
            {isBanking ? (
              <section
                className="bg-white border overflow-x-auto"
                style={{ borderColor: theme.border }}
              >
                <div
                  className="px-5 py-3.5 border-b font-serif text-lg"
                  style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                >
                  Individual Credit Lifecycle Book (v_bank_credit_lifecycle)
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                      <th className="py-3 px-4">Loan Code</th>
                      <th className="py-3 px-3">Borrower</th>
                      <th className="py-3 px-3">Tier</th>
                      <th className="py-3 px-3 text-right">Principal</th>
                      <th className="py-3 px-3 text-right">Outstanding</th>
                      <th className="py-3 px-3 text-right">APY</th>
                      <th className="py-3 px-3 text-right">DPD</th>
                      <th className="py-3 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {extras.bankLoanBook.map((l) => (
                      <tr key={l.loan_code} className="border-b" style={{ borderColor: theme.headerBg }}>
                        <td className="py-2.5 px-4 font-mono font-semibold">{l.loan_code}</td>
                        <td className="py-2.5 px-3">{l.borrower_name}</td>
                        <td className="py-2.5 px-3 font-mono">{l.risk_tier}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmtUsd(l.principal, 0)}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmtUsd(l.outstanding_balance, 0)}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{l.apy_pct.toFixed(2)}%</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{l.days_past_due}d</td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono uppercase font-semibold ${
                            l.status === "active" ? "text-[#235E45]" : "text-[#B5382A]"
                          }`}
                        >
                          {l.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ) : isLogistics ? (
              <section
                className="bg-white border overflow-x-auto"
                style={{ borderColor: theme.border }}
              >
                <div
                  className="px-5 py-3.5 border-b font-serif text-lg"
                  style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                >
                  Courier SLA Performance by Sender Subsidiary &amp; 3PL
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                      <th className="py-3 px-4">Sender</th>
                      <th className="py-3 px-3 text-right">Total Parcels</th>
                      <th className="py-3 px-3 text-right">Late Breaches</th>
                      <th className="py-3 px-3 text-right">Avg On-Time %</th>
                      <th className="py-3 px-4 text-right">Avg Sender CSAT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {extras.logisticsBreakdown.map((l) => (
                      <tr key={l.sender_slug} className="border-b" style={{ borderColor: theme.headerBg }}>
                        <td className="py-2.5 px-4 font-mono font-medium">{l.sender_slug}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{l.total_parcels}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#B5382A]">{l.late_parcels}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                          {l.avg_on_time_pct.toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {l.avg_csat ? `${l.avg_csat.toFixed(2)}★` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ) : (
              <>
                <section
                  className="bg-white border overflow-x-auto"
                  style={{ borderColor: theme.border }}
                >
                  <div
                    className="px-5 py-3.5 border-b font-serif text-lg"
                    style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                  >
                    Product Contribution Margin &amp; Profitability Ranking
                  </div>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                        <th className="py-3 px-4">SKU</th>
                        <th className="py-3 px-3">Product</th>
                        <th className="py-3 px-3">Category</th>
                        <th className="py-3 px-3 text-right">Units Sold</th>
                        <th className="py-3 px-3 text-right">Gross Sales</th>
                        <th className="py-3 px-3 text-right">Total COGS</th>
                        <th className="py-3 px-3 text-right">Contribution Profit</th>
                        <th className="py-3 px-4 text-right">Realized Margin</th>
                      </tr>
                    </thead>
                    <tbody>
                      {extras.productBreakdown.map((p) => {
                        const gp = p.gross_sales - p.cogs;
                        const margin = p.gross_sales > 0 ? (gp / p.gross_sales) * 100 : 0;
                        return (
                          <tr key={p.sku} className="border-b" style={{ borderColor: theme.headerBg }}>
                            <td className="py-2.5 px-4 font-mono" style={{ color: theme.muted }}>{p.sku}</td>
                            <td className="py-2.5 px-3 font-medium">{p.name}</td>
                            <td className="py-2.5 px-3" style={{ color: theme.muted }}>{formatLabel(p.category)}</td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">{fmtNum(p.units_sold)}</td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmtUsd(p.gross_sales)}</td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums" style={{ color: theme.muted }}>{fmtUsd(p.cogs)}</td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#235E45]">
                              {fmtUsd(gp)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums">{margin.toFixed(1)}%</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </section>

                {isClothing && extras.clothingSizeRows.length > 0 && (
                  <section
                    className="bg-white border overflow-x-auto"
                    style={{ borderColor: theme.border }}
                  >
                    <div
                      className="px-5 py-3.5 border-b font-serif text-lg"
                      style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                    >
                      Apparel Size Matrix (S / M / L / XL Stock &amp; Return Rates)
                    </div>
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                          <th className="py-2.5 px-4">Product</th>
                          <th className="py-2.5 px-3">Size / Color</th>
                          <th className="py-2.5 px-3 text-right">On Hand</th>
                          <th className="py-2.5 px-3 text-right">Sold</th>
                          <th className="py-2.5 px-3 text-right">Returns</th>
                          <th className="py-2.5 px-4 text-right">Return Rate</th>
                        </tr>
                      </thead>
                      <tbody>
                        {extras.clothingSizeRows.map((v, idx) => (
                          <tr key={`${v.product_sku}-${v.size_label}-${idx}`} className="border-b" style={{ borderColor: theme.headerBg }}>
                            <td className="py-2 px-4 font-medium">{v.product_name}</td>
                            <td className="py-2 px-3 font-mono">{v.size_label} · {v.color_name}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">{v.qty_on_hand}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">{v.units_sold}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-[#B5382A]">{v.return_count}</td>
                            <td className="py-2 px-4 text-right font-mono tabular-nums">{v.return_rate_pct.toFixed(1)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB 5: INVENTORY & SUPPLY / STOCK & RETURNS / FLEET / UNDERWRITING */}
        {tab === "inventory" && (
          <div className="space-y-6">
            {isFnb && (
              <section
                className="bg-white border overflow-x-auto"
                style={{ borderColor: theme.border }}
              >
                <div
                  className="px-5 py-3.5 border-b font-serif text-lg"
                  style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                >
                  FIFO Ingredient Inventory, Consumption &amp; Spoilage Breakdown
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                      <th className="py-2.5 px-4">Code</th>
                      <th className="py-2.5 px-3">Ingredient</th>
                      <th className="py-2.5 px-3 text-right">Shelf Life</th>
                      <th className="py-2.5 px-3 text-right">On Hand / Par</th>
                      <th className="py-2.5 px-3 text-right">Received</th>
                      <th className="py-2.5 px-3 text-right">Spoiled Qty</th>
                      <th className="py-2.5 px-3 text-right">Waste Cost</th>
                      <th className="py-2.5 px-4 text-right">Spoilage Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {extras.fnbWasteRows.map((ing) => (
                      <tr key={ing.code} className="border-b" style={{ borderColor: theme.headerBg }}>
                        <td className="py-2.5 px-4 font-mono" style={{ color: theme.muted }}>{ing.code}</td>
                        <td className="py-2.5 px-3 font-medium">{ing.name}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{ing.shelf_life_days}d</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {fmtNum(ing.qty_on_hand, 1)} / {fmtNum(ing.par_level, 0)} {ing.unit}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {fmtNum(ing.total_received_qty, 1)} {ing.unit}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#B5382A]">
                          {fmtNum(ing.spoiled_qty, 1)} {ing.unit}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#B5382A]">
                          {fmtUsd(ing.spoiled_cost)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {ing.spoilage_rate_pct.toFixed(2)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {isFnb && extras.supplierReliability.length > 0 && (
              <section
                className="bg-white border overflow-x-auto"
                style={{ borderColor: theme.border }}
              >
                <div
                  className="px-5 py-3.5 border-b font-serif text-lg"
                  style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                >
                  {isId
                    ? "Keandalan Pemasok & Kinerja Pengadaan (PO)"
                    : "Supplier Reliability & Procurement Performance (POs)"}
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                      <th className="py-2.5 px-4">{isId ? "Kode" : "Code"}</th>
                      <th className="py-2.5 px-3">{isId ? "Pemasok" : "Supplier"}</th>
                      <th className="py-2.5 px-3">{isId ? "Kategori" : "Category"}</th>
                      <th className="py-2.5 px-3 text-right">{isId ? "Lead Time" : "Lead Time"}</th>
                      <th className="py-2.5 px-3 text-right">PO</th>
                      <th className="py-2.5 px-3 text-right">{isId ? "Tepat Waktu" : "On-Time %"}</th>
                      <th className="py-2.5 px-3 text-right">{isId ? "Fill Rate" : "Fill Rate %"}</th>
                      <th className="py-2.5 px-3 text-right">{isId ? "Rata Delay" : "Avg Delay"}</th>
                      <th className="py-2.5 px-4 text-right">{isId ? "Total Belanja" : "Spend"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {extras.supplierReliability.map((s) => (
                      <tr key={s.supplier_code} className="border-b" style={{ borderColor: theme.headerBg }}>
                        <td className="py-2.5 px-4 font-mono" style={{ color: theme.muted }}>{s.supplier_code}</td>
                        <td className="py-2.5 px-3 font-medium">{s.supplier_name}</td>
                        <td className="py-2.5 px-3" style={{ color: theme.muted }}>{s.category}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{s.lead_time_days}d</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{s.po_count}</td>
                        <td className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${s.actual_on_time_pct >= 93 ? "text-[#235E45]" : "text-[#B5382A]"}`}>
                          {s.actual_on_time_pct.toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{s.avg_fill_rate_pct.toFixed(1)}%</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{s.avg_delay_days.toFixed(2)}d</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">{fmtUsd(s.total_procurement_spend)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {isClothing && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <section
                  className="lg:col-span-6 bg-white border overflow-x-auto"
                  style={{ borderColor: theme.border }}
                >
                  <div
                    className="px-5 py-3.5 border-b font-serif text-lg"
                    style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                  >
                    Size Pool Summary (S / M / L / XL)
                  </div>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                        <th className="py-2.5 px-4">Size</th>
                        <th className="py-2.5 px-3 text-right">Stock On Hand</th>
                        <th className="py-2.5 px-3 text-right">Units Sold</th>
                        <th className="py-2.5 px-3 text-right">Returns</th>
                        <th className="py-2.5 px-4 text-right">Write-Off</th>
                      </tr>
                    </thead>
                    <tbody>
                      {clothingSizeSummary.map((sz) => (
                        <tr key={sz.size} className="border-b" style={{ borderColor: theme.headerBg }}>
                          <td className="py-2.5 px-4 font-mono font-semibold">{sz.size}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{sz.qtyOnHand} pcs</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{sz.unitsSold}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#B5382A]">{sz.returns}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#B5382A]">{fmtUsd(sz.writeOff)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>

                <section
                  className="lg:col-span-6 bg-white border overflow-x-auto"
                  style={{ borderColor: theme.border }}
                >
                  <div
                    className="px-5 py-3.5 border-b font-serif text-lg"
                    style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                  >
                    Return Reasons &amp; Disposition
                  </div>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                        <th className="py-2.5 px-4">Reason</th>
                        <th className="py-2.5 px-3 text-right">Count</th>
                        <th className="py-2.5 px-3 text-right">Restocked</th>
                        <th className="py-2.5 px-3 text-right">Refunded</th>
                        <th className="py-2.5 px-4 text-right">Write-Off</th>
                      </tr>
                    </thead>
                    <tbody>
                      {extras.returnReasons.map((r) => (
                        <tr key={r.reason} className="border-b" style={{ borderColor: theme.headerBg }}>
                          <td className="py-2.5 px-4 font-medium">{formatLabel(r.reason)}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{r.return_count}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#235E45]">{r.restocked_count}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmtUsd(r.refund_total)}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#B5382A]">{fmtUsd(r.write_off_total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              </div>
            )}

            {isClothing && (extras.supplierReliability.length > 0 || extras.variantMovements.length > 0) && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <section
                  className="lg:col-span-7 bg-white border overflow-x-auto"
                  style={{ borderColor: theme.border }}
                >
                  <div
                    className="px-5 py-3.5 border-b font-serif text-lg"
                    style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                  >
                    {isId ? "Keandalan Pemasok & Pengadaan" : "Supplier Reliability & Procurement"}
                  </div>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                        <th className="py-2.5 px-4">{isId ? "Kode" : "Code"}</th>
                        <th className="py-2.5 px-3">{isId ? "Pemasok" : "Supplier"}</th>
                        <th className="py-2.5 px-3 text-right">PO</th>
                        <th className="py-2.5 px-3 text-right">{isId ? "Tepat Waktu" : "On-Time"}</th>
                        <th className="py-2.5 px-3 text-right">{isId ? "Fill Rate" : "Fill Rate"}</th>
                        <th className="py-2.5 px-4 text-right">{isId ? "Belanja" : "Spend"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {extras.supplierReliability.map((s) => (
                        <tr key={s.supplier_code} className="border-b" style={{ borderColor: theme.headerBg }}>
                          <td className="py-2.5 px-4 font-mono" style={{ color: theme.muted }}>{s.supplier_code}</td>
                          <td className="py-2.5 px-3 font-medium">
                            {s.supplier_name}
                            <div className="text-[11px]" style={{ color: theme.muted }}>{s.category} ({s.lead_time_days}d)</div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{s.po_count}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#235E45]">{s.actual_on_time_pct.toFixed(1)}%</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{s.avg_fill_rate_pct.toFixed(1)}%</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">{fmtUsd(s.total_procurement_spend)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>

                <section
                  className="lg:col-span-5 bg-white border overflow-x-auto"
                  style={{ borderColor: theme.border }}
                >
                  <div
                    className="px-5 py-3.5 border-b font-serif text-lg"
                    style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                  >
                    {isId ? "Buku Besar Mutasi Stok Varian" : "Variant Stock Movement Ledger"}
                  </div>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                        <th className="py-2.5 px-4">{isId ? "Jenis Mutasi" : "Movement Type"}</th>
                        <th className="py-2.5 px-3 text-right">{isId ? "Entri" : "Events"}</th>
                        <th className="py-2.5 px-3 text-right">{isId ? "Unit" : "Units"}</th>
                        <th className="py-2.5 px-4 text-right">{isId ? "Nilai Biaya" : "Est. Cost Value"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {extras.variantMovements.map((m) => (
                        <tr key={m.movement_type} className="border-b" style={{ borderColor: theme.headerBg }}>
                          <td className="py-2.5 px-4 font-mono font-medium">{formatLabel(m.movement_type)}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmtNum(m.events)}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmtNum(m.total_units)} pcs</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">{fmtUsd(m.total_value)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              </div>
            )}

            {isLogistics && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <section
                  className="lg:col-span-6 bg-white border overflow-x-auto"
                  style={{ borderColor: theme.border }}
                >
                  <div
                    className="px-5 py-3.5 border-b font-serif text-lg"
                    style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                  >
                    Daily Fleet Capacity &amp; SLA Log
                  </div>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                        <th className="py-2.5 px-4">Day</th>
                        <th className="py-2.5 px-3 text-right">Drivers</th>
                        <th className="py-2.5 px-3 text-right">Dispatched / Cap</th>
                        <th className="py-2.5 px-4 text-right">On-Time SLA</th>
                      </tr>
                    </thead>
                    <tbody>
                      {extras.fleetHistory.map((f) => (
                        <tr key={f.sim_day} className="border-b" style={{ borderColor: theme.headerBg }}>
                          <td className="py-2 px-4 font-mono">D{String(f.sim_day).padStart(3, "0")}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">{f.active_drivers}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {f.total_dispatched} / {f.max_deliveries_per_day}
                          </td>
                          <td
                            className={`py-2 px-4 text-right font-mono font-semibold tabular-nums ${
                              f.on_time_rate_pct >= 90 ? "text-[#235E45]" : "text-[#B5382A]"
                            }`}
                          >
                            {f.on_time_rate_pct.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>

                <section
                  className="lg:col-span-6 bg-white border overflow-x-auto"
                  style={{ borderColor: theme.border }}
                >
                  <div
                    className="px-5 py-3.5 border-b font-serif text-lg"
                    style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                  >
                    Route Economics (Fuel, Driver Pay &amp; Avg Delivery Time)
                  </div>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                        <th className="py-2.5 px-4">Day</th>
                        <th className="py-2.5 px-3 text-right">Parcels</th>
                        <th className="py-2.5 px-3 text-right">Fuel Cost</th>
                        <th className="py-2.5 px-3 text-right">Driver Pay</th>
                        <th className="py-2.5 px-4 text-right">Avg Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {extras.routeCostHistory.map((r) => (
                        <tr key={r.sim_day} className="border-b" style={{ borderColor: theme.headerBg }}>
                          <td className="py-2 px-4 font-mono">D{String(r.sim_day).padStart(3, "0")}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">{r.parcels}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">{fmtUsd(r.fuel_cost)}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">{fmtUsd(r.driver_cost)}</td>
                          <td className="py-2 px-4 text-right font-mono tabular-nums">{r.avg_min.toFixed(1)}m</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              </div>
            )}

            {isLogistics && extras.logisticsRoutes.length > 0 && (
              <>
                <section
                  className="bg-white border overflow-x-auto"
                  style={{ borderColor: theme.border }}
                >
                  <div
                    className="px-5 py-3.5 border-b font-serif text-lg"
                    style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                  >
                    {isId ? "Kinerja Zona Rute Pengiriman" : "Delivery Route Zone Performance"}
                  </div>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                        <th className="py-2.5 px-4">{isId ? "Rute" : "Route"}</th>
                        <th className="py-2.5 px-3">{isId ? "Zona" : "Zone"}</th>
                        <th className="py-2.5 px-3 text-right">{isId ? "Jarak" : "Avg Dist"}</th>
                        <th className="py-2.5 px-3 text-right">{isId ? "Kiriman" : "Shipments"}</th>
                        <th className="py-2.5 px-3 text-right">On-Time SLA %</th>
                        <th className="py-2.5 px-3 text-right">{isId ? "Rata Waktu" : "Avg Time"}</th>
                        <th className="py-2.5 px-3 text-right">{isId ? "Pendapatan" : "Revenue"}</th>
                        <th className="py-2.5 px-4 text-right">{isId ? "Margin Rute" : "Route Margin"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {extras.logisticsRoutes.map((rt) => (
                        <tr key={rt.route_code} className="border-b" style={{ borderColor: theme.headerBg }}>
                          <td className="py-2.5 px-4 font-mono font-semibold">{rt.route_code}</td>
                          <td className="py-2.5 px-3 font-medium">{rt.zone_name}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{rt.avg_distance_km.toFixed(1)} km</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmtNum(rt.shipment_count)}</td>
                          <td className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${rt.on_time_rate_pct >= 90 ? "text-[#235E45]" : "text-[#B5382A]"}`}>
                            {rt.on_time_rate_pct.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{rt.avg_actual_min.toFixed(1)}m</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmtUsd(rt.total_shipping_revenue)}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#235E45]">{fmtUsd(rt.route_margin)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <section
                    className="lg:col-span-6 bg-white border overflow-x-auto"
                    style={{ borderColor: theme.border }}
                  >
                    <div
                      className="px-5 py-3.5 border-b font-serif text-lg"
                      style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                    >
                      {isId ? "Kontrak Klien 3PL Eksternal" : "External 3PL Client Contracts"}
                    </div>
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                          <th className="py-2.5 px-4">{isId ? "Kode" : "Code"}</th>
                          <th className="py-2.5 px-3">{isId ? "Klien" : "Client"}</th>
                          <th className="py-2.5 px-3 text-right">{isId ? "Min/Bln" : "Min/Mo"}</th>
                          <th className="py-2.5 px-3 text-right">{isId ? "Tarif" : "Rate"}</th>
                          <th className="py-2.5 px-4 text-right">SLA Target</th>
                        </tr>
                      </thead>
                      <tbody>
                        {extras.logisticsContracts.map((ct) => (
                          <tr key={ct.contract_code} className="border-b" style={{ borderColor: theme.headerBg }}>
                            <td className="py-2 px-4 font-mono">{ct.contract_code}</td>
                            <td className="py-2 px-3 font-medium">
                              {ct.client_name}
                              <div className="text-[11px]" style={{ color: theme.muted }}>{ct.industry}</div>
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">{fmtNum(ct.monthly_min_shipments)}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">{fmtUsd(ct.rate_per_parcel)}</td>
                            <td className="py-2 px-4 text-right font-mono tabular-nums text-[#235E45]">{ct.sla_target_pct.toFixed(1)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>

                  <section
                    className="lg:col-span-6 bg-white border overflow-x-auto"
                    style={{ borderColor: theme.border }}
                  >
                    <div
                      className="px-5 py-3.5 border-b font-serif text-lg"
                      style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                    >
                      {isId ? "Log Perawatan Armada (15 Terbaru)" : "Fleet Maintenance Log (Recent 15)"}
                    </div>
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                          <th className="py-2.5 px-4">{isId ? "Hari" : "Day"}</th>
                          <th className="py-2.5 px-3">{isId ? "Unit" : "Vehicle"}</th>
                          <th className="py-2.5 px-3">{isId ? "Jenis Servis" : "Service Type"}</th>
                          <th className="py-2.5 px-3 text-right">{isId ? "Downtime" : "Downtime"}</th>
                          <th className="py-2.5 px-4 text-right">{isId ? "Biaya" : "Cost"}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {extras.fleetMaintenance.map((fm, idx) => (
                          <tr key={`${fm.sim_day}-${fm.vehicle_code}-${idx}`} className="border-b" style={{ borderColor: theme.headerBg }}>
                            <td className="py-2 px-4 font-mono">D{String(fm.sim_day).padStart(3, "0")}</td>
                            <td className="py-2 px-3 font-mono font-semibold">{fm.vehicle_code}</td>
                            <td className="py-2 px-3">{fm.maintenance_type}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">{fm.downtime_hours.toFixed(1)}h</td>
                            <td className="py-2 px-4 text-right font-mono tabular-nums text-[#B5382A]">{fmtUsd(fm.cost)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>
                </div>
              </>
            )}

            {isBanking && (
              <section
                className="bg-white border overflow-x-auto"
                style={{ borderColor: theme.border }}
              >
                <div
                  className="px-5 py-3.5 border-b font-serif text-lg"
                  style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                >
                  SME Credit Underwriting Decision Log (Recent 25 Applications)
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                      <th className="py-2.5 px-4">App Code</th>
                      <th className="py-2.5 px-3">Day</th>
                      <th className="py-2.5 px-3">Applicant</th>
                      <th className="py-2.5 px-3">Tier · Score</th>
                      <th className="py-2.5 px-3 text-right">DSCR / LTV</th>
                      <th className="py-2.5 px-3 text-right">Requested</th>
                      <th className="py-2.5 px-4 text-right">Decision</th>
                    </tr>
                  </thead>
                  <tbody>
                    {extras.underwritingApps.map((a) => (
                      <tr key={a.application_code} className="border-b" style={{ borderColor: theme.headerBg }}>
                        <td className="py-2 px-4 font-mono">{a.application_code}</td>
                        <td className="py-2 px-3 font-mono">D{a.sim_day}</td>
                        <td className="py-2 px-3 font-medium">{a.applicant_name}</td>
                        <td className="py-2 px-3 font-mono">{a.risk_tier} ({a.credit_score})</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {a.dscr.toFixed(2)}x / {a.collateral_ltv_pct.toFixed(0)}%
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">{fmtUsd(a.requested_amount, 0)}</td>
                        <td
                          className={`py-2 px-4 text-right font-mono uppercase font-semibold ${
                            a.decision === "approved" ? "text-[#235E45]" : "text-[#B5382A]"
                          }`}
                        >
                          {a.decision === "approved"
                            ? "APPROVED"
                            : `REJECTED (${a.rejection_reason ?? "policy"})`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {isBanking && (extras.bankBranches.length > 0 || extras.bankScheduleHealth.length > 0) && (
              <div className="space-y-6">
                <section
                  className="bg-white border overflow-x-auto"
                  style={{ borderColor: theme.border }}
                >
                  <div
                    className="px-5 py-3.5 border-b font-serif text-lg"
                    style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                  >
                    {isId ? "Kinerja Jaringan Cabang Bank" : "Branch Network Performance"}
                  </div>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                        <th className="py-2.5 px-4">{isId ? "Kode" : "Code"}</th>
                        <th className="py-2.5 px-3">{isId ? "Cabang" : "Branch"}</th>
                        <th className="py-2.5 px-3">{isId ? "Distrik" : "District"}</th>
                        <th className="py-2.5 px-3">{isId ? "Manajer" : "Manager"}</th>
                        <th className="py-2.5 px-3 text-right">{isId ? "Rekening" : "Accounts"}</th>
                        <th className="py-2.5 px-3 text-right">{isId ? "Dana Pihak Ke-3" : "Deposits"}</th>
                        <th className="py-2.5 px-3 text-right">{isId ? "Kredit" : "Loans"}</th>
                        <th className="py-2.5 px-3 text-right">{isId ? "Saldo Kredit" : "Loan Balance"}</th>
                        <th className="py-2.5 px-3 text-right">LDR %</th>
                        <th className="py-2.5 px-4 text-right">NPL %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {extras.bankBranches.map((br) => (
                        <tr key={br.branch_code} className="border-b" style={{ borderColor: theme.headerBg }}>
                          <td className="py-2.5 px-4 font-mono font-semibold">{br.branch_code}</td>
                          <td className="py-2.5 px-3 font-medium">{br.branch_name}</td>
                          <td className="py-2.5 px-3" style={{ color: theme.muted }}>{br.district}</td>
                          <td className="py-2.5 px-3">{br.manager_name}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{br.account_count}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmtUsd(br.total_deposits, 0)}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{br.loan_count}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">{fmtUsd(br.total_loan_balance, 0)}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{br.branch_ldr_pct.toFixed(1)}%</td>
                          <td className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${br.branch_npl_pct <= 3 ? "text-[#235E45]" : "text-[#B5382A]"}`}>
                            {br.branch_npl_pct.toFixed(2)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>

                <section
                  className="bg-white border overflow-x-auto"
                  style={{ borderColor: theme.border }}
                >
                  <div
                    className="px-5 py-3.5 border-b font-serif text-lg"
                    style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                  >
                    {isId ? "Kesehatan Jadwal Angsuran Kredit" : "Loan Repayment Schedule Health"}
                  </div>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                        <th className="py-2.5 px-4">{isId ? "Tier Risiko" : "Risk Tier"}</th>
                        <th className="py-2.5 px-3">{isId ? "Status Jadwal" : "Status"}</th>
                        <th className="py-2.5 px-3 text-right">{isId ? "Angsuran" : "Installments"}</th>
                        <th className="py-2.5 px-3 text-right">{isId ? "Pokok Terjadwal" : "Sched. Principal"}</th>
                        <th className="py-2.5 px-3 text-right">{isId ? "Bunga Terjadwal" : "Sched. Interest"}</th>
                        <th className="py-2.5 px-3 text-right">{isId ? "Terbayar" : "Paid Amount"}</th>
                        <th className="py-2.5 px-4 text-right">{isId ? "Rasio Koleksi" : "Collection %"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {extras.bankScheduleHealth.map((sc, idx) => (
                        <tr key={`${sc.risk_tier}-${sc.schedule_status}-${idx}`} className="border-b" style={{ borderColor: theme.headerBg }}>
                          <td className="py-2 px-4 font-mono font-semibold">{sc.risk_tier}</td>
                          <td className="py-2 px-3 font-mono uppercase">{formatLabel(sc.schedule_status)}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">{fmtNum(sc.installment_count)}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">{fmtUsd(sc.total_scheduled_principal, 0)}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">{fmtUsd(sc.total_scheduled_interest, 0)}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">{fmtUsd(sc.total_paid_amount, 0)}</td>
                          <td className={`py-2 px-4 text-right font-mono tabular-nums font-semibold ${sc.collection_rate_pct >= 80 ? "text-[#235E45]" : "text-[#B5382A]"}`}>
                            {sc.collection_rate_pct.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              </div>
            )}
          </div>
        )}

        {/* TAB 6: MARKETING ROI / 3PL GROWTH / ACQUIRING & FEES */}
        {tab === "marketing" && (
          <div className="space-y-6">
            <section
              className="grid grid-cols-2 md:grid-cols-4 gap-6 py-4 border-y"
              style={{ borderColor: theme.border }}
            >
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isBanking ? "Group MDR Income" : isLogistics ? "Shipping Revenue" : "Promo Discounts"}
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums" style={{ color: theme.accent }}>
                  {isBanking ? fmtUsd(extras.bankFeeMetrics.mdr_income) : isLogistics ? fmtUsd(netRev) : fmtUsd(discounts)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isBanking ? "Origination Fees" : "Marketing Ad Spend"}
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                  {isBanking ? fmtUsd(extras.bankFeeMetrics.origination_fees) : fmtUsd(marketingSpend)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isBanking ? "Net Interest (Loan − Dep)" : "Active Price Lever"}
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#235E45]">
                  {isBanking
                    ? fmtUsd(extras.bankFeeMetrics.loan_interest - extras.bankFeeMetrics.deposit_interest)
                    : `×${params.price_multiplier.toFixed(2)} (${params.promo_discount_pct}% off)`}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isBanking ? "Recoveries / Provisions" : "Discount % of Gross"}
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                  {isBanking
                    ? `${fmtUsd(extras.bankFeeMetrics.recoveries, 0)} / ${fmtUsd(extras.bankFeeMetrics.provisions, 0)}`
                    : `${(grossRev > 0 ? (discounts / grossRev) * 100 : 0).toFixed(1)}%`}
                </div>
              </div>
            </section>

            <section
              className="bg-white border overflow-x-auto"
              style={{ borderColor: theme.border }}
            >
              <div
                className="px-5 py-3.5 border-b font-serif text-lg"
                style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
              >
                {isBanking
                  ? "10-Day Acquiring & Interest Trajectory"
                  : isLogistics
                  ? "10-Day 3PL & Fleet Growth Efficiency"
                  : "10-Day Commercial Promotion & Marketing ROI"}
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-3 px-4">Window</th>
                    <th className="py-3 px-3 text-right">Volume</th>
                    <th className="py-3 px-3 text-right">Gross Rev</th>
                    <th className="py-3 px-3 text-right">Discounts</th>
                    <th className="py-3 px-3 text-right">Mkt Spend</th>
                    <th className="py-3 px-3 text-right">Net Rev</th>
                    <th className="py-3 px-4 text-right">Net Profit</th>
                  </tr>
                </thead>
                <tbody>
                  {periodRollups.map((p) => (
                    <tr key={p.label} className="border-b" style={{ borderColor: theme.headerBg }}>
                      <td className="py-2.5 px-4 font-mono font-semibold">{p.label}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmtNum(p.volume)}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmtUsd(p.grossRev)}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums" style={{ color: theme.accent }}>
                        {fmtUsd(p.discounts)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmtUsd(p.mktSpend)}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">{fmtUsd(p.netRev)}</td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                          p.netProfit >= 0 ? "text-[#235E45]" : "text-[#B5382A]"
                        }`}
                      >
                        {fmtUsd(p.netProfit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        )}

        {/* TAB 7: FINANCIALS (Income Statement + Cash Bridge + Full Daily Ledger) */}
        {tab === "financial" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section
                className="lg:col-span-6 bg-white border p-6"
                style={{ borderColor: theme.border }}
              >
                <div className="flex items-center justify-between gap-2 mb-4">
                  <h2 className="font-serif text-xl">
                    Cumulative Accrual Income Statement
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-mono ${
                      isReconciled ? "text-[#235E45]" : "text-[#B5382A]"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {isReconciled ? "0.0000 DRIFT" : "DRIFT ALERT"}
                  </span>
                </div>
                <div className="divide-y text-sm font-mono tabular-nums" style={{ borderColor: theme.border }}>
                  <div className="py-2.5 flex justify-between">
                    <span className="font-sans" style={{ color: theme.muted }}>Gross Revenue</span>
                    <span>{fmtUsd(grossRev)}</span>
                  </div>
                  <div className="py-2.5 flex justify-between" style={{ color: theme.accent }}>
                    <span className="font-sans">Less: Discounts</span>
                    <span>-{fmtUsd(discounts)}</span>
                  </div>
                  <div className="py-2.5 flex justify-between font-semibold px-2" style={{ backgroundColor: theme.surfaceMuted }}>
                    <span className="font-sans">Net Revenue</span>
                    <span>{fmtUsd(netRev)}</span>
                  </div>
                  <div className="py-2.5 flex justify-between" style={{ color: theme.muted }}>
                    <span className="font-sans">
                      {isBanking ? "Less: Cost of Funds (Deposit Interest)" : "Less: Cost of Goods Sold (COGS)"}
                    </span>
                    <span>-{fmtUsd(cogs)}</span>
                  </div>
                  <div className="py-2.5 flex justify-between font-semibold px-2" style={{ backgroundColor: theme.surfaceMuted }}>
                    <span className="font-sans">Gross Profit ({grossMargin.toFixed(1)}%)</span>
                    <span>{fmtUsd(grossProfit)}</span>
                  </div>
                  <div className="py-2.5 flex justify-between text-[#B5382A]">
                    <span className="font-sans">
                      {isBanking
                        ? "Less: Loan Loss Provisions"
                        : isClothing
                        ? "Less: Apparel Returns & Write-Off"
                        : "Less: Perishable Spoilage / Losses"}
                    </span>
                    <span>-{fmtUsd(waste)}</span>
                  </div>
                  <div className="py-2 flex justify-between text-xs pl-3" style={{ color: theme.muted }}>
                    <span className="font-sans">OpEx — Labor &amp; Payroll</span>
                    <span>-{fmtUsd(labor)}</span>
                  </div>
                  <div className="py-2 flex justify-between text-xs pl-3" style={{ color: theme.muted }}>
                    <span className="font-sans">OpEx — Rent &amp; Overhead</span>
                    <span>-{fmtUsd(rent)}</span>
                  </div>
                  <div className="py-2 flex justify-between text-xs pl-3" style={{ color: theme.muted }}>
                    <span className="font-sans">OpEx — Marketing Spend</span>
                    <span>-{fmtUsd(marketingSpend)}</span>
                  </div>
                  <div className="py-2 flex justify-between text-xs pl-3" style={{ color: theme.muted }}>
                    <span className="font-sans">OpEx — Inter-Company Shipping</span>
                    <span>-{fmtUsd(shippingExp)}</span>
                  </div>
                  <div className="py-2 flex justify-between text-xs pl-3" style={{ color: theme.muted }}>
                    <span className="font-sans">OpEx — Bank MDR &amp; Fees</span>
                    <span>-{fmtUsd(bankExp)}</span>
                  </div>
                  <div className="py-3 flex justify-between font-semibold text-base px-2" style={{ backgroundColor: theme.headerBg }}>
                    <span className="font-sans">Net Profit ({netMargin.toFixed(1)}%)</span>
                    <span className={netProfit >= 0 ? "text-[#235E45]" : "text-[#B5382A]"}>
                      {fmtUsd(netProfit)}
                    </span>
                  </div>
                </div>
              </section>

              <section className="lg:col-span-6 space-y-6">
                <div
                  className="bg-white border p-6"
                  style={{ borderColor: theme.border }}
                >
                  <h2 className="font-serif text-xl mb-4">
                    Cash Flow &amp; Ledger Bridge (Day 0 → Day {pnlHistory.length})
                  </h2>
                  <div className="divide-y text-sm font-mono tabular-nums" style={{ borderColor: theme.border }}>
                    <div className="py-2.5 flex justify-between">
                      <span className="font-sans" style={{ color: theme.muted }}>Opening Capital</span>
                      <span>{fmtUsd(brand.opening_cash)}</span>
                    </div>
                    <div className="py-2.5 flex justify-between text-[#235E45]">
                      <span className="font-sans">+ Cumulative Net Revenue</span>
                      <span>+{fmtUsd(netRev)}</span>
                    </div>
                    <div className="py-2.5 flex justify-between text-[#B5382A]">
                      <span className="font-sans">− Direct COGS &amp; Losses</span>
                      <span>-{fmtUsd(cogs + waste)}</span>
                    </div>
                    <div className="py-2.5 flex justify-between text-[#B5382A]">
                      <span className="font-sans">− Operating Expenses Paid</span>
                      <span>-{fmtUsd(totalOpex)}</span>
                    </div>
                    <div className="py-3 flex justify-between font-semibold text-base px-2" style={{ backgroundColor: theme.headerBg }}>
                      <span className="font-sans">Ending Cash Balance</span>
                      <span>{fmtUsd(brand.cash_balance)}</span>
                    </div>
                  </div>
                </div>

                {extras.decisions.length > 0 && (
                  <div
                    className="bg-white border p-5"
                    style={{ borderColor: theme.border }}
                  >
                    <div className="text-xs font-mono uppercase font-semibold mb-2" style={{ color: theme.muted }}>
                      Recent Management Decisions ({extras.decisions.length})
                    </div>
                    <ul className="space-y-1.5 text-xs">
                      {extras.decisions.slice(0, 6).map((dec) => (
                        <li key={dec.id} className="flex justify-between gap-2">
                          <span className="truncate">{dec.title}</span>
                          <span className="font-mono shrink-0" style={{ color: theme.muted }}>
                            D{dec.sim_day}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            </div>

            <section
              className="bg-white border p-6 overflow-x-auto"
              style={{ borderColor: theme.border }}
            >
              <h2 className="font-serif text-xl mb-3">Full Daily Financial Ledger</h2>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2 pr-3">Day</th>
                    <th className="py-2 pr-3 text-right">Net Rev</th>
                    <th className="py-2 pr-3 text-right">COGS</th>
                    <th className="py-2 pr-3 text-right">Waste/Loss</th>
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
                      <td className="py-2 pr-3 text-right font-mono tabular-nums text-[#B5382A]">
                        {fmtUsd(p.waste_and_returns_cost)}
                      </td>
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
          </div>
        )}
      </div>
    </div>
  );
}
