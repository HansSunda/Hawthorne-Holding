"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Building2,
  ArrowUpDown,
  Search,
  Landmark,
  Hammer,
  CheckCircle2,
  ArrowUpRight,
  Info,
} from "lucide-react";
import type { BrandTheme } from "@/lib/brandThemes";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type { PropertyPortfolioDataset } from "@/lib/propertiesQueries";
import type { BusinessSummary, DailyPnlRow, HoldingClock } from "@/lib/types";

interface PropertiesPortfolioViewProps {
  brand: BusinessSummary;
  clock: HoldingClock | null;
  theme: BrandTheme;
  isReconciled: boolean;
  pnlHistory: DailyPnlRow[];
  dataset: PropertyPortfolioDataset;
}

type SortKey =
  | "market_value"
  | "book_value"
  | "monthly_noi"
  | "occupancy"
  | "cap_rate"
  | "name";

function formatCat(cat: string, isId: boolean): string {
  const map: Record<string, [string, string]> = {
    office_building: ["Office Building", "Gedung Perkantoran"],
    commercial_complex: ["Commercial Complex", "Kompleks Komersial"],
    industrial_warehouse: ["Industrial Warehouse", "Gudang Industri"],
    shopping_center: ["Shopping Complex", "Pusat Ritel"],
    retail_space: ["Retail Space", "Ruang Ritel"],
    apartment: ["Residential Apartments", "Apartemen Hunian"],
    residential_complex: ["Residential Complex", "Kompleks Hunian"],
    townhouse: ["Townhouse Complex", "Klaster Townhouse"],
    land_parcel: ["Development Land", "Lahan Pengembangan"],
  };
  const pair = map[cat];
  return pair ? (isId ? pair[1] : pair[0]) : cat;
}

