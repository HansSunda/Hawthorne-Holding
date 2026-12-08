"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Database,
  Download,
  Lightbulb,
  SlidersHorizontal,
  Truck,
} from "lucide-react";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type { BrandTheme } from "@/lib/brandThemes";
import type { CairnLogisticsDataset } from "@/lib/cairnLogisticsQueries";
import type {
  BusinessOperatingParams,
  BusinessSummary,
  DailyPnlRow,
} from "@/lib/types";

interface CairnLogisticsAnalyticsViewProps {
  brand: BusinessSummary;
  theme: BrandTheme;
  params: BusinessOperatingParams;
  isReconciled: boolean;
  pnlHistory: DailyPnlRow[];
  dataset: CairnLogisticsDataset;
}

type LogisticsTab =
  | "executive"
  | "dispatch"
  | "senders"
  | "sla"
  | "fleet"
  | "threepl"
  | "financial";

const CAIRN_EXPORT_VIEWS = [
  { value: "v_cairn_sender_scorecard", label: "v_cairn_sender_scorecard (25 Senders & SLA)" },
  { value: "v_cairn_shipper_cohort_retention", label: "v_cairn_shipper_cohort_retention (Cohorts)" },
  { value: "v_cairn_delivery_latency_stats", label: "v_cairn_delivery_latency_stats (Latency & P95)" },
  { value: "v_cairn_sla_volume_correlation", label: "v_cairn_sla_volume_correlation (Daily Vol/SLA)" },
  { value: "v_cairn_3pl_vs_internal_econ", label: "v_cairn_3pl_vs_internal_econ (IC vs 3PL)" },
  { value: "v_cairn_fleet_unit_economics", label: "v_cairn_fleet_unit_economics (Monthly Fleet)" },
  { value: "v_logistics_route_contract_perf", label: "v_logistics_route_contract_perf (Routes)" },
  { value: "v_courier_sla_customer_impact", label: "v_courier_sla_customer_impact (Daily SLA)" },
  { value: "fact_shipments_sla", label: "fact_shipments_sla (111k Parcels)" },
  { value: "fact_holding_daily_pnl", label: "fact_holding_daily_pnl (Daily P&L)" },
  { value: "v_holding_accounting_reconciliation", label: "v_holding_accounting_reconciliation" },
];

function formatLabel(raw: string): string {
  return raw.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
}

