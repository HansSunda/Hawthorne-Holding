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
      { value: "v_brand_product_profitability", label: "v_brand_product_profitability (SKU Profit)" },
      { value: "v_clothing_size_performance", label: "v_clothing_size_performance (S/M/L/XL)" },
      { value: "v_brand_cohort_retention", label: "v_brand_cohort_retention (Cohorts)" },
      { value: "v_brand_customer_rfm", label: "v_brand_customer_rfm (RFM Segments)" },
      { value: "v_brand_purchase_frequency", label: "v_brand_purchase_frequency (Order Buckets)" },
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
    { value: "v_brand_product_profitability", label: "v_brand_product_profitability (SKU Profit)" },
    { value: "v_fnb_inventory_waste", label: "v_fnb_inventory_waste (Spoilage)" },
    { value: "v_brand_cohort_retention", label: "v_brand_cohort_retention (Cohorts)" },
    { value: "v_brand_customer_rfm", label: "v_brand_customer_rfm (RFM Segments)" },
    { value: "v_brand_purchase_frequency", label: "v_brand_purchase_frequency (Order Buckets)" },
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
  if (sector === "restaurant") {
    return [
      ["executive", isId ? "Ringkasan Eksekutif" : "Executive Overview"],
      ["sales", isId ? "Penjualan" : "Sales"],
      ["customers", isId ? "Pelanggan & Kohort" : "Customers & Cohorts"],
      ["products", isId ? "Performa Menu" : "Menu Performance"],
      ["inventory", isId ? "Pengadaan & Dapur" : "Procurement & Inventory"],
      ["marketing", isId ? "ROI Pemasaran" : "Marketing ROI"],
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
  const [dateRange, setDateRange] = useState<"all" | "90d" | "30d" | "7d">("all");
  const [aggMode, setAggMode] = useState<"daily" | "weekly" | "monthly">("daily");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedSegment, setSelectedSegment] = useState<string>("all");
  const [cohortViewMode, setCohortViewMode] = useState<"recent16" | "all">("recent16");

  const exportViews = useMemo(() => getExportViews(brand.sector), [brand.sector]);
  const tabList = useMemo(() => getTabLabels(brand.sector, locale), [brand.sector, locale]);

  const isFnb = brand.sector === "coffee" || brand.sector === "restaurant";
  const isClothing = brand.sector === "clothing";
  const isLogistics = brand.sector === "logistics";
  const isBanking = brand.sector === "banking";

  const filteredPnl = useMemo(() => {
    if (dateRange === "all") return pnlHistory;
    const n = dateRange === "90d" ? 90 : dateRange === "30d" ? 30 : 7;
    return pnlHistory.slice(-n);
  }, [pnlHistory, dateRange]);

  const prevComparePair = useMemo(() => {
    if (dateRange === "all") {
      const mid = Math.floor(pnlHistory.length / 2);
      return {
        curr: pnlHistory.slice(mid),
        prev: pnlHistory.slice(0, mid),
        label: isId ? "Paruh ke-2 vs Paruh ke-1" : "2nd half vs 1st half",
      };
    }
    const n = dateRange === "90d" ? 90 : dateRange === "30d" ? 30 : 7;
    const curr = pnlHistory.slice(-n);
    const prev = pnlHistory.slice(Math.max(0, pnlHistory.length - n * 2), Math.max(0, pnlHistory.length - n));
    return {
      curr,
      prev,
      label: isId ? `vs ${n}h sebelumnya` : `vs prior ${n}d`,
    };
  }, [pnlHistory, dateRange, isId]);

  const grossRev = filteredPnl.reduce((s, d) => s + d.gross_revenue, 0);
  const discounts = filteredPnl.reduce((s, d) => s + d.discounts, 0);
  const netRev = filteredPnl.reduce((s, d) => s + d.net_revenue, 0);
  const cogs = filteredPnl.reduce((s, d) => s + d.cogs, 0);
  const grossProfit = netRev - cogs;
  const waste = filteredPnl.reduce((s, d) => s + d.waste_and_returns_cost, 0);
  const labor = filteredPnl.reduce((s, d) => s + d.labor_cost, 0);
  const rent = filteredPnl.reduce((s, d) => s + d.rent_and_overhead, 0);
  const marketingSpend = filteredPnl.reduce((s, d) => s + d.marketing_cost, 0);
  const shippingExp = filteredPnl.reduce((s, d) => s + d.shipping_expense, 0);
  const bankExp = filteredPnl.reduce((s, d) => s + d.bank_fees_and_interest, 0);
  const totalOpex = labor + rent + marketingSpend + shippingExp + bankExp;
  const netProfit = filteredPnl.reduce((s, d) => s + d.net_profit, 0);
  const totalOrders = filteredPnl.reduce((s, d) => s + d.orders_count, 0);

  const aov = totalOrders > 0 ? netRev / totalOrders : 0;
  const grossMargin = netRev > 0 ? (grossProfit / netRev) * 100 : 0;
  const netMargin = netRev > 0 ? (netProfit / netRev) * 100 : 0;

  const pctChange = (currVal: number, prevVal: number): number | null => {
    if (Math.abs(prevVal) < 0.01) return null;
    return ((currVal - prevVal) / Math.abs(prevVal)) * 100;
  };
  const currNetRevCmp = prevComparePair.curr.reduce((s, d) => s + d.net_revenue, 0);
  const prevNetRevCmp = prevComparePair.prev.reduce((s, d) => s + d.net_revenue, 0);
  const currGpCmp = prevComparePair.curr.reduce((s, d) => s + (d.net_revenue - d.cogs), 0);
  const prevGpCmp = prevComparePair.prev.reduce((s, d) => s + (d.net_revenue - d.cogs), 0);
  const currNpCmp = prevComparePair.curr.reduce((s, d) => s + d.net_profit, 0);
  const prevNpCmp = prevComparePair.prev.reduce((s, d) => s + d.net_profit, 0);
  const currWasteCmp = prevComparePair.curr.reduce((s, d) => s + d.waste_and_returns_cost, 0);
  const prevWasteCmp = prevComparePair.prev.reduce((s, d) => s + d.waste_and_returns_cost, 0);

  const revDeltaPct = pctChange(currNetRevCmp, prevNetRevCmp);
  const gpDeltaPct = pctChange(currGpCmp, prevGpCmp);
  const npDeltaPct = pctChange(currNpCmp, prevNpCmp);
  const wasteDeltaPct = pctChange(currWasteCmp, prevWasteCmp);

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
      const idx = Math.floor((d.sim_day - 1) / bucketSize) + 1;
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

  // Cohort Heatmap Matrix preparation (up to 16 recent or all 52 weeks)
  const allCohortWeeks = useMemo(
    () =>
      Array.from(
        new Set(extras.cohortRetention.map((r) => r.cohort_week))
      ).sort((a, b) => a - b),
    [extras.cohortRetention]
  );
  const cohortWeeks = useMemo(
    () =>
      cohortViewMode === "recent16"
        ? allCohortWeeks.slice(-16)
        : allCohortWeeks,
    [allCohortWeeks, cohortViewMode]
  );
  const maxOffset = Math.max(
    0,
    ...extras.cohortRetention
      .filter((r) => cohortWeeks.includes(r.cohort_week))
      .map((r) => r.week_offset)
  );

  // Emergent Business Diagnostics (first 7d vs last 7d + sector insights)
  const earlyDays = filteredPnl.slice(0, Math.min(7, filteredPnl.length));
  const lateDays = filteredPnl.slice(Math.max(0, filteredPnl.length - 7));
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
    for (let i = 0; i < filteredPnl.length; i += 10) {
      const slice = filteredPnl.slice(i, i + 10);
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
  }, [filteredPnl]);

  const productCategories = useMemo(
    () => Array.from(new Set(extras.productProfitability.map((p) => p.category))).sort(),
    [extras.productProfitability]
  );

  const filteredProducts = useMemo(() => {
    const source =
      extras.productProfitability.length > 0
        ? extras.productProfitability
        : extras.productBreakdown.map((p) => ({
            sku: p.sku,
            product_name: p.name,
            category: p.category,
            base_price: 0,
            unit_cost: 0,
            units_sold: p.units_sold,
            gross_sales: p.gross_sales,
            total_cogs: p.cogs,
            contribution_profit: p.gross_sales - p.cogs,
            realized_margin_pct:
              p.gross_sales > 0 ? ((p.gross_sales - p.cogs) / p.gross_sales) * 100 : 0,
            revenue_share_pct: 0,
          }));
    if (selectedCategory === "all") return source;
    return source.filter((p) => p.category === selectedCategory);
  }, [extras.productProfitability, extras.productBreakdown, selectedCategory]);

  const maxProdProfit = Math.max(
    1,
    ...filteredProducts.map((p) => Math.max(0, p.contribution_profit))
  );

  const rfmFiltered = useMemo(() => {
    if (selectedSegment === "all") return extras.rfmSegments;
    return extras.rfmSegments.filter((r) => r.rfm_segment === selectedSegment);
  }, [extras.rfmSegments, selectedSegment]);

  const acqChartRows = useMemo(
    () => extras.weeklyAcquisition.slice(-24),
    [extras.weeklyAcquisition]
  );
  const maxNewCustWeek = Math.max(
    1,
    ...acqChartRows.map((w) => w.new_customers)
  );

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

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Global Interactive Analytics Filter Bar */}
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

            <div className="h-4 w-px bg-[#E2DACD] hidden sm:block" />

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
                  {am === "daily"
                    ? isId
                      ? "Harian"
                      : "Daily"
                    : am === "weekly"
                    ? isId
                      ? "Mingguan"
                      : "Weekly"
                    : isId
                    ? "Bulanan"
                    : "Monthly"}
                </button>
              ))}
            </div>

            {tab === "products" && !isBanking && !isLogistics && productCategories.length > 0 && (
              <>
                <div className="h-4 w-px bg-[#E2DACD] hidden sm:block" />
                <div className="flex items-center gap-1.5">
                  <span className="font-mono uppercase text-[11px]" style={{ color: theme.muted }}>
                    {isId ? "Kategori:" : "Category:"}
                  </span>
                  <select
                    aria-label={isId ? "Filter kategori produk" : "Filter product category"}
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="px-2 py-1 border font-mono text-[11px] bg-white focus:outline-none"
                    style={{ borderColor: theme.border }}
                  >
                    <option value="all">{isId ? "Semua Kategori" : "All Categories"}</option>
                    {productCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {formatLabel(cat)}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {tab === "customers" && !isBanking && !isLogistics && extras.rfmSegments.length > 0 && (
              <>
                <div className="h-4 w-px bg-[#E2DACD] hidden sm:block" />
                <div className="flex items-center gap-1.5">
                  <span className="font-mono uppercase text-[11px]" style={{ color: theme.muted }}>
                    RFM:
                  </span>
                  <select
                    aria-label={isId ? "Filter segmen RFM" : "Filter RFM segment"}
                    value={selectedSegment}
                    onChange={(e) => setSelectedSegment(e.target.value)}
                    className="px-2 py-1 border font-mono text-[11px] bg-white focus:outline-none"
                    style={{ borderColor: theme.border }}
                  >
                    <option value="all">{isId ? "Semua Segmen" : "All Segments"}</option>
                    {extras.rfmSegments.map((s) => (
                      <option key={s.rfm_segment} value={s.rfm_segment}>
                        {s.rfm_segment}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>

          <div className="font-mono text-[11px]" style={{ color: theme.muted }}>
            {filteredPnl.length > 0
              ? `D${filteredPnl[0].sim_day}–D${filteredPnl[filteredPnl.length - 1].sim_day} · ${filteredPnl.length} ${isId ? "hari" : "days"}`
              : isId
              ? "0 hari"
              : "0 days"}
          </div>
        </div>

        {/* TAB 1: EXECUTIVE OVERVIEW */}
        {tab === "executive" && (
          <>
            {/* 5-Column Editorial KPI Row with Period Comparison Deltas */}
            <section
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-6 py-4 border-y"
              style={{ borderColor: theme.border }}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                    {t.common.netRevenue}
                  </span>
                  {revDeltaPct !== null && (
                    <span
                      className={`text-[10px] font-mono font-semibold ${
                        revDeltaPct >= 0 ? "text-[#235E45]" : "text-[#B5382A]"
                      }`}
                      title={prevComparePair.label}
                    >
                      {revDeltaPct >= 0 ? "+" : ""}
                      {revDeltaPct.toFixed(1)}%
                    </span>
                  )}
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                  {localeUsd(netRev)}
                </div>
                <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
                  {localeNum(totalOrders)}{" "}
                  {isLogistics ? t.common.shipments : isBanking ? t.common.ledgerTx : t.common.orders} ·{" "}
                  {isId ? "Rata" : "Avg"} {localeUsd(aov)}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                    {isBanking
                      ? isId
                        ? "Pendapatan Bunga Bersih"
                        : "Net Operating Inc."
                      : t.common.grossProfit}
                  </span>
                  {gpDeltaPct !== null && (
                    <span
                      className={`text-[10px] font-mono font-semibold ${
                        gpDeltaPct >= 0 ? "text-[#235E45]" : "text-[#B5382A]"
                      }`}
                      title={prevComparePair.label}
                    >
                      {gpDeltaPct >= 0 ? "+" : ""}
                      {gpDeltaPct.toFixed(1)}%
                    </span>
                  )}
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                  {localeUsd(grossProfit)}
                </div>
                <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
                  {grossMargin.toFixed(1)}%{" "}
                  {isBanking
                    ? isId
                      ? "margin spread"
                      : "net spread margin"
                    : isId
                    ? "margin kotor"
                    : "gross margin"}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                    {t.common.netProfit}
                  </span>
                  {npDeltaPct !== null && (
                    <span
                      className={`text-[10px] font-mono font-semibold ${
                        npDeltaPct >= 0 ? "text-[#235E45]" : "text-[#B5382A]"
                      }`}
                      title={prevComparePair.label}
                    >
                      {npDeltaPct >= 0 ? "+" : ""}
                      {npDeltaPct.toFixed(1)}%
                    </span>
                  )}
                </div>
                <div
                  className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                    netProfit >= 0 ? "text-[#235E45]" : "text-[#B5382A]"
                  }`}
                >
                  {localeUsd(netProfit)}
                </div>
                <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
                  {netMargin.toFixed(1)}% {isId ? "margin bersih" : "net margin"} · {prevComparePair.label}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isBanking
                    ? "NIM / LDR Bank"
                    : isLogistics
                    ? isId
                      ? "Rasio On-Time SLA"
                      : "On-Time SLA Rate"
                    : isId
                    ? "Retensi Pelanggan"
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
                    ? `${localeNum(extras.retentionSummary.activeCount)}/${localeNum(extras.retentionSummary.totalTracked)} ${isId ? "tepat waktu" : "on-time"}`
                    : extras.latestSectorSharePct !== null
                    ? `${localeNum(extras.retentionSummary.activeCount)}/${localeNum(extras.retentionSummary.totalTracked)} ${isId ? "aktif" : "healthy"} · ${extras.latestSectorSharePct.toFixed(1)}% ${isId ? "pangsa" : "share"}`
                    : `${localeNum(extras.retentionSummary.activeCount)}/${localeNum(extras.retentionSummary.totalTracked)} ${isId ? "aktif" : "healthy"}`}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                    {isBanking
                      ? isId
                        ? "Provisi Kredit"
                        : "Credit Provisions"
                      : isClothing
                      ? isId
                        ? "Retur & Write-Off"
                        : "Returns & Write-Off"
                      : isLogistics
                      ? isId
                        ? "Pelanggaran SLA"
                        : "Late SLA Breaches"
                      : isId
                      ? "Susut & Stockout"
                      : "Waste & Stockouts"}
                  </span>
                  {!isLogistics && wasteDeltaPct !== null && (
                    <span
                      className={`text-[10px] font-mono font-semibold ${
                        wasteDeltaPct <= 0 ? "text-[#235E45]" : "text-[#B5382A]"
                      }`}
                      title={prevComparePair.label}
                    >
                      {wasteDeltaPct >= 0 ? "+" : ""}
                      {wasteDeltaPct.toFixed(1)}%
                    </span>
                  )}
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#B5382A]">
                  {isLogistics
                    ? localeNum(extras.retentionSummary.atRiskCount)
                    : localeUsd(waste)}
                </div>
                <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
                  {isFnb
                    ? `${localeNum(extras.walkawaysCount)} ${isId ? "batal antre" : "walkaways"} · ${isId ? "Kas" : "Cash"} ${localeUsd(brand.cash_balance, 0)}`
                    : `${isId ? "Kas" : "Cash"} ${localeUsd(brand.cash_balance, 0)}`}
                </div>
              </div>
            </section>

            {/* Dynamic SVG Bar Chart (Daily / Weekly / Monthly grain) */}
            <section
              className="bg-white border p-6"
              style={{ borderColor: theme.border }}
            >
              <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                <div>
                  <h2 className="font-serif text-xl">
                    {isId
                      ? `Pendapatan Bersih vs. Laba Bersih (${aggMode === "daily" ? "Harian" : aggMode === "weekly" ? "Mingguan" : "Bulanan"} · ${chartBuckets.length} periode)`
                      : `Net Revenue vs. Net Profit (${aggMode === "daily" ? "Daily" : aggMode === "weekly" ? "Weekly" : "Monthly"} · ${chartBuckets.length} buckets)`}
                  </h2>
                  <p className="text-xs" style={{ color: theme.muted }}>
                    {isId
                      ? "Laba Bersih Akrual = Laba Kotor − Susut / Retur / Provisi − Beban Operasional."
                      : "Accrual Net Profit = Gross Profit − Waste / Returns / Provisions − Operating Expenses."}
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-mono">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 bg-[#1C1714]" /> {isId ? "Pendapatan" : "Revenue"}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 bg-[#235E45]" /> {isId ? "Laba" : "Profit"}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 bg-[#B5382A]" /> {isId ? "Rugi" : "Loss"}
                  </span>
                </div>
              </div>

              {chartBuckets.length === 0 ? (
                <div className="py-10 text-center text-sm" style={{ color: theme.muted }}>
                  {isId ? "Belum ada data simulasi pada rentang yang dipilih." : "Advance at least 1 day in"}{" "}
                  {!isId && (
                    <Link href={`/brands/${brand.slug}/ops`} className="underline">
                      Operations
                    </Link>
                  )}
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
                              fill="#1C1714"
                            >
                              <title>{`${d.title}: Rev ${fmtUsd(d.net_revenue)}`}</title>
                            </rect>
                            <rect
                              x={x0 + barW + 2}
                              y={np >= 0 ? 175 - npH : 175}
                              width={barW}
                              height={Math.max(1, npH)}
                              fill={np >= 0 ? "#235E45" : "#B5382A"}
                            >
                              <title>{`${d.title}: Net Profit ${fmtUsd(np)}`}</title>
                            </rect>
                            {(chartBuckets.length <= 16 || i % 2 === 0) && (
                              <text
                                x={x0 + barW}
                                y={208}
                                textAnchor="middle"
                                fontSize="9"
                                fill="#5C4B3E"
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

            {/* 4-Card Emergent Business Diagnostics Grid (Tailored per Sector) */}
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
                    {isId ? "1. Tren Leverage Operasional" : "1. Operating Leverage Trajectory"}
                  </div>
                  <p className="mt-1.5 leading-relaxed" style={{ color: theme.muted }}>
                    {isId ? `${earlyDays.length || 0} hari awal rata-rata` : `First ${earlyDays.length || 0} days averaged`}{" "}
                    <strong className="font-mono" style={{ color: theme.ink }}>
                      {localeUsd(earlyAvgNp)}/{isId ? "hr" : "day"}
                    </strong>{" "}
                    {isId ? "laba bersih; sedangkan" : "net profit; the latest"} {lateDays.length || 0}{" "}
                    {isId ? "hari terakhir rata-rata" : "days averaged"}{" "}
                    <strong
                      className={`font-mono ${
                        lateAvgNp >= 0 ? "text-[#235E45]" : "text-[#B5382A]"
                      }`}
                    >
                      {localeUsd(lateAvgNp)}/{isId ? "hr" : "day"}
                    </strong>{" "}
                    {isId ? `di ${filteredPnl.length} hari terpilih.` : `across ${filteredPnl.length} selected days.`}
                  </p>
                </div>

                <div
                  className="p-4 border"
                  style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}
                >
                  <div className="font-mono uppercase font-semibold">
                    {isBanking
                      ? isId
                        ? "2. Pemicu Konsentrasi NPL Kredit"
                        : "2. Credit NPL Concentration Driver"
                      : isLogistics
                      ? isId
                        ? "2. Pengirim dengan Bottleneck SLA"
                        : "2. SLA Bottleneck Sender"
                      : isClothing
                      ? isId
                        ? "2. Pemicu Utama Retur Pakaian"
                        : "2. Primary Apparel Return Driver"
                      : isId
                      ? "2. Pemicu Utama Biaya Susut Bahan"
                      : "2. Primary Spoilage Cost Driver"}
                  </div>
                  <p className="mt-1.5 leading-relaxed" style={{ color: theme.muted }}>
                    {isBanking ? (
                      subprimeCohort || primeCohort ? (
                        <>
                          <strong>Subprime</strong>{" "}
                          {isId ? "mencatat" : "carries"}{" "}
                          <strong className="font-mono text-[#B5382A]">
                            {subprimeCohort?.npl_ratio_pct.toFixed(2) ?? "0.00"}% NPL
                          </strong>{" "}
                          ({subprimeCohort?.npl_count ?? 0} {isId ? "kredit macet" : "non-performing loans"}) vs.{" "}
                          <strong className="font-mono text-[#235E45]">
                            {primeCohort?.npl_ratio_pct.toFixed(2) ?? "0.00"}% NPL
                          </strong>{" "}
                          {isId ? "pada debitur Prime SME." : "on Prime SME borrowers."}
                        </>
                      ) : isId ? (
                        "Kohort underwriting sehat."
                      ) : (
                        "Underwriting cohorts healthy."
                      )
                    ) : isLogistics ? (
                      worstSender ? (
                        <>
                          <strong>{worstSender.sender_slug}</strong>{" "}
                          {isId ? "rata-rata" : "averaged"}{" "}
                          <strong className="font-mono text-[#B5382A]">
                            {worstSender.avg_on_time_pct.toFixed(1)}%
                          </strong>{" "}
                          on-time ({worstSender.late_parcels}{" "}
                          {isId ? "paket terlambat). Tambah driver menjaga CSAT grup." : "late parcels). Adding drivers protects group CSAT."}
                        </>
                      ) : isId ? (
                        "Belum ada pengiriman kurir."
                      ) : (
                        "No courier dispatches recorded yet."
                      )
                    ) : isClothing ? (
                      topReturnReason ? (
                        <>
                          <strong>{formatLabel(topReturnReason.reason)}</strong>{" "}
                          {isId ? "memicu" : "caused"}{" "}
                          <strong className="font-mono text-[#B5382A]">
                            {topReturnReason.return_count} {isId ? "retur" : "returns"}
                          </strong>{" "}
                          ({localeUsd(topReturnReason.refund_total)} {isId ? "refund" : "refunded"},{" "}
                          {localeUsd(topReturnReason.write_off_total)} write-off).
                        </>
                      ) : isId ? (
                        "Belum ada retur pakaian."
                      ) : (
                        "No clothing returns recorded yet."
                      )
                    ) : topWaste ? (
                      <>
                        <strong>{topWaste.name}</strong>{" "}
                        {isId ? "menghasilkan biaya susut tertinggi sebesar" : "generated highest spoilage at"}{" "}
                        <strong className="font-mono text-[#B5382A]">
                          {localeUsd(topWaste.spoiled_cost)}
                        </strong>{" "}
                        ({localeNum(topWaste.spoiled_qty, 1)} {topWaste.unit} {isId ? "terbuang" : "spoiled"},{" "}
                        {topWaste.spoilage_rate_pct.toFixed(1)}% {isId ? "rasio" : "rate"}).
                      </>
                    ) : isId ? (
                      "Belum ada data susut FIFO."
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
                      ? isId
                        ? "3. Bauran Fee Acquiring & Bunga"
                        : "3. Acquiring Fee & Interest Mix"
                      : isLogistics
                      ? isId
                        ? "3. Pengirim Volume Tertinggi"
                        : "3. Top Dispatch Volume Sender"
                      : isId
                      ? "3. Produk Kontribusi Margin Tertinggi"
                      : "3. Highest Contribution Margin Product"}
                  </div>
                  <p className="mt-1.5 leading-relaxed" style={{ color: theme.muted }}>
                    {isBanking ? (
                      <>
                        {isId ? "Pendapatan fee menyumbang" : "Fee income contributed"}{" "}
                        <strong className="font-mono text-[#235E45]">
                          {extras.bankLatestRatios?.fee_income_share_pct.toFixed(1) ?? "0.0"}%
                        </strong>{" "}
                        {isId ? "pendapatan bank (MDR Grup" : "of bank revenue (Group MDR"}{" "}
                        <strong className="font-mono">
                          {localeUsd(extras.bankFeeMetrics.mdr_income)}
                        </strong>{" "}
                        vs. {isId ? "Bunga Kredit" : "Loan Interest"}{" "}
                        <strong className="font-mono">
                          {localeUsd(extras.bankFeeMetrics.loan_interest)}
                        </strong>
                        ).
                      </>
                    ) : isLogistics ? (
                      <>
                        {isId ? "Pengirim volume tertinggi:" : "Top shipper volume:"}{" "}
                        <strong>
                          {extras.logisticsBreakdown[0]?.sender_slug ?? "N/A"}
                        </strong>{" "}
                        {isId ? "dengan" : "with"}{" "}
                        <strong className="font-mono">
                          {localeNum(extras.logisticsBreakdown[0]?.total_parcels ?? 0)}{" "}
                          {isId ? "paket" : "parcels"}
                        </strong>{" "}
                        ({extras.logisticsBreakdown[0]?.avg_on_time_pct.toFixed(1) ?? "100.0"}% SLA).
                      </>
                    ) : topProd ? (
                      <>
                        <strong>{topProd.name}</strong>{" "}
                        {isId ? "memimpin kontribusi laba kotor sebesar" : "leads gross contribution at"}{" "}
                        <strong className="font-mono text-[#235E45]">
                          {localeUsd(topProd.gross_sales - topProd.cogs)}
                        </strong>{" "}
                        {isId ? `dari ${localeNum(topProd.units_sold)} unit terjual.` : `across ${localeNum(topProd.units_sold)} units sold.`}
                      </>
                    ) : isId ? (
                      "Belum ada penjualan SKU."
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
                      ? isId
                        ? "4. Efisiensi Gate Kredit Otomatis"
                        : "4. Automated Credit Gate Efficiency"
                      : isLogistics
                      ? isId
                        ? "4. Utilisasi Armada & Kapasitas Driver"
                        : "4. Fleet Utilization & Driver Headroom"
                      : isId
                      ? "4. Pengaturan Promo & Leverage Marketing"
                      : "4. Commercial Promo & Marketing Leverage"}
                  </div>
                  <p className="mt-1.5 leading-relaxed" style={{ color: theme.muted }}>
                    {isBanking ? (
                      <>
                        {isId ? "Tercatat" : "Tracked"}{" "}
                        <strong>
                          {extras.underwritingFunnel.reduce((s, r) => s + r.applied, 0)}{" "}
                          {isId ? "pengajuan kredit SME" : "SME credit applications"}
                        </strong>{" "}
                        {isId ? "dengan" : "with"}{" "}
                        <strong className="font-mono">
                          {extras.underwritingFunnel.reduce((s, r) => s + r.approved, 0)}{" "}
                          {isId ? "disetujui" : "approved"}
                        </strong>{" "}
                        {isId
                          ? "berdasarkan kebijakan DSCR, LTV & skor kredit."
                          : "under automated DSCR, LTV & score policy."}
                      </>
                    ) : isLogistics && extras.fleetHistory[0] ? (
                      <>
                        {isId ? "Kapasitas terbaru:" : "Latest capacity:"}{" "}
                        <strong className="font-mono">
                          {extras.fleetHistory[0].total_dispatched}/
                          {extras.fleetHistory[0].max_deliveries_per_day}
                        </strong>{" "}
                        {isId ? "paket" : "parcels"} ({extras.fleetHistory[0].active_drivers}{" "}
                        {isId ? "driver aktif" : "active drivers"}).
                      </>
                    ) : (
                      <>
                        {isId ? "Pengaturan aktif: harga" : "Current setup: price"}{" "}
                        <strong className="font-mono">×{params.price_multiplier.toFixed(2)}</strong>,
                        promo <strong className="font-mono">{params.promo_discount_pct}%</strong>,{" "}
                        {isId ? "anggaran iklan" : "ad budget"}{" "}
                        <strong className="font-mono">
                          {localeUsd(params.daily_marketing_budget)}/{isId ? "hr" : "d"}
                        </strong>
                        .{" "}
                        <Link href={`/brands/${brand.slug}/decisions`} className="underline">
                          {isId ? "Buka Keputusan →" : "Inspect Decisions →"}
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
                        {isId ? "Arus Pendapatan & Beban Perbankan" : "Banking Revenue & Expense Streams"}
                      </h2>
                      <p className="text-xs" style={{ color: theme.muted }}>
                        {isId
                          ? "Arus kas kumulatif MDR Grup, Bunga Kredit SME, Biaya Provisi, dan Arus Dana Nasabah"
                          : "Cumulative cashflows across Group MDR, SME Loan Interest, Origination, Provisions & Client Deposits"}
                      </p>
                    </div>
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                          <th className="py-2">{isId ? "Arus Transaksi" : "Transaction Stream"}</th>
                          <th className="py-2 text-right">{isId ? "Jumlah" : "Count"}</th>
                          <th className="py-2 text-right">{isId ? "Volume Kumulatif" : "Cumulative Volume"}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(extras.bankCashflowSummary.length > 0 ? extras.bankCashflowSummary.map((r) => ({ channel: r.tx_type, orders_count: r.tx_count, revenue: r.total_amount })) : extras.channelBreakdown).map((c) => (
                          <tr key={c.channel} className="border-b" style={{ borderColor: theme.headerBg }}>
                            <td className="py-2.5 font-mono uppercase">{formatLabel(c.channel)}</td>
                            <td className="py-2.5 text-right font-mono tabular-nums">{localeNum(c.orders_count)}</td>
                            <td className="py-2.5 text-right font-mono tabular-nums font-semibold">
                              {localeUsd(c.revenue)}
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
                            ? isId
                              ? "Kurva Pengiriman Per Jam (Hari Kerja vs Akhir Pekan)"
                              : "Hourly Dispatch Curve (Weekday vs. Weekend)"
                            : isId
                            ? "Kurva Permintaan Per Jam (Hari Kerja vs Akhir Pekan)"
                            : "Hourly Demand Curve (Weekday vs. Weekend)"}
                        </h2>
                        <p className="text-xs" style={{ color: theme.muted }}>
                          {isId ? "Aktivitas berdasarkan jam operasional" : "Activity by hour of day"} ({hours[0]}:00 – {hours[hours.length - 1]}:00)
                        </p>
                      </div>
                      <div className="flex items-center gap-4 text-xs font-mono">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 bg-[#1C1714]" /> {isId ? "Hari Kerja" : "Weekday"}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5" style={{ backgroundColor: theme.accent }} /> {isId ? "Akhir Pekan" : "Weekend"}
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
                {isId
                  ? `Buku Besar Pendapatan & Volume (20 Hari Terakhir · Rentang Aktif)`
                  : `Daily Revenue & Volume Ledger (Recent 20 Days)`}
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2.5 px-4">{isId ? "Hari" : "Day"}</th>
                    <th className="py-2.5 px-3">{isId ? "Tanggal" : "Date"}</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Volume" : "Volume"}</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Pend. Kotor" : "Gross Rev"}</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Diskon" : "Discounts"}</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Pend. Bersih" : "Net Rev"}</th>
                    <th className="py-2.5 px-4 text-right">{isId ? "Rata Tiket" : "Avg Ticket"}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...filteredPnl].reverse().slice(0, 20).map((d) => (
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
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <div>
                    <h2 className="font-serif text-xl">
                      {isLogistics
                        ? isId
                          ? "Matriks Retensi Mingguan Akun Pengirim"
                          : "Weekly Repeat Shipper Retention Matrix"
                        : isId
                        ? `Matriks Retensi Kohort Akuisisi Mingguan (${allCohortWeeks.length} Kohort)`
                        : `Weekly Acquisition Cohort Retention Matrix (${allCohortWeeks.length} Cohorts)`}
                    </h2>
                    <p className="text-xs" style={{ color: theme.muted }}>
                      {isId
                        ? "Persentase kohort mingguan yang aktif kembali pada minggu simulasi berikutnya (0% = aktif nol, — = minggu belum berjalan)."
                        : "Percentage of each weekly cohort placing orders in subsequent simulation weeks (0% = zero active, — = future unelapsed period)."}
                    </p>
                  </div>
                  {!isLogistics && allCohortWeeks.length > 16 && (
                    <div className="flex items-center gap-1.5 text-[11px] font-mono">
                      <button
                        type="button"
                        onClick={() => setCohortViewMode("recent16")}
                        className="px-2.5 py-1 border cursor-pointer"
                        style={{
                          borderColor: cohortViewMode === "recent16" ? theme.accent : theme.border,
                          backgroundColor: cohortViewMode === "recent16" ? theme.headerBg : "#FFFFFF",
                          fontWeight: cohortViewMode === "recent16" ? 600 : 400,
                        }}
                      >
                        {isId ? "16 Kohort Terakhir" : "Recent 16 Cohorts"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCohortViewMode("all")}
                        className="px-2.5 py-1 border cursor-pointer"
                        style={{
                          borderColor: cohortViewMode === "all" ? theme.accent : theme.border,
                          backgroundColor: cohortViewMode === "all" ? theme.headerBg : "#FFFFFF",
                          fontWeight: cohortViewMode === "all" ? 600 : 400,
                        }}
                      >
                        {isId ? `Semua (${allCohortWeeks.length})` : `All (${allCohortWeeks.length})`}
                      </button>
                    </div>
                  )}
                </div>
                {cohortWeeks.length === 0 ? (
                  <p className="text-xs font-mono" style={{ color: theme.muted }}>
                    {isId
                      ? "Majukan beberapa hari simulasi untuk mengisi kohort retensi mingguan."
                      : "Advance more days to populate weekly retention cohorts."}
                  </p>
                ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                        <th className="py-2.5 px-3">{isId ? "Kohort" : "Cohort"}</th>
                        <th className="py-2.5 px-3 text-right">{isId ? "Ukuran" : "Size"}</th>
                        {Array.from({ length: maxOffset + 1 }, (_, w) => (
                          <th key={w} className="py-2.5 px-3 text-center">
                            {isId ? `M+${w}` : `Wk +${w}`}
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
                            <td className="py-2.5 px-3 font-mono font-medium">
                              {isId ? `Minggu ${cw}` : `Week ${cw}`}
                            </td>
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
                              const isZero = pct <= 0;
                              const bgOpacity = Math.min(0.85, Math.max(0.1, pct / 100));
                              return (
                                <td
                                  key={w}
                                  className="py-2.5 px-3 text-center font-mono tabular-nums border border-[#F7F4EE]"
                                  style={{
                                    backgroundColor: isZero
                                      ? "#F4EFE8"
                                      : `rgba(35, 94, 69, ${bgOpacity})`,
                                    color: isZero
                                      ? "#8C7A6B"
                                      : bgOpacity > 0.45
                                      ? "#FFFFFF"
                                      : "#1C1714",
                                  }}
                                  title={`${cell.active_customers}/${size} ${isId ? "aktif" : "active"} · ${localeUsd(cell.cohort_revenue)}`}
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

            {!isBanking && !isLogistics && acqChartRows.length > 0 && (
              <section
                className="bg-white border p-5"
                style={{ borderColor: theme.border }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h2 className="font-serif text-lg">
                      {isId
                        ? "Tren Akuisisi Pelanggan Baru per Minggu (24 Minggu Terakhir)"
                        : "Weekly New Customer Acquisition Trend (Last 24 Weeks)"}
                    </h2>
                    <p className="text-xs" style={{ color: theme.muted }}>
                      {isId
                        ? `Total kumulatif pelanggan unik brand: ${localeNum(acqChartRows[acqChartRows.length - 1]?.cumulative_customers ?? 0)} pelanggan`
                        : `Cumulative unique brand customers: ${localeNum(acqChartRows[acqChartRows.length - 1]?.cumulative_customers ?? 0)}`}
                    </p>
                  </div>
                </div>
                <svg viewBox="0 0 760 140" className="w-full h-36">
                  <line x1={32} x2={748} y1={110} y2={110} stroke={theme.muted} />
                  {acqChartRows.map((w, i) => {
                    const slot = (748 - 40) / Math.max(1, acqChartRows.length);
                    const bw = Math.max(6, slot * 0.62);
                    const x0 = 40 + i * slot + (slot - bw) / 2;
                    const h = (w.new_customers / maxNewCustWeek) * 88;
                    return (
                      <g key={w.cohort_week}>
                        <rect
                          x={x0}
                          y={110 - h}
                          width={bw}
                          height={Math.max(2, h)}
                          fill={theme.accent}
                        >
                          <title>{`Week ${w.cohort_week}: +${w.new_customers} new (Cum: ${w.cumulative_customers})`}</title>
                        </rect>
                        {(acqChartRows.length <= 12 || i % 2 === 0) && (
                          <text
                            x={x0 + bw / 2}
                            y={128}
                            textAnchor="middle"
                            fontSize="9"
                            fill="#5C4B3E"
                            fontFamily="monospace"
                          >
                            W{w.cohort_week}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </section>
            )}

            {!isBanking && !isLogistics && rfmFiltered.length > 0 && (
              <section
                className="bg-white border overflow-x-auto"
                style={{ borderColor: theme.border }}
              >
                <div
                  className="px-5 py-3.5 border-b font-serif text-lg"
                  style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}
                >
                  {isId
                    ? "Segmentasi Perilaku RFM (v_brand_customer_rfm)"
                    : "Behavioral RFM Segmentation (v_brand_customer_rfm)"}
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                      <th className="py-2.5 px-4">{isId ? "Segmen RFM" : "RFM Segment"}</th>
                      <th className="py-2.5 px-3 text-right">{isId ? "Pelanggan" : "Customers"}</th>
                      <th className="py-2.5 px-3 text-right">{isId ? "Rata Order" : "Avg Orders"}</th>
                      <th className="py-2.5 px-3 text-right">{isId ? "Rata LTV" : "Avg LTV"}</th>
                      <th className="py-2.5 px-3 text-right">{isId ? "Rata Recency" : "Avg Recency"}</th>
                      <th className="py-2.5 px-3 text-right">{isId ? "Pangsa Pend." : "Rev Share"}</th>
                      <th className="py-2.5 px-4 text-right">{isId ? "Total Pendapatan" : "Total Revenue"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rfmFiltered.map((r) => (
                      <tr key={r.rfm_segment} className="border-b" style={{ borderColor: theme.headerBg }}>
                        <td className="py-2.5 px-4 font-medium">{r.rfm_segment}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{localeNum(r.customer_count)}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{r.avg_orders.toFixed(1)}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{localeUsd(r.avg_ltv)}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{r.avg_recency_days.toFixed(1)}d</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{r.revenue_share_pct.toFixed(1)}%</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">{localeUsd(r.total_revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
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
                    ? isId
                      ? "Kinerja Kohort Risiko Debitur"
                      : "Borrower Risk Cohort Performance"
                    : isLogistics
                    ? isId
                      ? "Volume & Kesehatan SLA Pengirim"
                      : "Sender Account Volume & SLA Health"
                    : isId
                    ? "LTV & Risiko Churn per Segmen Persona"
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
                    ? isId
                      ? "Distribusi Status Portofolio Kredit"
                      : "Loan Portfolio Status Distribution"
                    : isLogistics
                    ? isId
                      ? "Distribusi Latensi Pengiriman"
                      : "Delivery Latency Distribution"
                    : isId
                    ? "Distribusi Frekuensi Pembelian"
                    : "Purchase Frequency Distribution"}
                </h2>
                <div className="space-y-3">
                  {extras.frequencyBuckets.map((b) => {
                    const pct =
                      typeof b.share_pct === "number"
                        ? b.share_pct
                        : totalFreqCount > 0
                        ? (b.count / totalFreqCount) * 100
                        : 0;
                    const barW = (b.count / maxFreqCount) * 100;
                    return (
                      <div key={b.label} className="text-xs">
                        <div className="flex justify-between font-mono mb-1">
                          <span>{b.label}</span>
                          <span>
                            {localeNum(b.count)} ({pct.toFixed(1)}%)
                            {typeof b.revenue_share_pct === "number" && (
                              <span className="ml-1.5 text-[10px]" style={{ color: theme.muted }}>
                                · {b.revenue_share_pct.toFixed(1)}% {isId ? "pend." : "rev"}
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="h-2.5" style={{ backgroundColor: theme.headerBg }}>
                          <div
                            className="h-full transition-all"
                            style={{ width: `${Math.max(b.count > 0 ? 3 : 0, barW)}%`, backgroundColor: theme.ink }}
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
                  className="bg-white border p-5"
                  style={{ borderColor: theme.border }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div>
                      <h2 className="font-serif text-lg">
                        {isId
                          ? "Perbandingan Kontribusi Laba per Produk"
                          : "Product Contribution Profit & Margin Comparison"}
                      </h2>
                      <p className="text-xs" style={{ color: theme.muted }}>
                        {selectedCategory === "all"
                          ? isId
                            ? `Menampilkan ${filteredProducts.length} SKU aktif`
                            : `Showing all ${filteredProducts.length} active SKUs`
                          : isId
                          ? `Kategori: ${formatLabel(selectedCategory)} (${filteredProducts.length} SKU)`
                          : `Category: ${formatLabel(selectedCategory)} (${filteredProducts.length} SKUs)`}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {filteredProducts.map((p) => {
                      const pctW = Math.max(2, (Math.max(0, p.contribution_profit) / maxProdProfit) * 100);
                      return (
                        <div key={`bar-${p.sku}`} className="text-xs">
                          <div className="flex justify-between font-mono mb-1 gap-2">
                            <span className="truncate font-medium">
                              {p.product_name}{" "}
                              <span style={{ color: theme.muted }}>({formatLabel(p.category)})</span>
                            </span>
                            <span className="shrink-0 tabular-nums">
                              {localeUsd(p.contribution_profit)} · {p.realized_margin_pct.toFixed(1)}%{" "}
                              {p.revenue_share_pct > 0 && `(${p.revenue_share_pct.toFixed(1)}% ${isId ? "pangsa" : "share"})`}
                            </span>
                          </div>
                          <div className="h-2.5" style={{ backgroundColor: theme.headerBg }}>
                            <div
                              className="h-full"
                              style={{ width: `${pctW}%`, backgroundColor: "#235E45" }}
                            />
                          </div>
                        </div>
                      );
                    })}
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
                    {isId
                      ? "Peringkat Profitabilitas & Margin Kontribusi Produk"
                      : "Product Contribution Margin & Profitability Ranking"}
                  </div>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                        <th className="py-3 px-4">SKU</th>
                        <th className="py-3 px-3">{isId ? "Produk" : "Product"}</th>
                        <th className="py-3 px-3">{isId ? "Kategori" : "Category"}</th>
                        <th className="py-3 px-3 text-right">{isId ? "Unit Terjual" : "Units Sold"}</th>
                        <th className="py-3 px-3 text-right">{isId ? "Penjualan Kotor" : "Gross Sales"}</th>
                        <th className="py-3 px-3 text-right">{isId ? "Total HPP" : "Total COGS"}</th>
                        <th className="py-3 px-3 text-right">{isId ? "Laba Kontribusi" : "Contribution Profit"}</th>
                        <th className="py-3 px-3 text-right">{isId ? "Margin" : "Margin %"}</th>
                        <th className="py-3 px-4 text-right">{isId ? "Pangsa" : "Rev Share"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredProducts.map((p) => (
                        <tr key={p.sku} className="border-b" style={{ borderColor: theme.headerBg }}>
                          <td className="py-2.5 px-4 font-mono" style={{ color: theme.muted }}>{p.sku}</td>
                          <td className="py-2.5 px-3 font-medium">{p.product_name}</td>
                          <td className="py-2.5 px-3" style={{ color: theme.muted }}>{formatLabel(p.category)}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">{localeNum(p.units_sold)}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{localeUsd(p.gross_sales)}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums" style={{ color: theme.muted }}>{localeUsd(p.total_cogs)}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#235E45]">
                            {localeUsd(p.contribution_profit)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{p.realized_margin_pct.toFixed(1)}%</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">{p.revenue_share_pct.toFixed(1)}%</td>
                        </tr>
                      ))}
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
                  {isId
                    ? "Konsumsi Bahan Baku FIFO & Rincian Susut"
                    : "Ingredient Consumption & Spoilage Breakdown (FIFO)"}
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
                    {isId ? "Ringkasan Stok per Ukuran (S / M / L / XL)" : "Size Pool Summary (S / M / L / XL)"}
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
                    {isId ? "Alasan Retur & Disposisi Stok" : "Return Reasons & Disposition"}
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
                    {isId ? "Kapasitas Armada Harian & Log SLA" : "Daily Fleet Capacity & SLA Log"}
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
                    {isId ? "Ekonomi Rute (BBM, Upah Kurir & Waktu Rata-Rata)" : "Route Economics (Fuel, Driver Pay & Avg Delivery Time)"}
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
                  className="bg-white border p-5"
                  style={{ borderColor: theme.border }}
                >
                  <h2 className="font-serif text-lg mb-3">
                    {isId ? "Perbandingan Margin & SLA per Zona Rute" : "Route Zone Margin & SLA Comparison"}
                  </h2>
                  <div className="space-y-2.5 text-xs">
                    {extras.logisticsRoutes.map((rt) => {
                      const maxMargin = Math.max(1, ...extras.logisticsRoutes.map((x) => Math.max(0, x.route_margin)));
                      const barW = Math.max(4, (Math.max(0, rt.route_margin) / maxMargin) * 100);
                      return (
                        <div key={`rbar-${rt.route_code}`}>
                          <div className="flex justify-between font-mono mb-1">
                            <span>
                              <strong>{rt.route_code}</strong> · {rt.zone_name}
                            </span>
                            <span>
                              {localeUsd(rt.route_margin)} · {rt.on_time_rate_pct.toFixed(1)}% SLA
                            </span>
                          </div>
                          <div className="h-2.5" style={{ backgroundColor: theme.headerBg }}>
                            <div
                              className="h-full"
                              style={{
                                width: `${barW}%`,
                                backgroundColor: rt.on_time_rate_pct >= 90 ? "#235E45" : theme.accent,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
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
                  {isId
                    ? "Log Keputusan Underwriting Kredit SME (25 Pengajuan Terbaru)"
                    : "SME Credit Underwriting Decision Log (Recent 25 Applications)"}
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
                  {isBanking
                    ? isId
                      ? "Pendapatan MDR Grup"
                      : "Group MDR Income"
                    : isLogistics
                    ? isId
                      ? "Pendapatan Kirim"
                      : "Shipping Revenue"
                    : isId
                    ? "Diskon Promo"
                    : "Promo Discounts"}
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums" style={{ color: theme.accent }}>
                  {isBanking ? localeUsd(extras.bankFeeMetrics.mdr_income) : isLogistics ? localeUsd(netRev) : localeUsd(discounts)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isBanking
                    ? isId
                      ? "Biaya Provisi Kredit"
                      : "Origination Fees"
                    : isId
                    ? "Belanja Iklan"
                    : "Marketing Ad Spend"}
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                  {isBanking ? localeUsd(extras.bankFeeMetrics.origination_fees) : localeUsd(marketingSpend)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isBanking
                    ? isId
                      ? "Bunga Bersih (Kredit − DPK)"
                      : "Net Interest (Loan − Dep)"
                    : isId
                    ? "Tuas Harga Aktif"
                    : "Active Price Lever"}
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#235E45]">
                  {isBanking
                    ? localeUsd(extras.bankFeeMetrics.loan_interest - extras.bankFeeMetrics.deposit_interest)
                    : `×${params.price_multiplier.toFixed(2)} (${params.promo_discount_pct}% off)`}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isBanking
                    ? isId
                      ? "Pemulihan / Provisi"
                      : "Recoveries / Provisions"
                    : isId
                    ? "% Diskon dari Bruto"
                    : "Discount % of Gross"}
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                  {isBanking
                    ? `${localeUsd(extras.bankFeeMetrics.recoveries, 0)} / ${localeUsd(extras.bankFeeMetrics.provisions, 0)}`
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
                  ? isId
                    ? "Trajektori Acquiring & Bunga (Per 10 Hari)"
                    : "10-Day Acquiring & Interest Trajectory"
                  : isLogistics
                  ? isId
                    ? "Efisiensi Pertumbuhan Armada & 3PL (Per 10 Hari)"
                    : "10-Day 3PL & Fleet Growth Efficiency"
                  : isId
                  ? "ROI Promosi & Pemasaran Komersial (Per 10 Hari)"
                  : "10-Day Commercial Promotion & Marketing ROI"}
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-3 px-4">{isId ? "Rentang" : "Window"}</th>
                    <th className="py-3 px-3 text-right">{isId ? "Volume" : "Volume"}</th>
                    <th className="py-3 px-3 text-right">{isId ? "Pend. Kotor" : "Gross Rev"}</th>
                    <th className="py-3 px-3 text-right">{isId ? "Diskon" : "Discounts"}</th>
                    <th className="py-3 px-3 text-right">{isId ? "Iklan" : "Mkt Spend"}</th>
                    <th className="py-3 px-3 text-right">{isId ? "Pend. Bersih" : "Net Rev"}</th>
                    <th className="py-3 px-4 text-right">{isId ? "Laba Bersih" : "Net Profit"}</th>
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
                    {isId
                      ? "Laporan Laba Rugi Akrual (Rentang Terpilih)"
                      : "Accrual Income Statement (Selected Window)"}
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
                    <span className="font-sans" style={{ color: theme.muted }}>{isId ? "Pendapatan Kotor" : "Gross Revenue"}</span>
                    <span>{localeUsd(grossRev)}</span>
                  </div>
                  <div className="py-2.5 flex justify-between" style={{ color: theme.accent }}>
                    <span className="font-sans">{isId ? "Dikurangi: Diskon" : "Less: Discounts"}</span>
                    <span>-{localeUsd(discounts)}</span>
                  </div>
                  <div className="py-2.5 flex justify-between font-semibold px-2" style={{ backgroundColor: theme.surfaceMuted }}>
                    <span className="font-sans">{t.common.netRevenue}</span>
                    <span>{localeUsd(netRev)}</span>
                  </div>
                  <div className="py-2.5 flex justify-between" style={{ color: theme.muted }}>
                    <span className="font-sans">
                      {isBanking
                        ? isId
                          ? "Dikurangi: Biaya Dana (Bunga DPK)"
                          : "Less: Cost of Funds (Deposit Interest)"
                        : isId
                        ? "Dikurangi: Beban Pokok (HPP/COGS)"
                        : "Less: Cost of Goods Sold (COGS)"}
                    </span>
                    <span>-{localeUsd(cogs)}</span>
                  </div>
                  <div className="py-2.5 flex justify-between font-semibold px-2" style={{ backgroundColor: theme.surfaceMuted }}>
                    <span className="font-sans">{t.common.grossProfit} ({grossMargin.toFixed(1)}%)</span>
                    <span>{localeUsd(grossProfit)}</span>
                  </div>
                  <div className="py-2.5 flex justify-between text-[#B5382A]">
                    <span className="font-sans">
                      {isBanking
                        ? isId
                          ? "Dikurangi: Provisi Kerugian Kredit"
                          : "Less: Loan Loss Provisions"
                        : isClothing
                        ? isId
                          ? "Dikurangi: Retur & Write-Off"
                          : "Less: Apparel Returns & Write-Off"
                        : isId
                        ? "Dikurangi: Susut Bahan / Kerugian"
                        : "Less: Perishable Spoilage / Losses"}
                    </span>
                    <span>-{localeUsd(waste)}</span>
                  </div>
                  <div className="py-2 flex justify-between text-xs pl-3" style={{ color: theme.muted }}>
                    <span className="font-sans">{isId ? "OpEx — Tenaga Kerja & Gaji" : "OpEx — Labor & Payroll"}</span>
                    <span>-{localeUsd(labor)}</span>
                  </div>
                  <div className="py-2 flex justify-between text-xs pl-3" style={{ color: theme.muted }}>
                    <span className="font-sans">{isId ? "OpEx — Sewa & Overhead" : "OpEx — Rent & Overhead"}</span>
                    <span>-{localeUsd(rent)}</span>
                  </div>
                  <div className="py-2 flex justify-between text-xs pl-3" style={{ color: theme.muted }}>
                    <span className="font-sans">{isId ? "OpEx — Pemasaran" : "OpEx — Marketing Spend"}</span>
                    <span>-{localeUsd(marketingSpend)}</span>
                  </div>
                  <div className="py-2 flex justify-between text-xs pl-3" style={{ color: theme.muted }}>
                    <span className="font-sans">{isId ? "OpEx — Pengiriman Inter-Company" : "OpEx — Inter-Company Shipping"}</span>
                    <span>-{localeUsd(shippingExp)}</span>
                  </div>
                  <div className="py-2 flex justify-between text-xs pl-3" style={{ color: theme.muted }}>
                    <span className="font-sans">{isId ? "OpEx — Biaya Bank MDR" : "OpEx — Bank MDR & Fees"}</span>
                    <span>-{localeUsd(bankExp)}</span>
                  </div>
                  <div className="py-3 flex justify-between font-semibold text-base px-2" style={{ backgroundColor: theme.headerBg }}>
                    <span className="font-sans">{t.common.netProfit} ({netMargin.toFixed(1)}%)</span>
                    <span className={netProfit >= 0 ? "text-[#235E45]" : "text-[#B5382A]"}>
                      {localeUsd(netProfit)}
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
                    {isId ? "Struktur Beban & HPP (% dari Pendapatan)" : "Cost & Expense Structure (% of Net Rev)"}
                  </h2>
                  <div className="space-y-2.5 text-xs">
                    {[
                      { label: isBanking ? (isId ? "Biaya Dana DPK" : "Cost of Funds") : "COGS / HPP", val: cogs, color: "#1C1714" },
                      { label: isId ? "Susut / Retur / Provisi" : "Waste / Prov / Returns", val: waste, color: "#B5382A" },
                      { label: isId ? "Tenaga Kerja" : "Labor", val: labor, color: "#B45F24" },
                      { label: isId ? "Sewa & Overhead" : "Rent & Overhead", val: rent, color: "#5C4B3E" },
                      { label: isId ? "Pemasaran" : "Marketing", val: marketingSpend, color: "#8C7A6B" },
                      { label: isId ? "Kirim & Bank MDR (IC)" : "Shipping & MDR (IC)", val: shippingExp + bankExp, color: "#235E45" },
                    ].map((row) => {
                      const pct = netRev > 0 ? (row.val / netRev) * 100 : 0;
                      return (
                        <div key={row.label}>
                          <div className="flex justify-between font-mono mb-1">
                            <span>{row.label}</span>
                            <span>
                              {localeUsd(row.val)} ({pct.toFixed(1)}%)
                            </span>
                          </div>
                          <div className="h-2" style={{ backgroundColor: theme.headerBg }}>
                            <div
                              className="h-full"
                              style={{ width: `${Math.min(100, Math.max(pct > 0 ? 2 : 0, pct))}%`, backgroundColor: row.color }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div
                  className="bg-white border p-6"
                  style={{ borderColor: theme.border }}
                >
                  <h2 className="font-serif text-xl mb-4">
                    {isId
                      ? `Rekonsiliasi Arus Kas (Hari 0 → Hari ${pnlHistory.length})`
                      : `Cash Flow & Ledger Bridge (Day 0 → Day ${pnlHistory.length})`}
                  </h2>
                  <div className="divide-y text-sm font-mono tabular-nums" style={{ borderColor: theme.border }}>
                    <div className="py-2.5 flex justify-between">
                      <span className="font-sans" style={{ color: theme.muted }}>{isId ? "Modal Awal" : "Opening Capital"}</span>
                      <span>{localeUsd(brand.opening_cash)}</span>
                    </div>
                    <div className="py-2.5 flex justify-between text-[#235E45]">
                      <span className="font-sans">+ {isId ? "Pendapatan Bersih (Rentang)" : "Net Revenue (Window)"}</span>
                      <span>+{localeUsd(netRev)}</span>
                    </div>
                    <div className="py-2.5 flex justify-between text-[#B5382A]">
                      <span className="font-sans">− {isId ? "HPP & Kerugian Langsung" : "Direct COGS & Losses"}</span>
                      <span>-{localeUsd(cogs + waste)}</span>
                    </div>
                    <div className="py-2.5 flex justify-between text-[#B5382A]">
                      <span className="font-sans">− {isId ? "Beban Operasional" : "Operating Expenses Paid"}</span>
                      <span>-{localeUsd(totalOpex)}</span>
                    </div>
                    <div className="py-3 flex justify-between font-semibold text-base px-2" style={{ backgroundColor: theme.headerBg }}>
                      <span className="font-sans">{isId ? "Saldo Kas Akhir (Saat Ini)" : "Current Ending Cash Balance"}</span>
                      <span>{localeUsd(brand.cash_balance)}</span>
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
              <h2 className="font-serif text-xl mb-3">
                {isId
                  ? `Buku Besar Keuangan Harian (${filteredPnl.length} hari)`
                  : `Daily Financial Ledger (${filteredPnl.length} days)`}
              </h2>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2 pr-3">{isId ? "Hari" : "Day"}</th>
                    <th className="py-2 pr-3 text-right">{isId ? "Pend. Bersih" : "Net Rev"}</th>
                    <th className="py-2 pr-3 text-right">{isId ? "HPP" : "COGS"}</th>
                    <th className="py-2 pr-3 text-right">{isId ? "Susut/Rugi" : "Waste/Loss"}</th>
                    <th className="py-2 pr-3 text-right">{isId ? "Gaji" : "Labor"}</th>
                    <th className="py-2 pr-3 text-right">{isId ? "Sewa" : "Rent"}</th>
                    <th className="py-2 pr-3 text-right">{isId ? "Beban IC" : "IC Exp"}</th>
                    <th className="py-2 text-right">{isId ? "Laba Bersih" : "Net Profit"}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...filteredPnl].reverse().slice(0, 60).map((p) => (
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