export function PropertiesPortfolioView({
  brand,
  clock,
  theme,
  isReconciled,
  pnlHistory,
  dataset,
}: PropertiesPortfolioViewProps) {
  const { locale, fmtUsd, fmtNum, fmtPct, fmtDate } = useI18n();
  const isId = locale === "id";

  const [search, setSearch] = useState("");
  const [divisionFilter, setDivisionFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortKey>("market_value");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");

  const { properties, balanceSheet, projects, financing, marketListings, divisionPnl } = dataset;

  const totals = useMemo(() => {
    const active = properties.filter((p) => p.status !== "inactive");
    const bookValue = active.reduce((s, p) => s + p.current_book_value, 0);
    const marketValue = active.reduce((s, p) => s + p.estimated_market_value, 0);
    const acqCost = active.reduce((s, p) => s + p.acquisition_cost, 0);
    const totalUnits = active.reduce((s, p) => s + p.total_units, 0);
    const occupiedUnits = active.reduce((s, p) => s + p.occupied_units, 0);
    const monthlyNoi = active.reduce((s, p) => s + p.monthly_noi, 0);
    const annualizedNoi = active.reduce((s, p) => s + p.annualized_noi, 0);
    const monthlyRent = active.reduce((s, p) => s + p.monthly_rental_income, 0);
    const totalArrears = active.reduce((s, p) => s + p.arrears_balance, 0);
    const occRate = totalUnits > 0 ? (100 * occupiedUnits) / totalUnits : 0;
    const capRate = marketValue > 0 ? (100 * annualizedNoi) / marketValue : 0;
    const appreciation = bookValue > 0 ? (100 * (marketValue - bookValue)) / bookValue : 0;
    return {
      bookValue,
      marketValue,
      acqCost,
      totalUnits,
      occupiedUnits,
      vacantUnits: Math.max(0, totalUnits - occupiedUnits),
      occRate,
      monthlyNoi,
      annualizedNoi,
      monthlyRent,
      totalArrears,
      capRate,
      appreciation,
    };
  }, [properties]);

  const filteredProperties = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = properties.filter((p) => {
      if (divisionFilter !== "all" && p.division !== divisionFilter) return false;
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.property_name.toLowerCase().includes(q) ||
        p.property_code.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q) ||
        p.property_category.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      let cmp = 0;
      switch (sortBy) {
        case "book_value":
          cmp = a.current_book_value - b.current_book_value;
          break;
        case "monthly_noi":
          cmp = a.monthly_noi - b.monthly_noi;
          break;
        case "occupancy":
          cmp = a.occupancy_rate_pct - b.occupancy_rate_pct;
          break;
        case "cap_rate":
          cmp = a.cap_rate_pct - b.cap_rate_pct;
          break;
        case "name":
          cmp = a.property_name.localeCompare(b.property_name);
          break;
        case "market_value":
        default:
          cmp = a.estimated_market_value - b.estimated_market_value;
          break;
      }
      return sortDir === "desc" ? -cmp : cmp;
    });
    return list;
  }, [properties, search, divisionFilter, statusFilter, sortBy, sortDir]);

  const latestPnl = pnlHistory.length > 0 ? pnlHistory[pnlHistory.length - 1] : null;
  const total60dRev = pnlHistory.reduce((s, r) => s + r.net_revenue, 0);
  const total60dProfit = pnlHistory.reduce((s, r) => s + r.net_profit, 0);

  function toggleSort(key: SortKey) {
    if (sortBy === key) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(key);
      setSortDir("desc");
    }
  }

  return (
    <div style={{ backgroundColor: theme.bg, color: theme.ink }} className="min-h-screen">
      {/* Header Banner */}
      <section
        className="border-b px-4 sm:px-6 lg:px-8 py-6"
        style={{ backgroundColor: theme.headerBg, borderColor: theme.border }}
      >
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em]" style={{ color: theme.accent }}>
              <Building2 className="w-3.5 h-3.5" />
              <span>{theme.eyebrow}</span>
              <span>·</span>
              <span>
                {isId ? "Hari" : "Day"} {clock?.current_sim_day ?? brand.current_sim_day} ({fmtDate(clock?.sim_date ?? "2027-01-02")})
              </span>
            </div>
            <h1 className="font-serif text-3xl tracking-tight">
              {brand.brand_name} — {isId ? "Portofolio Aset & Real Estat" : "Property Portfolio & Asset Register"}
            </h1>
            <p className="text-sm max-w-3xl" style={{ color: theme.muted }}>
              {isId
                ? "Manajemen aset terintegrasi di divisi Komersial, Pengembangan, dan Hunian dengan rekonsiliasi neraca penuh serta fasilitas pembiayaan Sterling & Vale Bank."
                : "Integrated real estate stewardship across Commercial, Development, and Residential divisions with reconciled double-entry accounting and Sterling & Vale CRE financing."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border bg-white"
              style={{ borderColor: theme.border, color: isReconciled ? "#263B35" : "#991B1B" }}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isReconciled
                ? isId
                  ? "NERACA & LEDGER REKON"
                  : "LEDGER & BS RECONCILED"
                : "DRIFT ALERT"}
            </span>
            <Link
              href={`/brands/${brand.slug}/ops`}
              className="px-3 py-1.5 border bg-white hover:opacity-85 transition-opacity"
              style={{ borderColor: theme.border, color: theme.ink }}
            >
              {isId ? "Operasional" : "Operations"} →
            </Link>
            <Link
              href={`/brands/${brand.slug}/analytics`}
              className="px-3 py-1.5 text-white hover:opacity-90 transition-opacity"
              style={{ backgroundColor: theme.wallDark }}
            >
              {isId ? "Analitik BI" : "Analytics BI"} →
            </Link>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Executive Portfolio KPIs */}
        <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
            <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "Nilai Buku Properti" : "Property Book Value"}
            </div>
            <div className="mt-1 font-serif text-2xl tabular-nums">
              {fmtUsd(totals.bookValue, 0)}
            </div>
            <div className="mt-1 text-[11px] font-mono" style={{ color: theme.muted }}>
              {isId ? "Harga Perolehan" : "Cost"} {fmtUsd(totals.acqCost, 0)}
            </div>
          </div>

          <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
            <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "Estimasi Nilai Pasar*" : "Est. Market Value*"}
            </div>
            <div className="mt-1 font-serif text-2xl tabular-nums" style={{ color: "#B08D57" }}>
              {fmtUsd(totals.marketValue, 0)}
            </div>
            <div className="mt-1 text-[11px] font-mono" style={{ color: "#263B35" }}>
              +{totals.appreciation.toFixed(1)}% {isId ? "vs Nilai Buku" : "vs Book"}
            </div>
          </div>

          <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
            <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "Okupansi Portofolio" : "Portfolio Occupancy"}
            </div>
            <div className="mt-1 font-serif text-2xl tabular-nums">
              {fmtPct(totals.occRate, 1)}
            </div>
            <div className="mt-1 text-[11px] font-mono" style={{ color: theme.muted }}>
              {totals.occupiedUnits} / {totals.totalUnits} {isId ? "unit terisi" : "units leased"}
            </div>
          </div>

          <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
            <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "NOI Tahunan (30h)" : "Annualized NOI (30d)"}
            </div>
            <div className="mt-1 font-serif text-2xl tabular-nums">
              {pnlHistory.length === 0 ? "—" : fmtUsd(totals.annualizedNoi, 0)}
            </div>
            <div className="mt-1 text-[11px] font-mono" style={{ color: theme.muted }}>
              {pnlHistory.length === 0
                ? isId
                  ? "Pembukaan Hari 0 (0h direalisasi)"
                  : "Day 0 opening (0d realized)"
                : `Cap Rate ${fmtPct(totals.capRate, 2)}`}
            </div>
          </div>

          <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
            <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "Saldo Kas Treasury" : "Treasury Cash"}
            </div>
            <div className="mt-1 font-serif text-2xl tabular-nums">
              {fmtUsd(balanceSheet?.cash_balance ?? brand.cash_balance, 0)}
            </div>
            <div className="mt-1 text-[11px] font-mono" style={{ color: theme.muted }}>
              {isId ? "Piutang Sewa" : "AR"}: {fmtUsd(balanceSheet?.accounts_receivable ?? totals.totalArrears, 0)}
            </div>
          </div>

          <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
            <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
              {pnlHistory.length === 0
                ? isId
                  ? "Kinerja Realisasi (H0)"
                  : "Realized P&L (Day 0)"
                : isId
                ? `Laba ${pnlHistory.length}h (P&L)`
                : `${pnlHistory.length}-Day Realized P&L`}
            </div>
            <div className="mt-1 font-serif text-2xl tabular-nums">
              {pnlHistory.length === 0 ? "—" : fmtUsd(total60dProfit, 0)}
            </div>
            <div className="mt-1 text-[11px] font-mono" style={{ color: theme.muted }}>
              {pnlHistory.length === 0
                ? isId
                  ? "Majukan simulasi +1/+7h di Keputusan"
                  : "Advance +1/+7d on Decisions"
                : `${isId ? "Pendapatan" : "Rev"}: ${fmtUsd(total60dRev, 0)}`}
            </div>
          </div>
        </section>

        {/* Disclosure banner: Book Value vs Simulated Appraisal */}
        <div
          className="flex items-start gap-2.5 px-4 py-2.5 border text-xs"
          style={{ backgroundColor: theme.surfaceMuted, borderColor: theme.border, color: theme.muted }}
        >
          <Info className="w-4 h-4 shrink-0 mt-0.5" style={{ color: theme.accent }} />
          <div>
            <span className="font-semibold" style={{ color: theme.ink }}>
              {isId
                ? "*Kepatuhan Akuntansi Valuasi & Aset:"
                : "*Valuation & Accounting Disclosure:"}
            </span>{" "}
            {isId
              ? "Estimasi Nilai Pasar merupakan asumsi valuasi simulasi non-tunai (tidak diakui sebagai kas maupun pendapatan). Laporan P&L, Neraca, dan Buku Besar mencatat properti berdasarkan Biaya Perolehan dikurangi Akumulasi Penyusutan."
              : "Estimated Market Values are simulated non-cash appraisal assumptions and are never booked as realized cash or accounting revenue. All financial statements carry properties at historical cost less accumulated depreciation."}
          </div>
        </div>

        {/* Portfolio Filter & Search Bar */}
        <section className="bg-white border p-4 space-y-4" style={{ borderColor: theme.border }}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl">
                {isId ? "Daftar Aset Properti Dimiliki & Dikelola" : "Owned & Managed Property Portfolio"}
              </h2>
              <p className="text-xs" style={{ color: theme.muted }}>
                {isId
                  ? "Klik nama properti untuk membuka rincian sewa tenant, perawatan, arus kas 60 hari, dan pembiayaan."
                  : "Select any asset to inspect property-level lease schedules, maintenance logs, 60-day NOI history, and linked CRE loans."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5" style={{ color: theme.muted }} />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isId ? "Cari aset atau lokasi..." : "Search asset or location..."}
                  className="pl-8 pr-3 py-1.5 border bg-white text-xs focus:outline-none"
                  style={{ borderColor: theme.border }}
                />
              </div>

              <select
                value={divisionFilter}
                onChange={(e) => setDivisionFilter(e.target.value)}
                className="px-2.5 py-1.5 border bg-white text-xs font-mono"
                style={{ borderColor: theme.border }}
              >
                <option value="all">{isId ? "Semua Divisi" : "All Divisions"}</option>
                <option value="commercial">{isId ? "Komersial" : "Commercial"}</option>
                <option value="residential">{isId ? "Hunian" : "Residential"}</option>
                <option value="development">{isId ? "Pengembangan" : "Development"}</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 border bg-white text-xs font-mono"
                style={{ borderColor: theme.border }}
              >
                <option value="all">{isId ? "Semua Status" : "All Status"}</option>
                <option value="active">{isId ? "Aktif" : "Active"}</option>
                <option value="under_development">{isId ? "Dalam Pembangunan" : "Under Development"}</option>
                <option value="sold">{isId ? "Terjual" : "Sold"}</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                  <th className="py-2.5 px-3">ID</th>
                  <th className="py-2.5 px-3 cursor-pointer" onClick={() => toggleSort("name")}>
                    <span className="inline-flex items-center gap-1">
                      {isId ? "Properti & Lokasi" : "Property & Location"}
                      <ArrowUpDown className="w-3 h-3" />
                    </span>
                  </th>
                  <th className="py-2.5 px-3">{isId ? "Kategori / Divisi" : "Category / Div"}</th>
                  <th className="py-2.5 px-3 text-right">{isId ? "Biaya Akuisisi" : "Acq. Cost"}</th>
                  <th className="py-2.5 px-3 text-right cursor-pointer" onClick={() => toggleSort("book_value")}>
                    <span className="inline-flex items-center gap-1">
                      {isId ? "Nilai Buku" : "Book Value"}
                      <ArrowUpDown className="w-3 h-3" />
                    </span>
                  </th>
                  <th className="py-2.5 px-3 text-right cursor-pointer" onClick={() => toggleSort("market_value")}>
                    <span className="inline-flex items-center gap-1">
                      {isId ? "Est. Pasar*" : "Est. Market*"}
                      <ArrowUpDown className="w-3 h-3" />
                    </span>
                  </th>
                  <th className="py-2.5 px-3 text-right cursor-pointer" onClick={() => toggleSort("occupancy")}>
                    <span className="inline-flex items-center gap-1">
                      {isId ? "Okupansi" : "Occupancy"}
                      <ArrowUpDown className="w-3 h-3" />
                    </span>
                  </th>
                  <th className="py-2.5 px-3 text-right">{isId ? "Sewa / 30h" : "Rent (30d)"}</th>
                  <th className="py-2.5 px-3 text-right">{isId ? "OpEx / 30h" : "OpEx (30d)"}</th>
                  <th className="py-2.5 px-3 text-right cursor-pointer" onClick={() => toggleSort("monthly_noi")}>
                    <span className="inline-flex items-center gap-1">
                      NOI (30d)
                      <ArrowUpDown className="w-3 h-3" />
                    </span>
                  </th>
                  <th className="py-2.5 px-3 text-right cursor-pointer" onClick={() => toggleSort("cap_rate")}>
                    <span className="inline-flex items-center gap-1">
                      Cap Rate
                      <ArrowUpDown className="w-3 h-3" />
                    </span>
                  </th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredProperties.map((p) => (
                    <tr
                    key={p.property_id}
                    className="border-b hover:bg-[#F4F5F3] transition-colors"
                    style={{ borderColor: theme.border }}
                  >
                    <td className="py-2.5 px-3 font-mono text-[11px]" style={{ color: theme.muted }}>
                      {p.property_code}
                    </td>
                    <td className="py-2.5 px-3">
                      <Link
                        href={`/brands/${brand.slug}/properties/${p.property_id}`}
                        className="font-medium hover:underline inline-flex items-center gap-1"
                        style={{ color: theme.ink }}
                      >
                        <span>{p.property_name}</span>
                        <ArrowUpRight className="w-3 h-3" style={{ color: theme.accent }} />
                      </Link>
                      <div className="text-[11px]" style={{ color: theme.muted }}>
                        {p.location} · {fmtNum(p.rentable_sqm, 0)} m²
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div>{formatCat(p.property_category, isId)}</div>
                      <div className="text-[10px] font-mono uppercase" style={{ color: theme.accent }}>
                        {p.division}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {fmtUsd(p.acquisition_cost, 0)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {fmtUsd(p.current_book_value, 0)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">
                      {fmtUsd(p.estimated_market_value, 0)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      <div>{fmtPct(p.occupancy_rate_pct, 1)}</div>
                      <div className="text-[10px]" style={{ color: theme.muted }}>
                        {p.occupied_units}/{p.total_units} ({p.vacant_units} {isId ? "kosong" : "vac"})
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {fmtUsd(p.monthly_rental_income, 0)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums" style={{ color: "#B08D57" }}>
                      {fmtUsd(p.monthly_operating_expenses, 0)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                        p.monthly_noi >= 0 ? "text-[#263B35]" : "text-red-700"
                      }`}
                    >
                      {fmtUsd(p.monthly_noi, 0)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {fmtPct(p.cap_rate_pct, 2)}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className="inline-block px-2 py-0.5 text-[10px] font-mono uppercase border"
                        style={{
                          borderColor: theme.border,
                          backgroundColor: theme.surfaceMuted,
                          color: theme.ink,
                        }}
                      >
                        {p.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Three-Column Executive Grid: Division P&L + Balance Sheet Snapshot + Sterling & Vale Debt */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Division Summary */}
          <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: theme.border }}>
              <h3 className="font-serif text-lg">
                {isId ? "Kinerja Divisi Bisnis" : "Business Division Breakdown"}
              </h3>
              <span className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
                SQL: v_property_division_pnl
              </span>
            </div>
            <div className="space-y-2.5">
              {divisionPnl.length === 0 ? (
                <div
                  className="border p-3 text-xs"
                  style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted, color: theme.muted }}
                >
                  {isId
                    ? "Belum ada pendapatan sewa/penjualan harian yang dicatat pada Hari 0. Majukan simulasi (+1/+7 Hari) untuk menghasilkan kinerja divisi."
                    : "No daily rental or sales P&L recorded yet at Day 0. Advance the simulation (+1/+7 Days) to populate realized division revenue & NOI."}
                </div>
              ) : (
                divisionPnl.map((d) => (
                <div
                  key={d.division}
                  className="border p-3 text-xs space-y-1"
                  style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono uppercase font-semibold" style={{ color: theme.accent }}>
                      {d.division}
                    </span>
                    <span className="font-mono tabular-nums font-semibold">
                      {fmtUsd(d.total_division_revenue, 0)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]" style={{ color: theme.muted }}>
                    <span>
                      {d.property_count > 0
                        ? `${d.property_count} ${isId ? "aset" : "assets"} · ${fmtPct(d.avg_occupancy_pct, 1)} occ`
                        : `${d.sales_transactions} ${isId ? "penjualan unit" : "unit sales"}`}
                    </span>
                    <span>
                      {d.division === "residential" && d.development_sales_profit > 0
                        ? `NOI ${fmtUsd(d.total_noi, 0)} + Dev ${fmtUsd(d.development_sales_profit, 0)}`
                        : `NOI ${fmtUsd(d.total_noi, 0)}`}
                    </span>
                  </div>
                </div>
                ))
              )}
            </div>
          </div>

          {/* Reconciled Balance Sheet Summary */}
          <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: theme.border }}>
              <h3 className="font-serif text-lg">
                {isId ? "Posisi Neraca Rekonsiliasi" : "Reconciled Balance Sheet"}
              </h3>
              <span className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
                {isId ? "Hari" : "Day"} {balanceSheet?.sim_day ?? brand.current_sim_day}
              </span>
            </div>
            {balanceSheet ? (
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between py-1 border-b" style={{ borderColor: theme.border }}>
                  <span style={{ color: theme.muted }}>{isId ? "Kas & Setara Kas" : "Cash & Treasury"}</span>
                  <span className="font-mono tabular-nums">{fmtUsd(balanceSheet.cash_balance, 2)}</span>
                </div>
                <div className="flex justify-between py-1 border-b" style={{ borderColor: theme.border }}>
                  <span style={{ color: theme.muted }}>{isId ? "Piutang Sewa (AR)" : "Tenant Receivables (AR)"}</span>
                  <span className="font-mono tabular-nums">{fmtUsd(balanceSheet.accounts_receivable, 2)}</span>
                </div>
                <div className="flex justify-between py-1 border-b" style={{ borderColor: theme.border }}>
                  <span style={{ color: theme.muted }}>{isId ? "Persediaan Proyek (CIP)" : "Development CIP Inventory"}</span>
                  <span className="font-mono tabular-nums">{fmtUsd(balanceSheet.cip_development_inventory, 2)}</span>
                </div>
                <div className="flex justify-between py-1 border-b" style={{ borderColor: theme.border }}>
                  <span style={{ color: theme.muted }}>{isId ? "Aset Properti Bersih" : "Net Property Assets"}</span>
                  <span className="font-mono tabular-nums">{fmtUsd(balanceSheet.net_property_assets, 2)}</span>
                </div>
                <div className="flex justify-between py-1 font-semibold">
                  <span>{isId ? "Total Aset (Nilai Buku)" : "Total Assets (Book)"}</span>
                  <span className="font-mono tabular-nums">{fmtUsd(balanceSheet.total_assets, 2)}</span>
                </div>
                <div className="flex justify-between py-1 border-t" style={{ borderColor: theme.border }}>
                  <span style={{ color: theme.muted }}>{isId ? "Total Liabilitas & Utang" : "Total Liabilities & Debt"}</span>
                  <span className="font-mono tabular-nums">{fmtUsd(balanceSheet.total_liabilities, 2)}</span>
                </div>
                <div className="flex justify-between py-1 font-semibold">
                  <span>{isId ? "Total Ekuitas (Book NAV)" : "Total Equity (Book NAV)"}</span>
                  <span className="font-mono tabular-nums">{fmtUsd(balanceSheet.total_equity, 2)}</span>
                </div>
                <div className="flex justify-between pt-1 text-[11px] font-mono text-emerald-700">
                  <span>{isId ? "Selisih Neraca (A - L - E)" : "Balance Sheet Variance"}</span>
                  <span>{balanceSheet.balance_sheet_imbalance.toFixed(4)}</span>
                </div>
              </div>
            ) : (
              <p className="text-xs" style={{ color: theme.muted }}>
                No balance sheet snapshot recorded yet.
              </p>
            )}
          </div>

          {/* Sterling & Vale Bank CRE Integration */}
          <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: theme.border }}>
              <h3 className="font-serif text-lg inline-flex items-center gap-1.5">
                <Landmark className="w-4 h-4" style={{ color: theme.accent }} />
                <span>{isId ? "Pembiayaan Sterling & Vale" : "Sterling & Vale CRE Debt"}</span>
              </h3>
              <Link
                href="/brands/sterling-vale/ops"
                className="text-[11px] font-mono underline"
                style={{ color: theme.accent }}
              >
                {isId ? "Lihat Bank" : "Bank Ops"} →
              </Link>
            </div>
            <div className="space-y-2.5">
              {financing.map((f) => (
                <div
                  key={f.id}
                  className="border p-3 text-xs space-y-1"
                  style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold">{f.facility_code} · {f.loan_code ?? ""}</span>
                    <span className="font-mono tabular-nums font-semibold">
                      {fmtUsd(f.outstanding_balance, 0)}
                    </span>
                  </div>
                  <div className="text-[11px]" style={{ color: theme.muted }}>
                    {f.property_name ?? "Portfolio Facility"} · {(f.interest_rate_apy * 100).toFixed(2)}% APY
                  </div>
                  <div className="flex justify-between text-[11px] font-mono" style={{ color: theme.muted }}>
                    <span>LTV {f.ltv_pct.toFixed(1)}%</span>
                    <span>DSCR {f.dscr_at_origination.toFixed(2)}×</span>
                    <span className="uppercase text-emerald-700">{f.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Development Projects & Acquisition Pipeline */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Active Development Projects */}
          <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: theme.border }}>
              <h3 className="font-serif text-lg inline-flex items-center gap-1.5">
                <Hammer className="w-4 h-4" style={{ color: theme.accent }} />
                <span>{isId ? "Proyek Pengembangan Properti" : "Active Development Pipeline"}</span>
              </h3>
              <span className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
                {projects.length} {isId ? "proyek" : "projects"}
              </span>
            </div>
            <div className="space-y-3">
              {projects.map((dp) => (
                <div
                  key={dp.project_id}
                  className="border p-3.5 text-xs space-y-2"
                  style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-[11px]" style={{ color: theme.accent }}>
                        {dp.project_code} · {dp.division.toUpperCase()} · {dp.contractor_name}
                      </div>
                      <div className="font-serif text-base">{dp.project_name}</div>
                      <div className="text-[11px]" style={{ color: theme.muted }}>
                        {dp.location} · {dp.units_sold}/{dp.total_units} {isId ? "unit terjual" : "units sold"}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 text-[10px] font-mono uppercase border bg-white" style={{ borderColor: theme.border }}>
                      {dp.status}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-mono">
                      <span>{isId ? "Progres Konstruksi" : "Construction Progress"}</span>
                      <span>{dp.construction_progress_pct.toFixed(1)}%</span>
                    </div>
                    <div className="h-2 w-full bg-[#D5CBB9]">
                      <div
                        className="h-2"
                        style={{
                          width: `${Math.min(100, dp.construction_progress_pct)}%`,
                          backgroundColor: theme.accent,
                        }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] font-mono">
                    <div>
                      <span style={{ color: theme.muted }}>{isId ? "Saldo CIP" : "CIP Balance"}</span>
                      <div className="font-semibold">{fmtUsd(dp.cip_inventory_balance, 0)}</div>
                    </div>
                    <div>
                      <span style={{ color: theme.muted }}>{isId ? "Serapan Anggaran" : "Budget Used"}</span>
                      <div className="font-semibold">{dp.budget_utilization_pct.toFixed(1)}%</div>
                    </div>
                    <div>
                      <span style={{ color: theme.muted }}>{isId ? "Laba Terjual" : "Realized Profit"}</span>
                      <div className="font-semibold text-emerald-700">{fmtUsd(dp.realized_profit, 0)}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Available Market Acquisitions Preview */}
          <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: theme.border }}>
              <h3 className="font-serif text-lg">
                {isId ? "Pasar Akuisisi Properti Tersedia" : "Acquisition Market Watchlist"}
              </h3>
              <span className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
                {marketListings.filter((m) => m.is_available).length} {isId ? "tersedia" : "available"}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2 pr-2">{isId ? "Properti" : "Listing"}</th>
                    <th className="py-2 px-2 text-right">{isId ? "Harga" : "Asking"}</th>
                    <th className="py-2 px-2 text-right">{isId ? "Unit" : "Units"}</th>
                    <th className="py-2 pl-2 text-right">Est. Cap Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {marketListings.map((m) => (
                    <tr key={m.id} className="border-b" style={{ borderColor: theme.border }}>
                      <td className="py-2 pr-2">
                        <div className="font-medium">{m.property_name}</div>
                        <div className="text-[11px]" style={{ color: theme.muted }}>
                          {m.listing_code} · {m.location}
                        </div>
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {fmtUsd(m.asking_price, 0)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {m.total_units}
                      </td>
                      <td className="py-2 pl-2 text-right font-mono tabular-nums font-medium">
                        {m.est_cap_rate_pct > 0 ? fmtPct(m.est_cap_rate_pct, 1) : "Land"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {latestPnl && (
              <div className="pt-2 text-[11px] font-mono flex justify-between" style={{ color: theme.muted }}>
                <span>
                  {isId ? "P&L Hari Terakhir" : "Latest Day P&L"} (D{latestPnl.sim_day}): {fmtUsd(latestPnl.net_profit, 2)}
                </span>
                <span>
                  {isId ? "Selisih Akuntansi" : "Drift"}: {latestPnl.accounting_drift.toFixed(4)}
                </span>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