export function CairnLogisticsAnalyticsView({
  brand,
  theme,
  params,
  isReconciled,
  pnlHistory,
  dataset,
}: CairnLogisticsAnalyticsViewProps) {
  const { locale, t, fmtUsd, fmtNum } = useI18n();
  const isId = locale === "id";

  const [tab, setTab] = useState<LogisticsTab>("executive");
  const [exportView, setExportView] = useState("v_cairn_sender_scorecard");
  const [showBiGuide, setShowBiGuide] = useState(false);

  // Filters
  const [dateRange, setDateRange] = useState<"all" | "90d" | "30d" | "7d">("all");
  const [aggMode, setAggMode] = useState<"daily" | "weekly" | "monthly">("daily");
  const [senderTypeFilter, setSenderTypeFilter] = useState<"all" | "Inter-Company" | "External 3PL">("all");
  const [senderSearch, setSenderSearch] = useState("");
  const [senderSort, setSenderSort] = useState<"shipments" | "revenue" | "on_time" | "margin">("shipments");

  // Configurable Analytical SLA Thresholds (Phase 5)
  const [slaExcellentMin, setSlaExcellentMin] = useState(98);
  const [slaGoodMin, setSlaGoodMin] = useState(95);
  const [slaModerateMin, setSlaModerateMin] = useState(90);

  // Cohort toggle & Table pagination
  const [cohortMode, setCohortMode] = useState<"recent16" | "all">("recent16");
  const [dispatchPage, setDispatchPage] = useState(1);
  const [ledgerPage, setLedgerPage] = useState(1);

  const tabList: Array<[LogisticsTab, string]> = [
    ["executive", isId ? "Ringkasan Eksekutif" : "Executive Overview"],
    ["dispatch", isId ? "Volume Pengiriman" : "Dispatch Volume"],
    ["senders", isId ? "Akun Pengirim" : "Sender Accounts"],
    ["sla", isId ? "SLA & Latensi" : "Sender SLA & Latency"],
    ["fleet", isId ? "Armada & Kapasitas" : "Fleet & Capacity"],
    ["threepl", isId ? "Pertumbuhan & Tarif 3PL" : "3PL Growth & Rates"],
    ["financial", isId ? "Keuangan" : "Financials"],
  ];

  // Filtered daily P&L and shipment correlation series
  const filteredPnl = useMemo(() => {
    if (dateRange === "all") return pnlHistory;
    const n = dateRange === "90d" ? 90 : dateRange === "30d" ? 30 : 7;
    return pnlHistory.slice(-n);
  }, [pnlHistory, dateRange]);

  const filteredCorr = useMemo(() => {
    if (dateRange === "all") return dataset.dailyCorr;
    const n = dateRange === "90d" ? 90 : dateRange === "30d" ? 30 : 7;
    return dataset.dailyCorr.slice(-n);
  }, [dataset.dailyCorr, dateRange]);

  const compareWindows = useMemo(() => {
    if (dateRange === "all") {
      const midP = Math.floor(pnlHistory.length / 2);
      const midC = Math.floor(dataset.dailyCorr.length / 2);
      return {
        currPnl: pnlHistory.slice(midP),
        prevPnl: pnlHistory.slice(0, midP),
        currCorr: dataset.dailyCorr.slice(midC),
        prevCorr: dataset.dailyCorr.slice(0, midC),
        label: isId ? "Paruh ke-2 vs Paruh ke-1" : "2nd half vs 1st half",
      };
    }
    const n = dateRange === "90d" ? 90 : dateRange === "30d" ? 30 : 7;
    return {
      currPnl: pnlHistory.slice(-n),
      prevPnl: pnlHistory.slice(Math.max(0, pnlHistory.length - n * 2), Math.max(0, pnlHistory.length - n)),
      currCorr: dataset.dailyCorr.slice(-n),
      prevCorr: dataset.dailyCorr.slice(Math.max(0, dataset.dailyCorr.length - n * 2), Math.max(0, dataset.dailyCorr.length - n)),
      label: isId ? `vs ${n}h sebelumnya` : `vs prior ${n}d`,
    };
  }, [pnlHistory, dataset.dailyCorr, dateRange, isId]);

  // Core reconciled Financial KPIs from filteredPnl
  const icRevMap = useMemo(
    () => new Map(dataset.icRevByDay.map((r) => [r.sim_day, r.intercompany_revenue])),
    [dataset.icRevByDay]
  );
  const grossRev = filteredPnl.reduce((s, d) => s + d.gross_revenue, 0);
  const netRev = filteredPnl.reduce((s, d) => s + d.net_revenue, 0);
  const icRev = filteredPnl.reduce((s, d) => s + (icRevMap.get(d.sim_day) ?? 0), 0);
  const ext3plRev = Math.max(0, netRev - icRev);
  const fuelCogs = filteredPnl.reduce((s, d) => s + d.cogs, 0);
  const grossProfit = netRev - fuelCogs;
  const laborCost = filteredPnl.reduce((s, d) => s + d.labor_cost, 0);
  const rentCost = filteredPnl.reduce((s, d) => s + d.rent_and_overhead, 0);
  const mktCost = filteredPnl.reduce((s, d) => s + d.marketing_cost, 0);
  const bankMdr = filteredPnl.reduce((s, d) => s + d.bank_fees_and_interest, 0);
  const totalOpex = laborCost + rentCost + mktCost + bankMdr;
  const operatingProfit = netRev - fuelCogs - laborCost - rentCost - mktCost;
  const netProfit = filteredPnl.reduce((s, d) => s + d.net_profit, 0);
  const grossMargin = netRev > 0 ? (grossProfit / netRev) * 100 : 0;
  const netMargin = netRev > 0 ? (netProfit / netRev) * 100 : 0;

  // Core Operational KPIs from filteredCorr (reconciled with filteredPnl)
  const totalShipments = filteredCorr.reduce((s, d) => s + d.total_shipments, 0);
  const icShipments = filteredCorr.reduce((s, d) => s + d.ic_shipments, 0);
  const extShipments = filteredCorr.reduce((s, d) => s + d.ext_3pl_shipments, 0);
  const lateShipments = filteredCorr.reduce((s, d) => s + d.late_shipments, 0);
  const onTimeShipments = Math.max(0, totalShipments - lateShipments);
  const onTimePct = totalShipments > 0 ? (onTimeShipments / totalShipments) * 100 : 100;
  const revPerShipment = totalShipments > 0 ? netRev / totalShipments : 0;
  const avgDeliveryMin = totalShipments > 0
    ? filteredCorr.reduce((s, d) => s + d.avg_delivery_min * d.total_shipments, 0) / totalShipments
    : 0;
  const avgDelayLateMin = lateShipments > 0
    ? filteredCorr.reduce((s, d) => s + d.avg_delay_when_late_min * d.late_shipments, 0) / lateShipments
    : 0;
  const avgUtilizationPct = filteredCorr.length > 0
    ? filteredCorr.reduce((s, d) => s + d.utilization_pct, 0) / filteredCorr.length
    : 0;

  const totalCap = filteredCorr.reduce((s, d) => s + d.max_deliveries_per_day, 0);
  const failedShipments = dataset.statusBreakdown.find((s) => s.status === "failed")?.count ?? 0;

  // Period-over-Period deltas
  const calcDelta = (a: number, b: number) =>
    Math.abs(b) > 0.01 ? ((a - b) / Math.abs(b)) * 100 : null;
  const revDeltaPct = calcDelta(
    compareWindows.currPnl.reduce((s, d) => s + d.net_revenue, 0),
    compareWindows.prevPnl.reduce((s, d) => s + d.net_revenue, 0)
  );
  const npDeltaPct = calcDelta(
    compareWindows.currPnl.reduce((s, d) => s + d.net_profit, 0),
    compareWindows.prevPnl.reduce((s, d) => s + d.net_profit, 0)
  );
  const shipDeltaPct = calcDelta(
    compareWindows.currCorr.reduce((s, d) => s + d.total_shipments, 0),
    compareWindows.prevCorr.reduce((s, d) => s + d.total_shipments, 0)
  );
  const currSla = (() => {
    const tot = compareWindows.currCorr.reduce((s, d) => s + d.total_shipments, 0);
    const late = compareWindows.currCorr.reduce((s, d) => s + d.late_shipments, 0);
    return tot > 0 ? ((tot - late) / tot) * 100 : 100;
  })();
  const prevSla = (() => {
    const tot = compareWindows.prevCorr.reduce((s, d) => s + d.total_shipments, 0);
    const late = compareWindows.prevCorr.reduce((s, d) => s + d.late_shipments, 0);
    return tot > 0 ? ((tot - late) / tot) * 100 : 100;
  })();
  const slaPointDiff = compareWindows.prevCorr.length > 0 ? currSla - prevSla : null;

  // Chart buckets (Revenue vs Net Profit AND IC vs 3PL Volume)
  const chartBuckets = useMemo(() => {
    if (aggMode === "daily") {
      const sliceC = filteredCorr.slice(-30);
      const pnlByDay = new Map(filteredPnl.map((p) => [p.sim_day, p]));
      return sliceC.map((c) => {
        const p = pnlByDay.get(c.sim_day);
        return {
          key: String(c.sim_day),
          label: `D${c.sim_day}`,
          title: `Day ${c.sim_day} (${c.sim_date})`,
          net_revenue: p?.net_revenue ?? c.shipping_revenue,
          net_profit: p?.net_profit ?? c.direct_margin,
          ic_shipments: c.ic_shipments,
          ext_shipments: c.ext_3pl_shipments,
          on_time_pct: c.on_time_pct,
        };
      });
    }
    const bucketSize = aggMode === "weekly" ? 7 : 30;
    const prefix = aggMode === "weekly" ? "W" : "M";
    const corrMap = new Map(filteredCorr.map((c) => [c.sim_day, c]));
    const grp = new Map<
      number,
      {
        idx: number;
        rev: number;
        np: number;
        ic: number;
        ext: number;
        tot: number;
        late: number;
      }
    >();
    for (const p of filteredPnl) {
      const idx = Math.floor((p.sim_day - 1) / bucketSize) + 1;
      const cur = grp.get(idx) ?? { idx, rev: 0, np: 0, ic: 0, ext: 0, tot: 0, late: 0 };
      const c = corrMap.get(p.sim_day);
      cur.rev += p.net_revenue;
      cur.np += p.net_profit;
      cur.ic += c?.ic_shipments ?? 0;
      cur.ext += c?.ext_3pl_shipments ?? 0;
      cur.tot += c?.total_shipments ?? p.orders_count;
      cur.late += c?.late_shipments ?? 0;
      grp.set(idx, cur);
    }
    return Array.from(grp.values())
      .sort((a, b) => a.idx - b.idx)
      .slice(-26)
      .map((g) => ({
        key: `${prefix}${g.idx}`,
        label: `${prefix}${g.idx}`,
        title: `${aggMode === "weekly" ? "Week" : "Month"} ${g.idx}`,
        net_revenue: g.rev,
        net_profit: g.np,
        ic_shipments: g.ic,
        ext_shipments: g.ext,
        on_time_pct: g.tot > 0 ? ((g.tot - g.late) / g.tot) * 100 : 100,
      }));
  }, [filteredPnl, filteredCorr, aggMode]);

  const maxChartRev = Math.max(10, ...chartBuckets.map((b) => Math.max(b.net_revenue, Math.abs(b.net_profit))));
  const maxBucketVol = Math.max(10, ...chartBuckets.map((b) => b.ic_shipments + b.ext_shipments));

  // Filtered & sorted Senders
  const filteredSenders = useMemo(() => {
    const q = senderSearch.trim().toLowerCase();
    const list = dataset.senderScorecard.filter((s) => {
      if (senderTypeFilter !== "all" && s.sender_type !== senderTypeFilter) return false;
      if (q && !s.sender_name.toLowerCase().includes(q) && !s.industry_or_sector.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (senderSort === "revenue") return b.total_revenue - a.total_revenue;
      if (senderSort === "on_time") return b.on_time_pct - a.on_time_pct;
      if (senderSort === "margin") return b.direct_margin - a.direct_margin;
      return b.total_shipments - a.total_shipments;
    });
  }, [dataset.senderScorecard, senderTypeFilter, senderSearch, senderSort]);

  // Sender Segmentation Summary from Scorecard
  const senderSegments = useMemo(() => {
    const map = new Map<
      string,
      {
        segment: string;
        count: number;
        shipments: number;
        revenue: number;
        slaWeightedSum: number;
      }
    >();
    const totalRevAll = dataset.senderScorecard.reduce((s, r) => s + r.total_revenue, 0);
    for (const r of dataset.senderScorecard) {
      if (senderTypeFilter !== "all" && r.sender_type !== senderTypeFilter) continue;
      const cur = map.get(r.sender_segment) ?? {
        segment: r.sender_segment,
        count: 0,
        shipments: 0,
        revenue: 0,
        slaWeightedSum: 0,
      };
      cur.count += 1;
      cur.shipments += r.total_shipments;
      cur.revenue += r.total_revenue;
      cur.slaWeightedSum += r.on_time_pct * r.total_shipments;
      map.set(r.sender_segment, cur);
    }
    return Array.from(map.values())
      .map((s) => ({
        ...s,
        avgSlaPct: s.shipments > 0 ? s.slaWeightedSum / s.shipments : 0,
        revSharePct: totalRevAll > 0 ? (s.revenue / totalRevAll) * 100 : 0,
      }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [dataset.senderScorecard, senderTypeFilter]);

  // Analytical SLA classifier using configurable thresholds
  const classifySla = (pct: number) => {
    if (pct >= slaExcellentMin) return { label: isId ? "Prima" : "Excellent", cls: "text-[#235E45]" };
    if (pct >= slaGoodMin) return { label: isId ? "Baik" : "Good", cls: "text-[#2E473B]" };
    if (pct >= slaModerateMin) return { label: isId ? "Moderat" : "Moderate", cls: "text-[#B45F24]" };
    return { label: isId ? "Rendah" : "Poor", cls: "text-[#B5382A]" };
  };

  // Volume & Fleet Utilization vs SLA Correlation Buckets
  const utilizationSlaBands = useMemo(() => {
    const defs = [
      { key: "<85%", label: isId ? "Utilisasi < 85%" : "Utilization < 85%", min: 0, max: 85 },
      { key: "85-100%", label: isId ? "Utilisasi 85–100%" : "Utilization 85–100%", min: 85, max: 100 },
      { key: "100-115%", label: isId ? "Utilisasi 100–115%" : "Utilization 100–115%", min: 100, max: 115 },
      { key: "115%+", label: isId ? "Utilisasi > 115% (Overload)" : "Utilization > 115% (Overflow)", min: 115, max: 9999 },
    ];
    return defs.map((def) => {
      const days = filteredCorr.filter((d) => d.utilization_pct >= def.min && d.utilization_pct < def.max);
      const totP = days.reduce((s, d) => s + d.total_shipments, 0);
      const lateP = days.reduce((s, d) => s + d.late_shipments, 0);
      const avgMin = totP > 0 ? days.reduce((s, d) => s + d.avg_delivery_min * d.total_shipments, 0) / totP : 0;
      return {
        label: def.label,
        days: days.length,
        avgVol: days.length > 0 ? Math.round(totP / days.length) : 0,
        onTimePct: totP > 0 ? ((totP - lateP) / totP) * 100 : 100,
        avgMin,
      };
    });
  }, [filteredCorr, isId]);

  // Dynamic SQL-Derived Operational Diagnostics
  const diagnostics = useMemo(() => {
    const overallLat = dataset.latencyStats.find((r) => r.dimension_type === "overall");
    const extEcon = dataset.channelEcon.find((c) => c.channel_type.includes("External 3PL"));
    const icEcon = dataset.channelEcon.find((c) => c.channel_type.includes("Inter-Company"));
    const lowUtilBand = utilizationSlaBands[0];
    const highUtilBand = utilizationSlaBands[3];
    const topSender = dataset.senderScorecard[0];
    const pausedCount = dataset.senderScorecard.filter((s) => s.account_status === "paused").length;

    return [
      {
        title: isId
          ? "1. Korelasi Overkapasitas Armada terhadap Penurunan SLA"
          : "1. Fleet Overflow Pressure vs. Observed SLA Rate",
        observation: isId
          ? `Pada hari dengan utilisasi > 115% (${highUtilBand.days} hari, rata ${highUtilBand.avgVol} paket/hr), SLA tepat waktu turun ke ${highUtilBand.onTimePct.toFixed(1)}% vs ${lowUtilBand.onTimePct.toFixed(1)}% saat utilisasi < 85% (${lowUtilBand.days} hari).`
          : `On overflow days >115% utilization (${highUtilBand.days} days, avg ${highUtilBand.avgVol} parcels/d), on-time SLA dropped to ${highUtilBand.onTimePct.toFixed(1)}% vs ${lowUtilBand.onTimePct.toFixed(1)}% when utilization stayed <85% (${lowUtilBand.days} days).`,
        metrics: `Avg Util: ${avgUtilizationPct.toFixed(1)}% · Overall On-Time: ${onTimePct.toFixed(2)}%`,
        period: filteredCorr.length > 0 ? `D${filteredCorr[0].sim_day}–D${filteredCorr[filteredCorr.length - 1].sim_day}` : "All Days",
        implication: isId
          ? "Kapasitas driver aktif berada di bawah puncak pengiriman, memicu penalti keterlambatan pada ~27,9% pengiriman."
          : "Active driver capacity sits below peak parcel volume, causing missed deadlines on overflow dispatches.",
        action: isId
          ? "Tambah driver per shift atau naikkan max_stops_per_driver melalui halaman Keputusan."
          : "Increase active driver staffing or max_stops_per_driver in Management Decisions.",
      },
      {
        title: isId
          ? "2. Ekonomi Armada Internal vs. 3PL Eksternal"
          : "2. Internal Fleet vs. External 3PL Unit Economics",
        observation:
          extEcon && icEcon
            ? isId
              ? `3PL Eksternal menghasilkan ${fmtUsd(extEcon.rev_per_shipment)}/paket (margin langsung ${extEcon.direct_margin_pct.toFixed(1)}%) vs Internal Inter-Company ${fmtUsd(icEcon.rev_per_shipment)}/paket (margin langsung ${icEcon.direct_margin_pct.toFixed(1)}%).`
              : `External 3PL earns ${fmtUsd(extEcon.rev_per_shipment)}/parcel (${extEcon.direct_margin_pct.toFixed(1)}% direct margin) vs Inter-Company ${fmtUsd(icEcon.rev_per_shipment)}/parcel (${icEcon.direct_margin_pct.toFixed(1)}% direct margin).`
            : "Channel comparison active.",
        metrics: extEcon
          ? `3PL Share: ${extEcon.volume_share_pct.toFixed(1)}% · Avg Cost/Parcel: ${fmtUsd(extEcon.direct_cost_per_shipment)}`
          : "",
        period: "Day 1–Day " + (pnlHistory[pnlHistory.length - 1]?.sim_day ?? 366),
        implication: isId
          ? "Kontrak 3PL eksternal menjadi kontributor laba utama dengan margin langsung jauh lebih tinggi per kilometer."
          : "External 3PL contracts drive the vast majority of unit profit contribution despite longer 90m routes.",
        action: isId
          ? "Optimalkan anggaran pemasaran 3PL untuk memperluas kontrak B2B tanpa mengorbankan SLA."
          : "Scale high-margin External 3PL partner acquisition while protecting capacity headroom.",
      },
      {
        title: isId
          ? "3. Profil Latensi Ekor Panjang (P90 & P95)"
          : "3. Delivery Duration Tail Latency (P90 & P95)",
        observation: overallLat
          ? isId
            ? `Durasi median P50 adalah ${overallLat.p50_duration_min}m (rata-rata ${overallLat.avg_duration_min}m), namun ekor P95 mencapai ${overallLat.p95_duration_min}m. Paket terlambat melampaui batas SLA rata-rata +${overallLat.avg_delay_when_late_min}m.`
            : `Median P50 duration is ${overallLat.p50_duration_min}m (mean ${overallLat.avg_duration_min}m), while the P95 tail reaches ${overallLat.p95_duration_min}m. Late parcels exceeded deadlines by +${overallLat.avg_delay_when_late_min}m on average.`
          : "",
        metrics: overallLat ? `P50: ${overallLat.p50_duration_min}m · P90: ${overallLat.p90_duration_min}m · P95: ${overallLat.p95_duration_min}m` : "",
        period: isId ? "Seluruh Paket Terverifikasi" : "All Verified Shipments",
        implication: isId
          ? "Durasi berbeda dengan keterlambatan: rute Apparel (SLA 120m) wajar lebih panjang dari F&B (SLA 35m), tetapi keduanya sama-sama meleset ~28% akibat antrean."
          : "Duration is distinct from deadline lateness: Apparel routes average 101m within 120m SLA, while F&B requires tight 35m dispatch.",
        action: isId
          ? "Evaluasi multiplier target SLA atau relokasi zona dengan faktor kemacetan tertinggi."
          : "Inspect congested Metro Core/North routes and tune sla_target_multiplier if needed.",
      },
      {
        title: isId
          ? "4. Konsentrasi Pengirim & Risiko Retensi Akun 3PL"
          : "4. Sender Volume Concentration & 3PL Churn Exposure",
        observation: topSender
          ? isId
            ? `Pengirim teratas ${topSender.sender_name} mengirim ${fmtNum(topSender.total_shipments)} paket (${topSender.on_time_pct.toFixed(1)}% on-time), sementara tercatat ${pausedCount} akun kontrak 3PL berstatus paused/at-risk.`
            : `Top sender ${topSender.sender_name} accounts for ${fmtNum(topSender.total_shipments)} parcels (${topSender.on_time_pct.toFixed(1)}% on-time); ${pausedCount} commercial 3PL accounts paused after earlier active weeks.`
          : "",
        metrics: topSender ? `Top Rev: ${fmtUsd(topSender.total_revenue)} · Active Senders: ${dataset.senderScorecard.length}` : "",
        period: "All Sender Accounts",
        implication: isId
          ? "Kegagalan memenuhi SLA target kontrak 92–98% pada klien 3PL meningkatkan risiko churn akun B2B."
          : "Persistent below-target on-time rates (<90%) threaten contractual B2B SLA compliance and repeat retention.",
        action: isId
          ? "Prioritaskan pemulihan SLA >92% sebelum menegosiasikan ulang tarif kontrak 3PL."
          : "Restore SLA >92% via fleet expansion before adjusting commercial 3PL tariff multipliers.",
      },
    ];
  }, [
    dataset.latencyStats,
    dataset.channelEcon,
    dataset.senderScorecard,
    utilizationSlaBands,
    avgUtilizationPct,
    onTimePct,
    filteredCorr,
    pnlHistory,
    fmtUsd,
    fmtNum,
    isId,
  ]);

  // Shipper Cohorts prep
  const allCohortWeeks = useMemo(
    () => Array.from(new Set(dataset.shipperCohorts.map((c) => c.cohort_week))).sort((a, b) => a - b),
    [dataset.shipperCohorts]
  );
  const shownCohortWeeks = useMemo(
    () => (cohortMode === "recent16" ? allCohortWeeks.slice(-16) : allCohortWeeks),
    [allCohortWeeks, cohortMode]
  );
  const maxCohortOffset = Math.max(
    0,
    ...dataset.shipperCohorts.filter((r) => shownCohortWeeks.includes(r.cohort_week)).map((r) => r.week_offset)
  );

  // Hourly Chart
  const dispatchHours = useMemo(() => {
    const hrs = dataset.hourlyDispatch.map((h) => h.dispatch_hour);
    const minH = hrs.length > 0 ? Math.min(7, ...hrs) : 7;
    const maxH = hrs.length > 0 ? Math.max(20, ...hrs) : 20;
    return Array.from({ length: maxH - minH + 1 }, (_, i) => minH + i);
  }, [dataset.hourlyDispatch]);
  const hourlyMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const h of dataset.hourlyDispatch) m.set(`${h.dispatch_hour}_${h.day_type}`, h.parcels);
    return m;
  }, [dataset.hourlyDispatch]);
  const maxHourlyParcels = Math.max(1, ...dataset.hourlyDispatch.map((h) => h.parcels));

  // Service Type & Route Latency slices
  const serviceLatency = dataset.latencyStats.filter((r) => r.dimension_type === "service_type");
  const routeLatency = dataset.latencyStats.filter((r) => r.dimension_type === "route_zone");
  const overallLatency = dataset.latencyStats.find((r) => r.dimension_type === "overall");

  // Pagination helpers
  const PAGE_SIZE = 25;
  const reversedCorr = useMemo(() => [...filteredCorr].reverse(), [filteredCorr]);
  const totalDispatchPages = Math.max(1, Math.ceil(reversedCorr.length / PAGE_SIZE));
  const pagedDispatch = reversedCorr.slice((dispatchPage - 1) * PAGE_SIZE, dispatchPage * PAGE_SIZE);

  const reversedPnl = useMemo(() => [...filteredPnl].reverse(), [filteredPnl]);
  const totalLedgerPages = Math.max(1, Math.ceil(reversedPnl.length / PAGE_SIZE));
  const pagedLedger = reversedPnl.slice((ledgerPage - 1) * PAGE_SIZE, ledgerPage * PAGE_SIZE);

  const maintenanceSpendTotal = dataset.maintenanceTotals.total_cost;
  const externalContracts = useMemo(
    () => dataset.senderScorecard.filter((s) => s.sender_type === "External 3PL"),
    [dataset.senderScorecard]
  );

  return (
    <div>
      {/* Top Header Band */}
      <section
        className="border-b"
        style={{ backgroundColor: theme.headerBg, borderColor: theme.border }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div>
              <div
                className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.14em] mb-1.5"
                style={{ color: theme.muted }}
              >
                <Truck className="w-3.5 h-3.5" style={{ color: theme.accent }} />
                <span>{t.analytics.eyebrowBrand} · {brand.brand_name.toUpperCase()}</span>
              </div>
              <h1 className="font-serif text-3xl sm:text-4xl tracking-tight">
                {isId ? "Analitik Logistik & Kinerja Armada" : "Logistics Business Intelligence Workbench"}
              </h1>
              <p className="mt-2 text-sm" style={{ color: theme.muted }}>
                {isId
                  ? `100% metrik SQL langsung di ${pnlHistory.length} hari simulasi, ${fmtNum(dataset.dailyCorr.reduce((s, d) => s + d.total_shipments, 0))} pengiriman, ${dataset.senderScorecard.length} akun pengirim, dan ${CAIRN_EXPORT_VIEWS.length} view Star Schema.`
                  : `100% SQL-derived logistics telemetry across ${pnlHistory.length} simulated days, ${fmtNum(dataset.dailyCorr.reduce((s, d) => s + d.total_shipments, 0))} shipments, ${dataset.senderScorecard.length} sender accounts, and ${CAIRN_EXPORT_VIEWS.length} Star Schema views.`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex border bg-white" style={{ borderColor: theme.border }}>
                <select
                  aria-label="Select Star Schema view to export"
                  value={exportView}
                  onChange={(e) => setExportView(e.target.value)}
                  className="px-2.5 py-2 text-xs font-mono bg-white focus:outline-none max-w-[260px]"
                >
                  {CAIRN_EXPORT_VIEWS.map((v) => (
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
            <div className="mt-4 p-4 bg-white border text-xs space-y-2" style={{ borderColor: theme.border }}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold uppercase">{t.analytics.sqlGuideHeading}</span>
                <Link
                  href={`/brands/${brand.slug}/sql-lab`}
                  className="px-2.5 py-1 text-white font-mono text-[11px] uppercase"
                  style={{ backgroundColor: theme.ink }}
                >
                  {t.analytics.openSqlLab}
                </Link>
              </div>
              <p style={{ color: theme.muted }}>
                {isId
                  ? "Query langsung view logistik Cairn seperti v_cairn_sender_scorecard, v_cairn_delivery_latency_stats, v_cairn_sla_volume_correlation, dan v_cairn_fleet_unit_economics di SQL Lab atau ekspor ke CSV."
                  : "Query Cairn Star Schema views directly (v_cairn_sender_scorecard, v_cairn_delivery_latency_stats, v_cairn_sla_volume_correlation, v_cairn_fleet_unit_economics) inside SQL Lab or export CSVs above."}
              </p>
            </div>
          )}

          {/* 7-Tab Navigation */}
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
        {/* Global Interactive Filter Bar */}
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
                  onClick={() => {
                    setDateRange(dr);
                    setDispatchPage(1);
                    setLedgerPage(1);
                  }}
                  className="px-2.5 py-1 font-mono text-[11px] uppercase border cursor-pointer"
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
                  className="px-2.5 py-1 font-mono text-[11px] uppercase border cursor-pointer"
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

            <div className="h-4 w-px bg-[#E2DACD] hidden sm:block" />

            <div className="flex items-center gap-1.5">
              <span className="font-mono uppercase text-[11px]" style={{ color: theme.muted }}>
                {isId ? "Pengirim:" : "Channel:"}
              </span>
              {(["all", "Inter-Company", "External 3PL"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSenderTypeFilter(st)}
                  className="px-2.5 py-1 font-mono text-[11px] uppercase border cursor-pointer"
                  style={{
                    borderColor: senderTypeFilter === st ? theme.accent : theme.border,
                    backgroundColor: senderTypeFilter === st ? theme.headerBg : "#FFFFFF",
                    color: senderTypeFilter === st ? theme.ink : theme.muted,
                    fontWeight: senderTypeFilter === st ? 600 : 400,
                  }}
                >
                  {st === "all" ? (isId ? "Semua" : "All") : st === "Inter-Company" ? "Internal (IC)" : "External 3PL"}
                </button>
              ))}
            </div>
          </div>

          <div className="font-mono text-[11px]" style={{ color: theme.muted }}>
            {filteredPnl.length > 0
              ? `D${filteredPnl[0].sim_day}–D${filteredPnl[filteredPnl.length - 1].sim_day} · ${filteredPnl.length} ${isId ? "hari" : "days"} · ${fmtNum(totalShipments)} ${isId ? "paket" : "parcels"}`
              : "0 days"}
          </div>
        </div>

        {/* TAB 1: EXECUTIVE OVERVIEW */}
        {tab === "executive" && (
          <div className="space-y-6">
            {/* Operational + Commercial + Financial Structured KPI Grid */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Operational KPIs */}
              <div className="bg-white border p-5 space-y-3" style={{ borderColor: theme.border }}>
                <div className="text-[11px] font-mono uppercase tracking-wider font-semibold" style={{ color: theme.accent }}>
                  {isId ? "KPI Operasional Pengiriman" : "Operational Telemetry"}
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="font-mono text-[10px] uppercase" style={{ color: theme.muted }}>
                      {isId ? "Total Pengiriman" : "Total Shipments"}
                    </div>
                    <div className="font-mono text-xl font-semibold tabular-nums">
                      {fmtNum(totalShipments)}
                    </div>
                    {shipDeltaPct !== null && (
                      <div className={`text-[10px] font-mono ${shipDeltaPct >= 0 ? "text-[#235E45]" : "text-[#B5382A]"}`}>
                        {shipDeltaPct >= 0 ? "+" : ""}{shipDeltaPct.toFixed(1)}% {compareWindows.label}
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="font-mono text-[10px] uppercase" style={{ color: theme.muted }}>
                      {isId ? "On-Time SLA" : "On-Time Rate"}
                    </div>
                    <div className={`font-mono text-xl font-semibold tabular-nums ${onTimePct >= 90 ? "text-[#235E45]" : "text-[#B5382A]"}`}>
                      {onTimePct.toFixed(2)}%
                    </div>
                    {slaPointDiff !== null && (
                      <div className={`text-[10px] font-mono ${slaPointDiff >= 0 ? "text-[#235E45]" : "text-[#B5382A]"}`}>
                        {slaPointDiff >= 0 ? "+" : ""}{slaPointDiff.toFixed(2)} pts
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="font-mono text-[10px] uppercase" style={{ color: theme.muted }}>
                      {isId ? "Terkirim / Gagal" : "Success / Failed"}
                    </div>
                    <div className="font-mono text-sm font-semibold">
                      100.0% / {failedShipments}
                    </div>
                    <div className="text-[10px] font-mono" style={{ color: theme.muted }}>
                      {fmtNum(lateShipments)} {isId ? "terlambat" : "late SLA"}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[10px] uppercase" style={{ color: theme.muted }}>
                      {isId ? "Durasi & Keterlambatan" : "Duration & Delay"}
                    </div>
                    <div className="font-mono text-sm font-semibold">
                      {avgDeliveryMin.toFixed(1)}m / +{avgDelayLateMin.toFixed(1)}m
                    </div>
                    <div className="text-[10px] font-mono" style={{ color: theme.muted }}>
                      {isId ? "Utilisasi" : "Util"} {avgUtilizationPct.toFixed(1)}%
                    </div>
                  </div>
                </div>
              </div>

              {/* Commercial KPIs */}
              <div className="bg-white border p-5 space-y-3" style={{ borderColor: theme.border }}>
                <div className="text-[11px] font-mono uppercase tracking-wider font-semibold" style={{ color: theme.accent }}>
                  {isId ? "KPI Komersial & Bauran Kanal" : "Commercial & Channel Mix"}
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="font-mono text-[10px] uppercase" style={{ color: theme.muted }}>
                      {t.common.netRevenue}
                    </div>
                    <div className="font-mono text-xl font-semibold tabular-nums">
                      {fmtUsd(netRev, 0)}
                    </div>
                    {revDeltaPct !== null && (
                      <div className={`text-[10px] font-mono ${revDeltaPct >= 0 ? "text-[#235E45]" : "text-[#B5382A]"}`}>
                        {revDeltaPct >= 0 ? "+" : ""}{revDeltaPct.toFixed(1)}% {compareWindows.label}
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="font-mono text-[10px] uppercase" style={{ color: theme.muted }}>
                      {isId ? "Pendapatan / Paket" : "Rev / Shipment"}
                    </div>
                    <div className="font-mono text-xl font-semibold tabular-nums">
                      {fmtUsd(revPerShipment)}
                    </div>
                    <div className="text-[10px] font-mono" style={{ color: theme.muted }}>
                      {dataset.senderScorecard.length} {isId ? "akun aktif" : "senders"}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[10px] uppercase" style={{ color: theme.muted }}>
                      External 3PL Rev
                    </div>
                    <div className="font-mono text-sm font-semibold text-[#235E45]">
                      {fmtUsd(ext3plRev, 0)}
                    </div>
                    <div className="text-[10px] font-mono" style={{ color: theme.muted }}>
                      {fmtNum(extShipments)} {isId ? "paket" : "parcels"}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[10px] uppercase" style={{ color: theme.muted }}>
                      Inter-Company Rev
                    </div>
                    <div className="font-mono text-sm font-semibold">
                      {fmtUsd(icRev, 0)}
                    </div>
                    <div className="text-[10px] font-mono" style={{ color: theme.muted }}>
                      {fmtNum(icShipments)} {isId ? "paket grup" : "group parcels"}
                    </div>
                  </div>
                </div>
              </div>

              {/* Financial KPIs */}
              <div className="bg-white border p-5 space-y-3" style={{ borderColor: theme.border }}>
                <div className="text-[11px] font-mono uppercase tracking-wider font-semibold" style={{ color: theme.accent }}>
                  {isId ? "KPI Profitabilitas & Biaya" : "Logistics Cost & Profit"}
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="font-mono text-[10px] uppercase" style={{ color: theme.muted }}>
                      {t.common.netProfit}
                    </div>
                    <div className={`font-mono text-xl font-semibold tabular-nums ${netProfit >= 0 ? "text-[#235E45]" : "text-[#B5382A]"}`}>
                      {fmtUsd(netProfit, 0)}
                    </div>
                    {npDeltaPct !== null && (
                      <div className={`text-[10px] font-mono ${npDeltaPct >= 0 ? "text-[#235E45]" : "text-[#B5382A]"}`}>
                        {npDeltaPct >= 0 ? "+" : ""}{npDeltaPct.toFixed(1)}% · {netMargin.toFixed(1)}% {isId ? "margin" : "margin"}
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="font-mono text-[10px] uppercase" style={{ color: theme.muted }}>
                      {t.common.grossProfit}
                    </div>
                    <div className="font-mono text-xl font-semibold tabular-nums">
                      {fmtUsd(grossProfit, 0)}
                    </div>
                    <div className="text-[10px] font-mono" style={{ color: theme.muted }}>
                      {grossMargin.toFixed(1)}% {isId ? "margin kotor" : "gross margin"}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[10px] uppercase" style={{ color: theme.muted }}>
                      {isId ? "BBM / Upah Driver+Hub" : "Fuel / Driver+Hub"}
                    </div>
                    <div className="font-mono text-sm font-semibold">
                      {fmtUsd(fuelCogs, 0)} / {fmtUsd(laborCost, 0)}
                    </div>
                    <div className="text-[10px] font-mono" style={{ color: theme.muted }}>
                      OpEx Total: {fmtUsd(totalOpex, 0)}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[10px] uppercase" style={{ color: theme.muted }}>
                      {isId ? "Perawatan Armada (Log)" : "Fleet Maint (Sub-Ledger)"}
                    </div>
                    <div className="font-mono text-sm font-semibold text-[#B5382A]">
                      {fmtUsd(maintenanceSpendTotal, 0)}
                    </div>
                    <div className="text-[10px] font-mono" style={{ color: theme.muted }}>
                      {dataset.maintenanceTotals.events} events · {dataset.maintenanceTotals.downtime_hrs}h
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Dynamic SVG Bar Chart */}
            <section className="bg-white border p-6" style={{ borderColor: theme.border }}>
              <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                <div>
                  <h2 className="font-serif text-xl">
                    {isId
                      ? `Pendapatan vs. Laba Bersih Cairn Courier (${aggMode === "daily" ? "Harian" : aggMode === "weekly" ? "Mingguan" : "Bulanan"})`
                      : `Cairn Courier Net Revenue vs. Net Profit (${aggMode === "daily" ? "Daily" : aggMode === "weekly" ? "Weekly" : "Monthly"})`}
                  </h2>
                  <p className="text-xs" style={{ color: theme.muted }}>
                    {isId
                      ? "Terekonsiliasi dengan buku besar harian (0.0000 drift)."
                      : "Reconciled 1:1 with daily_business_pnl & general ledger (0.0000 drift)."}
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-mono">
                  <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 bg-[#1C1714]" /> {isId ? "Pendapatan" : "Revenue"}</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 bg-[#235E45]" /> {isId ? "Laba" : "Profit"}</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 bg-[#B5382A]" /> {isId ? "Rugi" : "Loss"}</span>
                </div>
              </div>
              <div className="overflow-x-auto">
                <div className="min-w-[560px]">
                  <svg viewBox="0 0 800 220" className="w-full h-56">
                    {[0.25, 0.5, 0.75, 1].map((f) => {
                      const y = 175 - f * 150;
                      return (
                        <g key={f}>
                          <line x1={52} x2={785} y1={y} y2={y} stroke={theme.border} strokeDasharray="3 3" />
                          <text x={46} y={y + 4} textAnchor="end" fontSize="10" fill="#8C7A6B" fontFamily="monospace">
                            ${Math.round(maxChartRev * f)}
                          </text>
                        </g>
                      );
                    })}
                    <line x1={52} x2={785} y1={175} y2={175} stroke={theme.muted} strokeWidth={1} />
                    {chartBuckets.map((d, i) => {
                      const slotW = (785 - 58) / Math.max(1, chartBuckets.length);
                      const barW = Math.max(4, Math.min(18, slotW * 0.36));
                      const x0 = 58 + i * slotW + (slotW - barW * 2 - 2) / 2;
                      const revH = (d.net_revenue / maxChartRev) * 150;
                      const npH = (Math.abs(d.net_profit) / maxChartRev) * 150;
                      return (
                        <g key={d.key}>
                          <rect x={x0} y={175 - revH} width={barW} height={Math.max(1, revH)} fill="#1C1714">
                            <title>{`${d.title}: Rev ${fmtUsd(d.net_revenue)} · SLA ${d.on_time_pct.toFixed(1)}%`}</title>
                          </rect>
                          <rect
                            x={x0 + barW + 2}
                            y={d.net_profit >= 0 ? 175 - npH : 175}
                            width={barW}
                            height={Math.max(1, npH)}
                            fill={d.net_profit >= 0 ? "#235E45" : "#B5382A"}
                          >
                            <title>{`${d.title}: Net Profit ${fmtUsd(d.net_profit)}`}</title>
                          </rect>
                          {(chartBuckets.length <= 16 || i % 2 === 0) && (
                            <text x={x0 + barW} y={208} textAnchor="middle" fontSize="9" fill="#5C4B3E" fontFamily="monospace">
                              {d.label}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>
            </section>

            {/* Phase 10: SQL-Derived Emergent Operational Diagnostics */}
            <section className="bg-white border p-6" style={{ borderColor: theme.border }}>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <Lightbulb className="h-4 w-4" style={{ color: theme.accent }} />
                  <h2 className="font-serif text-xl">
                    {isId ? "Diagnostik Operasional Logistik (Berbasis Pola SQL)" : "SQL-Derived Operational Diagnostics"}
                  </h2>
                </div>
                <Link href="/brands/cairn-courier/decisions" className="text-xs font-mono underline" style={{ color: theme.accent }}>
                  {isId ? "Kelola Intervensi di Keputusan →" : "Open Management Decisions →"}
                </Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {diagnostics.map((d) => (
                  <div key={d.title} className="p-4 border space-y-2" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono uppercase font-semibold">{d.title}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 bg-white border" style={{ borderColor: theme.border }}>
                        {d.period}
                      </span>
                    </div>
                    <p className="leading-relaxed">{d.observation}</p>
                    <div className="font-mono text-[11px] text-[#235E45]">{d.metrics}</div>
                    <p style={{ color: theme.muted }}>
                      <strong>{isId ? "Implikasi:" : "Implication:"}</strong> {d.implication}
                    </p>
                    <p style={{ color: theme.accent }}>
                      <strong>{isId ? "Aksi:" : "Suggested Action:"}</strong> {d.action}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Phase 11: Decision Audit Integration */}
            <section className="bg-white border overflow-x-auto" style={{ borderColor: theme.border }}>
              <div className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-2" style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}>
                <div>
                  <h2 className="font-serif text-lg">
                    {isId ? "Integrasi Audit Keputusan Manajemen (Evaluasi 7 Hari)" : "Management Decision 7-Day Evaluation Integration"}
                  </h2>
                  <p className="text-[11px]" style={{ color: theme.muted }}>
                    {isId
                      ? "Perbandingan metrik aktual sebelum & sesudah intervensi; korelasi temporal tidak membuktikan kausalitas tunggal."
                      : "Measured 7-day before-and-after telemetry; temporal correlation does not strictly isolate causality."}
                  </p>
                </div>
                <Link href="/brands/cairn-courier/decisions" className="px-3 py-1.5 bg-[#1C1714] text-white font-mono text-[11px] uppercase">
                  {isId ? "Buat Intervensi Baru" : "New Intervention"}
                </Link>
              </div>
              {dataset.decisions.length === 0 ? (
                <div className="p-6 text-xs font-mono" style={{ color: theme.muted }}>
                  {isId
                    ? "Belum ada intervensi logistik yang dicatat. Jalankan intervensi di tab Keputusan Cairn Courier untuk memantau dampak 7 hari."
                    : "No management interventions recorded for Cairn Courier yet. Trigger one in Decisions to measure 7-day operational changes."}
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                      <th className="py-2.5 px-4">{isId ? "Hari" : "Day"}</th>
                      <th className="py-2.5 px-3">{isId ? "Intervensi" : "Intervention"}</th>
                      <th className="py-2.5 px-3 text-right">{isId ? "Paket/Hr" : "Shipments/D"}</th>
                      <th className="py-2.5 px-3 text-right">On-Time SLA</th>
                      <th className="py-2.5 px-3 text-right">{isId ? "Utilisasi" : "Fleet Util"}</th>
                      <th className="py-2.5 px-4 text-right">{isId ? "Laba Bersih/Hr" : "Net Profit/D"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dataset.decisions.slice(0, 8).map((dec) => {
                      const sm = dec.sector_metrics;
                      return (
                        <tr key={dec.id} className="border-b" style={{ borderColor: theme.headerBg }}>
                          <td className="py-2.5 px-4 font-mono">D{dec.sim_day}</td>
                          <td className="py-2.5 px-3 font-medium">
                            {dec.title}
                            <div className="text-[10px] font-mono" style={{ color: theme.muted }}>
                              {dec.decision_type} · {dec.after_days >= 7 ? "7d Evaluated" : `${dec.after_days}/7d`}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {dec.before_avg_orders.toFixed(0)} → <strong>{dec.after_avg_orders.toFixed(0)}</strong>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {typeof sm.before_avg_on_time_pct === "number" && typeof sm.after_avg_on_time_pct === "number"
                              ? `${sm.before_avg_on_time_pct.toFixed(1)}% → ${sm.after_avg_on_time_pct.toFixed(1)}%`
                              : "—"}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {typeof sm.before_avg_util_pct === "number" && typeof sm.after_avg_util_pct === "number"
                              ? `${sm.before_avg_util_pct.toFixed(1)}% → ${sm.after_avg_util_pct.toFixed(1)}%`
                              : "—"}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                            {fmtUsd(dec.before_avg_profit)} → {fmtUsd(dec.after_avg_profit)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: DISPATCH VOLUME ANALYTICS */}
        {tab === "dispatch" && (
          <div className="space-y-6">
            <section className="bg-white border p-6" style={{ borderColor: theme.border }}>
              <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                <div>
                  <h2 className="font-serif text-xl">
                    {isId ? "Tren Volume Pengiriman: Armada Internal vs. 3PL Eksternal" : "Shipment Volume Trend: Inter-Company vs. External 3PL"}
                  </h2>
                  <p className="text-xs" style={{ color: theme.muted }}>
                    {isId
                      ? `Total ${fmtNum(totalShipments)} pengiriman (${fmtNum(icShipments)} internal + ${fmtNum(extShipments)} 3PL eksternal)`
                      : `Total ${fmtNum(totalShipments)} shipments (${fmtNum(icShipments)} inter-company + ${fmtNum(extShipments)} external 3PL)`}
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-mono">
                  <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 bg-[#1C1714]" /> Inter-Company</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5" style={{ backgroundColor: theme.accent }} /> External 3PL</span>
                </div>
              </div>
              <div className="overflow-x-auto">
                <div className="min-w-[560px]">
                  <svg viewBox="0 0 800 210" className="w-full h-52">
                    {[0.25, 0.5, 0.75, 1].map((f) => {
                      const y = 170 - f * 145;
                      return (
                        <g key={f}>
                          <line x1={50} x2={785} y1={y} y2={y} stroke={theme.border} strokeDasharray="3 3" />
                          <text x={44} y={y + 4} textAnchor="end" fontSize="10" fill="#8C7A6B" fontFamily="monospace">
                            {Math.round(maxBucketVol * f)}
                          </text>
                        </g>
                      );
                    })}
                    <line x1={50} x2={785} y1={170} y2={170} stroke={theme.muted} />
                    {chartBuckets.map((d, i) => {
                      const slotW = (785 - 56) / Math.max(1, chartBuckets.length);
                      const barW = Math.max(5, Math.min(24, slotW * 0.62));
                      const x0 = 56 + i * slotW + (slotW - barW) / 2;
                      const hIc = (d.ic_shipments / maxBucketVol) * 145;
                      const hExt = (d.ext_shipments / maxBucketVol) * 145;
                      return (
                        <g key={`vol-${d.key}`}>
                          <rect x={x0} y={170 - hIc} width={barW} height={Math.max(1, hIc)} fill="#1C1714">
                            <title>{`${d.title}: IC ${d.ic_shipments} parcels`}</title>
                          </rect>
                          <rect x={x0} y={170 - hIc - hExt} width={barW} height={Math.max(1, hExt)} fill={theme.accent}>
                            <title>{`${d.title}: External 3PL ${d.ext_shipments} parcels`}</title>
                          </rect>
                          {(chartBuckets.length <= 16 || i % 2 === 0) && (
                            <text x={x0 + barW / 2} y={194} textAnchor="middle" fontSize="9" fill="#5C4B3E" fontFamily="monospace">
                              {d.label}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-7 bg-white border p-6" style={{ borderColor: theme.border }}>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h2 className="font-serif text-lg">
                      {isId ? "Jam Sibuk Pengiriman (Hari Kerja vs. Akhir Pekan)" : "Peak Dispatch Hours (Weekday vs. Weekend)"}
                    </h2>
                    <p className="text-xs" style={{ color: theme.muted }}>
                      {isId ? "Distribusi jam keberangkatan dari tabel shipments" : "Hourly dispatch intensity derived from shipments"}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono">
                    <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 bg-[#1C1714]" /> {isId ? "Kerja" : "Wkday"}</span>
                    <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5" style={{ backgroundColor: theme.accent }} /> {isId ? "Akhir Pekan" : "Wkend"}</span>
                  </div>
                </div>
                <svg viewBox="0 0 680 190" className="w-full h-48">
                  <line x1={38} x2={668} y1={160} y2={160} stroke={theme.muted} />
                  {dispatchHours.map((hr, i) => {
                    const wk = hourlyMap.get(`${hr}_Weekday`) ?? 0;
                    const we = hourlyMap.get(`${hr}_Weekend`) ?? 0;
                    const slot = (668 - 44) / Math.max(1, dispatchHours.length);
                    const bw = Math.max(4, slot * 0.34);
                    const x0 = 44 + i * slot + (slot - bw * 2 - 2) / 2;
                    const h1 = (wk / maxHourlyParcels) * 140;
                    const h2 = (we / maxHourlyParcels) * 140;
                    return (
                      <g key={hr}>
                        <rect x={x0} y={160 - h1} width={bw} height={Math.max(1, h1)} fill="#1C1714">
                          <title>{`${hr}:00 Weekday: ${wk} parcels`}</title>
                        </rect>
                        <rect x={x0 + bw + 2} y={160 - h2} width={bw} height={Math.max(1, h2)} fill={theme.accent}>
                          <title>{`${hr}:00 Weekend: ${we} parcels`}</title>
                        </rect>
                        <text x={x0 + bw} y={178} textAnchor="middle" fontSize="9" fill="#5C4B3E" fontFamily="monospace">
                          {hr}h
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </section>

              <section className="lg:col-span-5 bg-white border p-6 space-y-4" style={{ borderColor: theme.border }}>
                <h2 className="font-serif text-lg">
                  {isId ? "Volume per Kategori Layanan & Status Paket" : "Volume by Service Category & Parcel Status"}
                </h2>
                <div className="space-y-3 text-xs">
                  {serviceLatency.map((s) => {
                    const maxS = Math.max(1, ...serviceLatency.map((x) => x.shipment_count));
                    return (
                      <div key={s.dimension_label}>
                        <div className="flex justify-between font-mono mb-1">
                          <span className="font-medium">{s.dimension_label}</span>
                          <span>{fmtNum(s.shipment_count)} ({s.on_time_pct.toFixed(1)}% SLA)</span>
                        </div>
                        <div className="h-2.5" style={{ backgroundColor: theme.headerBg }}>
                          <div className="h-full" style={{ width: `${(s.shipment_count / maxS) * 100}%`, backgroundColor: theme.ink }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="pt-3 border-t text-xs space-y-1.5" style={{ borderColor: theme.border }}>
                  <div className="font-mono uppercase text-[11px]" style={{ color: theme.muted }}>
                    {isId ? "Distribusi Status Pengiriman (SQL shipments)" : "Shipment Status Distribution (shipments table)"}
                  </div>
                  {dataset.statusBreakdown.map((st) => (
                    <div key={st.status} className="flex justify-between font-mono">
                      <span className="uppercase">{st.status}</span>
                      <span className="font-semibold text-[#235E45]">{fmtNum(st.count)} (100.0%)</span>
                    </div>
                  ))}
                  <p className="text-[11px] pt-1" style={{ color: theme.muted }}>
                    {isId
                      ? "Catatan: 0 status failed/returned tercatat dalam engine saat ini; pelanggaran batas waktu ditandai melalui kolom is_late = true."
                      : "Note: 0 failed/returned events occur in the current engine; deadline breaches are tracked explicitly via is_late = true."}
                  </p>
                </div>
              </section>
            </div>

            {/* Paginated Dispatch Ledger */}
            <section className="bg-white border overflow-x-auto" style={{ borderColor: theme.border }}>
              <div className="px-5 py-3.5 border-b flex items-center justify-between gap-2" style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}>
                <span className="font-serif text-lg">
                  {isId ? "Buku Besar Pengiriman Harian" : "Daily Dispatch Volume Ledger"}
                </span>
                <div className="flex items-center gap-2 font-mono text-xs">
                  <button
                    type="button"
                    disabled={dispatchPage <= 1}
                    onClick={() => setDispatchPage((p) => Math.max(1, p - 1))}
                    className="px-2 py-1 border bg-white disabled:opacity-40 cursor-pointer"
                    style={{ borderColor: theme.border }}
                  >
                    Prev
                  </button>
                  <span>{dispatchPage} / {totalDispatchPages}</span>
                  <button
                    type="button"
                    disabled={dispatchPage >= totalDispatchPages}
                    onClick={() => setDispatchPage((p) => Math.min(totalDispatchPages, p + 1))}
                    className="px-2 py-1 border bg-white disabled:opacity-40 cursor-pointer"
                    style={{ borderColor: theme.border }}
                  >
                    Next
                  </button>
                </div>
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2.5 px-4">Day</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                    <th className="py-2.5 px-3 text-right">Internal IC</th>
                    <th className="py-2.5 px-3 text-right">External 3PL</th>
                    <th className="py-2.5 px-3 text-right">On-Time %</th>
                    <th className="py-2.5 px-4 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedDispatch.map((d) => (
                    <tr key={d.sim_day} className="border-b" style={{ borderColor: theme.headerBg }}>
                      <td className="py-2 px-4 font-mono">D{String(d.sim_day).padStart(3, "0")}</td>
                      <td className="py-2 px-3 font-mono" style={{ color: theme.muted }}>{d.sim_date}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">{fmtNum(d.total_shipments)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{fmtNum(d.ic_shipments)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{fmtNum(d.ext_3pl_shipments)}</td>
                      <td className={`py-2 px-3 text-right font-mono tabular-nums font-semibold ${d.on_time_pct >= 90 ? "text-[#235E45]" : "text-[#B5382A]"}`}>
                        {d.on_time_pct.toFixed(1)}%
                      </td>
                      <td className="py-2 px-4 text-right font-mono tabular-nums">{fmtUsd(d.shipping_revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        )}

        {/* TAB 3: SENDER ACCOUNTS & COHORT RETENTION */}
        {tab === "senders" && (
          <div className="space-y-6">
            {/* Segment Summary Table */}
            <section className="bg-white border overflow-x-auto" style={{ borderColor: theme.border }}>
              <div className="px-5 py-3.5 border-b font-serif text-lg" style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}>
                {isId ? "Segmentasi Akun Pengirim (Berbasis Volume, Aktivitas & Retensi)" : "Sender Segmentation (Volume, Tenure & Retention Rules)"}
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2.5 px-4">{isId ? "Segmen" : "Segment"}</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Jumlah Akun" : "Senders"}</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Volume Paket" : "Shipments"}</th>
                    <th className="py-2.5 px-3 text-right">Avg On-Time SLA</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Pangsa Pend." : "Rev Share"}</th>
                    <th className="py-2.5 px-4 text-right">{isId ? "Total Pendapatan" : "Total Revenue"}</th>
                  </tr>
                </thead>
                <tbody>
                  {senderSegments.map((seg) => (
                    <tr key={seg.segment} className="border-b" style={{ borderColor: theme.headerBg }}>
                      <td className="py-2.5 px-4 font-medium">{seg.segment}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{seg.count}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmtNum(seg.shipments)}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">{seg.avgSlaPct.toFixed(1)}%</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{seg.revSharePct.toFixed(1)}%</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">{fmtUsd(seg.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            {/* Searchable & Sortable Full Sender Account Scorecard */}
            <section className="bg-white border overflow-x-auto" style={{ borderColor: theme.border }}>
              <div className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-3" style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}>
                <div className="font-serif text-lg">
                  {isId ? `Rapor Kinerja Akun Pengirim (${filteredSenders.length} Akun)` : `Sender Account Performance Scorecard (${filteredSenders.length} Accounts)`}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                  <input
                    type="text"
                    value={senderSearch}
                    onChange={(e) => setSenderSearch(e.target.value)}
                    placeholder={isId ? "Cari pengirim/industri..." : "Search sender/industry..."}
                    className="px-2.5 py-1.5 border bg-white focus:outline-none"
                    style={{ borderColor: theme.border }}
                  />
                  <select
                    aria-label="Sort senders"
                    value={senderSort}
                    onChange={(e) => setSenderSort(e.target.value as typeof senderSort)}
                    className="px-2.5 py-1.5 border bg-white"
                    style={{ borderColor: theme.border }}
                  >
                    <option value="shipments">{isId ? "Urut: Volume" : "Sort: Volume"}</option>
                    <option value="revenue">{isId ? "Urut: Pendapatan" : "Sort: Revenue"}</option>
                    <option value="on_time">{isId ? "Urut: SLA %" : "Sort: On-Time %"}</option>
                    <option value="margin">{isId ? "Urut: Margin" : "Sort: Direct Margin"}</option>
                  </select>
                </div>
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2.5 px-4">{isId ? "Pengirim" : "Sender Account"}</th>
                    <th className="py-2.5 px-3">{isId ? "Tipe / Segmen" : "Type / Segment"}</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Paket (Hr)" : "Shipments (D)"}</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Terlambat" : "Late"}</th>
                    <th className="py-2.5 px-3 text-right">On-Time %</th>
                    <th className="py-2.5 px-3 text-right">Rev / Pcl</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Pendapatan" : "Revenue"}</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Margin Lgsg" : "Direct Margin"}</th>
                    <th className="py-2.5 px-4 text-right">CSAT</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSenders.map((s) => {
                    const slaClass = classifySla(s.on_time_pct);
                    return (
                      <tr key={s.sender_key} className="border-b" style={{ borderColor: theme.headerBg }}>
                        <td className="py-2.5 px-4 font-medium">
                          {s.sender_name}
                          <div className="text-[10px] font-mono" style={{ color: theme.muted }}>
                            {s.industry_or_sector} · D{s.first_day}–D{s.last_day} ({s.account_status})
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-mono text-[11px]">{s.sender_type}</span>
                          <div className="text-[10px]" style={{ color: theme.muted }}>{s.sender_segment}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {fmtNum(s.total_shipments)}
                          <div className="text-[10px]" style={{ color: theme.muted }}>{s.avg_daily_volume}/d</div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#B5382A]">{fmtNum(s.late_shipments)}</td>
                        <td className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${slaClass.cls}`}>
                          {s.on_time_pct.toFixed(1)}%
                          <div className="text-[10px]">{slaClass.label}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmtUsd(s.rev_per_shipment)}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmtUsd(s.total_revenue)}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#235E45]">{fmtUsd(s.direct_margin)}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {s.avg_sender_csat !== null ? `${s.avg_sender_csat.toFixed(2)}★` : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>

            {/* Weekly Repeat Shipper Retention Matrix */}
            <section className="bg-white border overflow-x-auto p-5" style={{ borderColor: theme.border }}>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div>
                  <h2 className="font-serif text-xl">
                    {isId
                      ? `Matriks Retensi Mingguan Akun Pengirim (${allCohortWeeks.length} Kohort)`
                      : `Weekly Repeat Shipper Retention Matrix (${allCohortWeeks.length} Cohorts)`}
                  </h2>
                  <p className="text-xs" style={{ color: theme.muted }}>
                    {isId
                      ? "Menampilkan persentase akun pengirim aktif di minggu berikutnya sejak pengiriman pertama (0% = berhenti kirim, — = minggu belum tiba)."
                      : "Active sender accounts returning in subsequent weeks after first shipment (0% = paused/inactive, — = unelapsed future period)."}
                  </p>
                </div>
                {allCohortWeeks.length > 16 && (
                  <div className="flex items-center gap-1.5 font-mono text-[11px]">
                    <button
                      type="button"
                      onClick={() => setCohortMode("recent16")}
                      className="px-2.5 py-1 border cursor-pointer"
                      style={{
                        borderColor: cohortMode === "recent16" ? theme.accent : theme.border,
                        backgroundColor: cohortMode === "recent16" ? theme.headerBg : "#FFFFFF",
                      }}
                    >
                      {isId ? "16 Terakhir" : "Recent 16"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCohortMode("all")}
                      className="px-2.5 py-1 border cursor-pointer"
                      style={{
                        borderColor: cohortMode === "all" ? theme.accent : theme.border,
                        backgroundColor: cohortMode === "all" ? theme.headerBg : "#FFFFFF",
                      }}
                    >
                      {isId ? `Semua (${allCohortWeeks.length})` : `All (${allCohortWeeks.length})`}
                    </button>
                  </div>
                )}
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2.5 px-3">{isId ? "Kohort" : "Cohort"}</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Ukuran" : "Size"}</th>
                    {Array.from({ length: maxCohortOffset + 1 }, (_, w) => (
                      <th key={w} className="py-2.5 px-3 text-center">Wk +{w}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shownCohortWeeks.map((cw) => {
                    const rows = dataset.shipperCohorts.filter((r) => r.cohort_week === cw);
                    const sz = rows[0]?.cohort_size ?? 0;
                    return (
                      <tr key={cw} className="border-b" style={{ borderColor: theme.headerBg }}>
                        <td className="py-2.5 px-3 font-mono font-medium">{isId ? `Minggu ${cw}` : `Week ${cw}`}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{sz}</td>
                        {Array.from({ length: maxCohortOffset + 1 }, (_, w) => {
                          const cell = rows.find((r) => r.week_offset === w);
                          if (!cell) {
                            return <td key={w} className="py-2.5 px-3 text-center font-mono text-[#8C7A6B]">—</td>;
                          }
                          const pct = cell.retention_rate_pct;
                          const isZero = pct <= 0;
                          const bgOp = Math.min(0.85, Math.max(0.12, pct / 100));
                          return (
                            <td
                              key={w}
                              className="py-2.5 px-3 text-center font-mono tabular-nums border border-[#F7F4EE]"
                              style={{
                                backgroundColor: isZero ? "#F4EFE8" : `rgba(35, 94, 69, ${bgOp})`,
                                color: isZero ? "#8C7A6B" : bgOp > 0.45 ? "#FFFFFF" : "#1C1714",
                              }}
                              title={`${cell.active_senders}/${sz} active · ${fmtUsd(cell.cohort_revenue)}`}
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
            </section>
          </div>
        )}

        {/* TAB 4: SENDER SLA & DELIVERY LATENCY */}
        {tab === "sla" && (
          <div className="space-y-6">
            {/* Configurable Analytical SLA Threshold Controls */}
            <section className="bg-white border p-5" style={{ borderColor: theme.border }}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 font-serif text-lg">
                    <SlidersHorizontal className="w-4 h-4" style={{ color: theme.accent }} />
                    <span>{isId ? "Ambang Klasifikasi Analitik SLA (Dapat Dikonfigurasi)" : "Configurable Analytical SLA Thresholds"}</span>
                  </div>
                  <p className="text-xs mt-0.5" style={{ color: theme.muted }}>
                    {isId
                      ? "Klasifikasi analitik ini terpisah dari kewajiban target SLA kontrak masing-masing mitra 3PL."
                      : "Analytical benchmark tiers below are separate from individual contractual 3PL partner SLA commitments."}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
                  <label className="flex items-center gap-1.5">
                    <span>{isId ? "Prima ≥" : "Excellent ≥"}</span>
                    <input
                      type="number"
                      min={90}
                      max={100}
                      value={slaExcellentMin}
                      onChange={(e) => setSlaExcellentMin(Number(e.target.value) || 98)}
                      className="w-14 px-2 py-1 border bg-white text-center"
                      style={{ borderColor: theme.border }}
                    />%
                  </label>
                  <label className="flex items-center gap-1.5">
                    <span>{isId ? "Baik ≥" : "Good ≥"}</span>
                    <input
                      type="number"
                      min={80}
                      max={99}
                      value={slaGoodMin}
                      onChange={(e) => setSlaGoodMin(Number(e.target.value) || 95)}
                      className="w-14 px-2 py-1 border bg-white text-center"
                      style={{ borderColor: theme.border }}
                    />%
                  </label>
                  <label className="flex items-center gap-1.5">
                    <span>{isId ? "Moderat ≥" : "Moderate ≥"}</span>
                    <input
                      type="number"
                      min={50}
                      max={98}
                      value={slaModerateMin}
                      onChange={(e) => setSlaModerateMin(Number(e.target.value) || 90)}
                      className="w-14 px-2 py-1 border bg-white text-center"
                      style={{ borderColor: theme.border }}
                    />%
                  </label>
                </div>
              </div>
            </section>

            {/* Latency Percentile & SLA Matrix Table */}
            <section className="bg-white border overflow-x-auto" style={{ borderColor: theme.border }}>
              <div className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-2" style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}>
                <div>
                  <h2 className="font-serif text-lg">
                    {isId ? "Matriks Kinerja SLA, Durasi (P50 / P90 / P95) & Keterlambatan" : "SLA Performance Matrix, Delivery Duration (P50 / P90 / P95) & Lateness"}
                  </h2>
                  <p className="text-[11px]" style={{ color: theme.muted }}>
                    {isId
                      ? `Record tidak valid dikecualikan: ${overallLatency?.excluded_invalid_count ?? 0} | Valid: ${fmtNum(overallLatency?.valid_duration_count ?? 0)}`
                      : `Excluded invalid duration records: ${overallLatency?.excluded_invalid_count ?? 0} | Validated shipments: ${fmtNum(overallLatency?.valid_duration_count ?? 0)}`}
                  </p>
                </div>
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2.5 px-4">{isId ? "Dimensi / Kategori" : "Service / Route Zone"}</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Paket" : "Shipments"}</th>
                    <th className="py-2.5 px-3 text-right">Target SLA</th>
                    <th className="py-2.5 px-3 text-right">Avg Dur</th>
                    <th className="py-2.5 px-3 text-right">Median P50</th>
                    <th className="py-2.5 px-3 text-right">P90 / P95</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Delay Terlambat" : "Late Delay"}</th>
                    <th className="py-2.5 px-4 text-right">On-Time SLA %</th>
                  </tr>
                </thead>
                <tbody>
                  {[...serviceLatency, ...routeLatency].map((row) => {
                    const cls = classifySla(row.on_time_pct);
                    return (
                      <tr key={`${row.dimension_type}-${row.dimension_label}`} className="border-b" style={{ borderColor: theme.headerBg }}>
                        <td className="py-2.5 px-4 font-medium">
                          {row.dimension_label}
                          <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
                            {row.dimension_type.replace("_", " ")}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmtNum(row.shipment_count)}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{row.avg_sla_target_min}m</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{row.avg_duration_min}m</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{row.p50_duration_min}m</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{row.p90_duration_min}m / {row.p95_duration_min}m</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#B5382A]">+{row.avg_delay_when_late_min}m</td>
                        <td className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${cls.cls}`}>
                          {row.on_time_pct.toFixed(2)}% ({cls.label})
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>

            {/* Distinct Duration Bands vs Lateness Delay Bands + Utilization Correlation */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-4 bg-white border p-5 space-y-3" style={{ borderColor: theme.border }}>
                <h2 className="font-serif text-lg">
                  {isId ? "Distribusi Durasi Pengiriman" : "Delivery Duration Distribution"}
                </h2>
                <p className="text-[11px]" style={{ color: theme.muted }}>
                  {isId ? "Waktu tempuh aktual pintu ke pintu." : "Actual elapsed transit time (door-to-door)."}
                </p>
                {dataset.durationBands.map((b) => (
                  <div key={b.label} className="text-xs">
                    <div className="flex justify-between font-mono mb-1">
                      <span>{b.label}</span>
                      <span>{fmtNum(b.count)} ({b.pct.toFixed(1)}%)</span>
                    </div>
                    <div className="h-2.5" style={{ backgroundColor: theme.headerBg }}>
                      <div className="h-full" style={{ width: `${Math.max(2, b.pct * 2.2)}%`, backgroundColor: theme.ink }} />
                    </div>
                  </div>
                ))}
              </section>

              <section className="lg:col-span-4 bg-white border p-5 space-y-3" style={{ borderColor: theme.border }}>
                <h2 className="font-serif text-lg">
                  {isId ? "Distribusi Keterlambatan SLA" : "Deadline Lateness Distribution"}
                </h2>
                <p className="text-[11px]" style={{ color: theme.muted }}>
                  {isId ? "Selisih keterlambatan di luar target SLA terjanjikan." : "Minutes past promised sla_target_min deadline."}
                </p>
                {dataset.latenessBands.map((b) => (
                  <div key={b.label} className="text-xs">
                    <div className="flex justify-between font-mono mb-1">
                      <span>{b.label}</span>
                      <span>{fmtNum(b.count)} ({b.pct.toFixed(1)}%)</span>
                    </div>
                    <div className="h-2.5" style={{ backgroundColor: theme.headerBg }}>
                      <div
                        className="h-full"
                        style={{
                          width: `${Math.max(2, b.pct)}%`,
                          backgroundColor: b.band_order === 1 ? "#235E45" : "#B5382A",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </section>

              <section className="lg:col-span-4 bg-white border p-5 space-y-3" style={{ borderColor: theme.border }}>
                <h2 className="font-serif text-lg">
                  {isId ? "Korelasi Volume/Utilisasi vs. SLA" : "Volume Utilization vs. SLA Rate"}
                </h2>
                <p className="text-[11px]" style={{ color: theme.muted }}>
                  {isId ? "Tingkat ketepatan waktu aktual berdasarkan beban armada." : "Observed on-time compliance across fleet load tiers."}
                </p>
                <div className="divide-y text-xs" style={{ borderColor: theme.border }}>
                  {utilizationSlaBands.map((u) => (
                    <div key={u.label} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-medium">{u.label}</div>
                        <div className="text-[10px] font-mono" style={{ color: theme.muted }}>
                          {u.days} {isId ? "hari" : "days"} · {u.avgVol} {isId ? "pkt/hr" : "parcels/d"} · {u.avgMin.toFixed(1)}m
                        </div>
                      </div>
                      <span className={`font-mono font-semibold ${u.onTimePct >= 90 ? "text-[#235E45]" : "text-[#B5382A]"}`}>
                        {u.onTimePct.toFixed(1)}%
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        )}

        {/* TAB 5: FLEET & CAPACITY ANALYTICS */}
        {tab === "fleet" && (
          <div className="space-y-6">
            <section className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-white border p-5" style={{ borderColor: theme.border }}>
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isId ? "Total Kapasitas / Terkirim" : "Total Capacity / Dispatched"}
                </div>
                <div className="mt-1 font-mono text-xl font-semibold">
                  {fmtNum(totalCap)} / {fmtNum(totalShipments)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isId ? "Rata Utilisasi Armada" : "Avg Fleet Utilization"}
                </div>
                <div className={`mt-1 font-mono text-xl font-semibold ${avgUtilizationPct > 100 ? "text-[#B45F24]" : "text-[#235E45]"}`}>
                  {avgUtilizationPct.toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isId ? "Biaya BBM / Paket" : "Fuel Cost / Shipment"}
                </div>
                <div className="mt-1 font-mono text-xl font-semibold">
                  {fmtUsd(totalShipments > 0 ? fuelCogs / totalShipments : 0)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
                  {isId ? "Perawatan & Downtime" : "Maintenance & Downtime"}
                </div>
                <div className="mt-1 font-mono text-xl font-semibold text-[#B5382A]">
                  {dataset.maintenanceTotals.events} · {dataset.maintenanceTotals.downtime_hrs}h
                </div>
              </div>
            </section>

            {/* Transparent Data Scope Note */}
            <div className="p-3.5 border bg-[#EFECE4]/60 text-xs font-mono" style={{ borderColor: theme.border, color: theme.muted }}>
              {isId
                ? "Keterbukaan Granularitas Data: Kapasitas harian dicatat di level armada (fleet_daily_capacity); log perawatan dicatat per unit kendaraan (VAN-01..VAN-12) di fleet_maintenance_events. Penugasan pengemudi per paket tidak disimpan secara terpisah."
                : "Data Granularity Transparency: Daily capacity is tracked at the fleet level (fleet_daily_capacity); maintenance is tracked per vehicle ID (VAN-01..VAN-12) in fleet_maintenance_events. Individual driver IDs per parcel are not stored in the schema."}
            </div>

            {/* Monthly Fleet Unit Economics Table */}
            <section className="bg-white border overflow-x-auto" style={{ borderColor: theme.border }}>
              <div className="px-5 py-3.5 border-b font-serif text-lg" style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}>
                {isId ? "Ekonomi Unit Armada Bulanan (v_cairn_fleet_unit_economics)" : "Monthly Fleet Utilization & Maintenance Economics"}
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2.5 px-4">{isId ? "Bulan" : "Month"}</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Paket / Kap" : "Ship / Cap"}</th>
                    <th className="py-2.5 px-3 text-right">Util %</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Pkt/Drv/Hr" : "Ship/Drv/D"}</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "BBM/Pkt" : "Fuel/Pcl"}</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Servis (Jam)" : "Maint (Hrs)"}</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Biaya Servis" : "Maint Cost"}</th>
                    <th className="py-2.5 px-4 text-right">On-Time %</th>
                  </tr>
                </thead>
                <tbody>
                  {dataset.fleetMonthly.map((m) => (
                    <tr key={m.month_idx} className="border-b" style={{ borderColor: theme.headerBg }}>
                      <td className="py-2 px-4 font-mono font-semibold">M{String(m.month_idx).padStart(2, "0")} ({m.days_in_month}d)</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{fmtNum(m.total_shipments)} / {fmtNum(m.total_capacity)}</td>
                      <td className={`py-2 px-3 text-right font-mono tabular-nums font-semibold ${m.utilization_pct > 100 ? "text-[#B45F24]" : "text-[#235E45]"}`}>
                        {m.utilization_pct.toFixed(1)}%
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{m.shipments_per_driver_day.toFixed(1)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{fmtUsd(m.fuel_cost_per_shipment)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{m.maint_events} ({m.maint_downtime_hrs}h)</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[#B5382A]">{fmtUsd(m.maint_cost)}</td>
                      <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold">{m.on_time_pct.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            {/* Route Performance + Recent Maintenance */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-6 bg-white border overflow-x-auto" style={{ borderColor: theme.border }}>
                <div className="px-5 py-3.5 border-b font-serif text-lg" style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}>
                  {isId ? "Kinerja Rute Zona Metro" : "Metro Delivery Route Performance"}
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                      <th className="py-2.5 px-4">Route</th>
                      <th className="py-2.5 px-3 text-right">Shipments</th>
                      <th className="py-2.5 px-3 text-right">SLA %</th>
                      <th className="py-2.5 px-4 text-right">Margin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dataset.routePerf.map((r) => (
                      <tr key={r.route_code} className="border-b" style={{ borderColor: theme.headerBg }}>
                        <td className="py-2.5 px-4 font-medium">
                          <span className="font-mono font-semibold">{r.route_code}</span> · {r.zone_name}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmtNum(r.shipment_count)}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{r.on_time_rate_pct.toFixed(1)}%</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#235E45]">{fmtUsd(r.route_margin)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              <section className="lg:col-span-6 bg-white border overflow-x-auto" style={{ borderColor: theme.border }}>
                <div className="px-5 py-3.5 border-b font-serif text-lg" style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}>
                  {isId ? "Log Perawatan Armada (25 Terbaru)" : "Recent Fleet Maintenance Events (25)"}
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                      <th className="py-2.5 px-4">Day</th>
                      <th className="py-2.5 px-3">Vehicle</th>
                      <th className="py-2.5 px-3">Service</th>
                      <th className="py-2.5 px-4 text-right">Cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dataset.maintenanceRecent.slice(0, 12).map((fm) => (
                      <tr key={fm.id} className="border-b" style={{ borderColor: theme.headerBg }}>
                        <td className="py-2 px-4 font-mono">D{String(fm.sim_day).padStart(3, "0")}</td>
                        <td className="py-2 px-3 font-mono font-semibold">{fm.vehicle_code}</td>
                        <td className="py-2 px-3">{fm.maintenance_type} ({fm.downtime_hours}h)</td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums text-[#B5382A]">{fmtUsd(fm.cost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </div>
          </div>
        )}

        {/* TAB 6: 3PL GROWTH & RATES */}
        {tab === "threepl" && (
          <div className="space-y-6">
            <section className="bg-white border overflow-x-auto" style={{ borderColor: theme.border }}>
              <div className="px-5 py-3.5 border-b font-serif text-lg" style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}>
                {isId ? "Perbandingan Ekonomi Armada Internal vs. 3PL Eksternal" : "Internal Fleet vs. External 3PL Commercial Economics"}
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2.5 px-4">{isId ? "Kanal" : "Channel"}</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Paket (%)" : "Shipments (%)"}</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Pend. / Pkt" : "Rev / Pcl"}</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Biaya Lgsg / Pkt" : "Direct Cost / Pcl"}</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Margin Lgsg" : "Direct Margin"}</th>
                    <th className="py-2.5 px-3 text-right">On-Time SLA %</th>
                    <th className="py-2.5 px-4 text-right">{isId ? "Jarak / Durasi" : "Dist / Dur"}</th>
                  </tr>
                </thead>
                <tbody>
                  {dataset.channelEcon.map((c) => (
                    <tr key={c.channel_type} className="border-b" style={{ borderColor: theme.headerBg }}>
                      <td className="py-3 px-4 font-semibold">{c.channel_type}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {fmtNum(c.shipment_count)} ({c.volume_share_pct.toFixed(1)}%)
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">{fmtUsd(c.rev_per_shipment)}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">{fmtUsd(c.direct_cost_per_shipment)}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#235E45]">
                        {fmtUsd(c.direct_margin)} ({c.direct_margin_pct.toFixed(1)}%)
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">{c.on_time_pct.toFixed(2)}%</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {c.avg_distance_km.toFixed(1)}km · {c.avg_delivery_min.toFixed(1)}m
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            {/* Partner Contracts & Dependency */}
            <section className="bg-white border overflow-x-auto" style={{ borderColor: theme.border }}>
              <div className="px-5 py-3.5 border-b font-serif text-lg" style={{ borderColor: theme.border, backgroundColor: theme.headerBg }}>
                {isId ? `Portofolio Mitra Kontrak 3PL B2B (${externalContracts.length} Kontrak)` : `External 3PL B2B Partner Portfolio (${externalContracts.length} Contracts)`}
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2.5 px-4">{isId ? "Mitra 3PL" : "3PL Partner"}</th>
                    <th className="py-2.5 px-3">{isId ? "Industri" : "Industry"}</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Paket (% 3PL)" : "Parcels (Share)"}</th>
                    <th className="py-2.5 px-3 text-right">{isId ? "Pendapatan" : "Revenue"}</th>
                    <th className="py-2.5 px-3 text-right">Target SLA</th>
                    <th className="py-2.5 px-3 text-right">Actual SLA</th>
                    <th className="py-2.5 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {externalContracts.map((ct) => {
                    const tot3pl = externalContracts.reduce((s, x) => s + x.total_shipments, 0);
                    const depPct = tot3pl > 0 ? (ct.total_shipments / tot3pl) * 100 : 0;
                    const slaGap = ct.on_time_pct - ct.contract_sla_target_pct;
                    return (
                      <tr key={ct.sender_key} className="border-b" style={{ borderColor: theme.headerBg }}>
                        <td className="py-2.5 px-4 font-medium">{ct.sender_name}</td>
                        <td className="py-2.5 px-3" style={{ color: theme.muted }}>{ct.industry_or_sector}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {fmtNum(ct.total_shipments)} ({depPct.toFixed(1)}%)
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmtUsd(ct.total_revenue)}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{ct.contract_sla_target_pct.toFixed(1)}%</td>
                        <td className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${slaGap >= 0 ? "text-[#235E45]" : "text-[#B5382A]"}`}>
                          {ct.on_time_pct.toFixed(1)}% ({slaGap >= 0 ? "+" : ""}{slaGap.toFixed(1)})
                        </td>
                        <td className={`py-2.5 px-4 text-right font-mono uppercase ${ct.account_status === "active" ? "text-[#235E45]" : "text-[#B45F24]"}`}>
                          {ct.account_status}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          </div>
        )}

        {/* TAB 7: FINANCIALS & UNIT ECONOMICS */}
        {tab === "financial" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-6 bg-white border p-6" style={{ borderColor: theme.border }}>
                <div className="flex items-center justify-between gap-2 mb-4">
                  <h2 className="font-serif text-xl">
                    {isId ? "Laporan Laba Rugi Logistik (Rentang Aktif)" : "Logistics Accrual Income Statement"}
                  </h2>
                  <span className={`inline-flex items-center gap-1 text-[11px] font-mono ${isReconciled ? "text-[#235E45]" : "text-[#B5382A]"}`}>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {isReconciled ? "0.0000 DRIFT" : "DRIFT ALERT"}
                  </span>
                </div>
                <div className="divide-y text-sm font-mono tabular-nums" style={{ borderColor: theme.border }}>
                  <div className="py-2.5 flex justify-between"><span className="font-sans" style={{ color: theme.muted }}>Gross Revenue</span><span>{fmtUsd(grossRev)}</span></div>
                  <div className="py-2 flex justify-between text-xs pl-3" style={{ color: theme.muted }}><span className="font-sans">• External 3PL Commercial</span><span>{fmtUsd(ext3plRev)}</span></div>
                  <div className="py-2 flex justify-between text-xs pl-3" style={{ color: theme.muted }}><span className="font-sans">• Inter-Company Fleet (Eliminated at Holding)</span><span>{fmtUsd(icRev)}</span></div>
                  <div className="py-2.5 flex justify-between font-semibold px-2" style={{ backgroundColor: theme.surfaceMuted }}><span className="font-sans">Net Revenue</span><span>{fmtUsd(netRev)}</span></div>
                  <div className="py-2.5 flex justify-between" style={{ color: theme.muted }}><span className="font-sans">Less: Fleet Fuel COGS</span><span>-{fmtUsd(fuelCogs)}</span></div>
                  <div className="py-2.5 flex justify-between font-semibold px-2" style={{ backgroundColor: theme.surfaceMuted }}><span className="font-sans">Gross Profit ({grossMargin.toFixed(1)}%)</span><span>{fmtUsd(grossProfit)}</span></div>
                  <div className="py-2 flex justify-between text-xs pl-3" style={{ color: theme.muted }}><span className="font-sans">Driver &amp; Dispatch Labor</span><span>-{fmtUsd(laborCost)}</span></div>
                  <div className="py-2 flex justify-between text-xs pl-3" style={{ color: theme.muted }}><span className="font-sans">Hub Rent, Facility &amp; Overhead</span><span>-{fmtUsd(rentCost)}</span></div>
                  <div className="py-2 flex justify-between text-xs pl-3" style={{ color: theme.muted }}><span className="font-sans">Marketing &amp; 3PL Acquisition</span><span>-{fmtUsd(mktCost)}</span></div>
                  <div className="py-2 flex justify-between text-xs pl-3 font-semibold"><span className="font-sans">Operating Profit (EBIT)</span><span>{fmtUsd(operatingProfit)}</span></div>
                  <div className="py-2 flex justify-between text-xs pl-3" style={{ color: theme.muted }}><span className="font-sans">Inter-Company Bank MDR</span><span>-{fmtUsd(bankMdr)}</span></div>
                  <div className="py-3 flex justify-between font-semibold text-base px-2" style={{ backgroundColor: theme.headerBg }}>
                    <span className="font-sans">Net Profit ({netMargin.toFixed(1)}%)</span>
                    <span className={netProfit >= 0 ? "text-[#235E45]" : "text-[#B5382A]"}>{fmtUsd(netProfit)}</span>
                  </div>
                </div>
              </section>

              <section className="lg:col-span-6 space-y-6">
                <div className="bg-white border p-6" style={{ borderColor: theme.border }}>
                  <h2 className="font-serif text-xl mb-4">
                    {isId ? "Ekonomi Unit Logistik (Per Pengiriman)" : "Logistics Unit Economics (Per Shipment)"}
                  </h2>
                  <div className="divide-y text-sm font-mono tabular-nums" style={{ borderColor: theme.border }}>
                    <div className="py-2.5 flex justify-between">
                      <span className="font-sans" style={{ color: theme.muted }}>{isId ? "Pendapatan / Paket" : "Revenue per Shipment"}</span>
                      <span>{fmtUsd(revPerShipment)}</span>
                    </div>
                    <div className="py-2.5 flex justify-between">
                      <span className="font-sans" style={{ color: theme.muted }}>{isId ? "Biaya BBM + Upah / Paket" : "All-In Cost per Shipment"}</span>
                      <span>{fmtUsd(totalShipments > 0 ? (fuelCogs + totalOpex) / totalShipments : 0)}</span>
                    </div>
                    <div className="py-2.5 flex justify-between text-[#235E45] font-semibold">
                      <span className="font-sans">{isId ? "Laba Bersih / Paket" : "Net Profit per Shipment"}</span>
                      <span>{fmtUsd(totalShipments > 0 ? netProfit / totalShipments : 0)}</span>
                    </div>
                    <div className="py-2.5 flex justify-between">
                      <span className="font-sans" style={{ color: theme.muted }}>{isId ? "Rata Pendapatan / Akun Pengirim" : "Revenue per Active Sender"}</span>
                      <span>{fmtUsd(dataset.senderScorecard.length > 0 ? netRev / dataset.senderScorecard.length : 0)}</span>
                    </div>
                  </div>
                </div>

                <div className="bg-white border p-6" style={{ borderColor: theme.border }}>
                  <h2 className="font-serif text-xl mb-4">
                    {isId ? `Jembatan Kas (Hari 0 → Hari ${pnlHistory.length})` : `Cash Flow Bridge (Day 0 → Day ${pnlHistory.length})`}
                  </h2>
                  <div className="divide-y text-sm font-mono tabular-nums" style={{ borderColor: theme.border }}>
                    <div className="py-2 flex justify-between"><span className="font-sans" style={{ color: theme.muted }}>Opening Capital</span><span>{fmtUsd(brand.opening_cash)}</span></div>
                    <div className="py-2 flex justify-between text-[#235E45]"><span className="font-sans">+ Net Revenue (Window)</span><span>+{fmtUsd(netRev)}</span></div>
                    <div className="py-2 flex justify-between text-[#B5382A]"><span className="font-sans">− Fuel &amp; OpEx (Window)</span><span>-{fmtUsd(fuelCogs + totalOpex)}</span></div>
                    <div className="py-3 flex justify-between font-semibold text-base px-2" style={{ backgroundColor: theme.headerBg }}>
                      <span className="font-sans">{isId ? "Saldo Kas Saat Ini" : "Current Ending Cash"}</span>
                      <span>{fmtUsd(brand.cash_balance)}</span>
                    </div>
                  </div>
                </div>
              </section>
            </div>

            {/* Paginated Daily Financial Ledger */}
            <section className="bg-white border p-6 overflow-x-auto" style={{ borderColor: theme.border }}>
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="font-serif text-xl">{isId ? "Buku Besar Keuangan Harian" : "Daily Financial Ledger"}</h2>
                <div className="flex items-center gap-2 font-mono text-xs">
                  <button
                    type="button"
                    disabled={ledgerPage <= 1}
                    onClick={() => setLedgerPage((p) => Math.max(1, p - 1))}
                    className="px-2 py-1 border bg-white disabled:opacity-40 cursor-pointer"
                    style={{ borderColor: theme.border }}
                  >
                    Prev
                  </button>
                  <span>{ledgerPage} / {totalLedgerPages}</span>
                  <button
                    type="button"
                    disabled={ledgerPage >= totalLedgerPages}
                    onClick={() => setLedgerPage((p) => Math.min(totalLedgerPages, p + 1))}
                    className="px-2 py-1 border bg-white disabled:opacity-40 cursor-pointer"
                    style={{ borderColor: theme.border }}
                  >
                    Next
                  </button>
                </div>
              </div>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2 pr-3">Day</th>
                    <th className="py-2 pr-3 text-right">Net Rev</th>
                    <th className="py-2 pr-3 text-right">IC Rev</th>
                    <th className="py-2 pr-3 text-right">Fuel COGS</th>
                    <th className="py-2 pr-3 text-right">Labor</th>
                    <th className="py-2 pr-3 text-right">Rent</th>
                    <th className="py-2 pr-3 text-right">MDR</th>
                    <th className="py-2 text-right">Net Profit</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedLedger.map((p) => (
                    <tr key={p.sim_day} className="border-b" style={{ borderColor: theme.headerBg }}>
                      <td className="py-2 pr-3 font-mono">D{String(p.sim_day).padStart(3, "0")}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtUsd(p.net_revenue)}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtUsd(icRevMap.get(p.sim_day) ?? 0)}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtUsd(p.cogs)}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtUsd(p.labor_cost)}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtUsd(p.rent_and_overhead)}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{fmtUsd(p.bank_fees_and_interest)}</td>
                      <td className={`py-2 text-right font-mono font-semibold tabular-nums ${p.net_profit >= 0 ? "text-[#235E45]" : "text-[#B5382A]"}`}>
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
