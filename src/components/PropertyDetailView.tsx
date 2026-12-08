"use client";

import Link from "next/link";
import { ArrowLeft, Building2, Landmark, Wrench, Users } from "lucide-react";
import type { BrandTheme } from "@/lib/brandThemes";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type { PropertyDetailDataset } from "@/lib/propertiesQueries";
import type { BusinessSummary } from "@/lib/types";

interface PropertyDetailViewProps {
  brand: BusinessSummary;
  theme: BrandTheme;
  detail: PropertyDetailDataset;
}

export function PropertyDetailView({
  brand,
  theme,
  detail,
}: PropertyDetailViewProps) {
  const { locale, fmtUsd, fmtNum, fmtPct, fmtDate } = useI18n();
  const isId = locale === "id";
  const { property, leases, dailyMetrics, maintenanceLogs, financing } = detail;

  const recentMetrics = dailyMetrics.slice(-30);
  const maxNoiAbs = Math.max(1, ...recentMetrics.map((m) => Math.abs(m.noi)));
  const total60dRental = dailyMetrics.reduce(
    (s, m) => s + m.rental_revenue + m.service_and_parking_revenue,
    0
  );
  const total60dOpex = dailyMetrics.reduce(
    (s, m) => s + m.operating_expenses + m.maintenance_cost,
    0
  );
  const total60dNoi = dailyMetrics.reduce((s, m) => s + m.noi, 0);

  return (
    <div style={{ backgroundColor: theme.bg, color: theme.ink }} className="min-h-screen">
      {/* Header */}
      <section
        className="border-b px-4 sm:px-6 lg:px-8 py-6"
        style={{ backgroundColor: theme.headerBg, borderColor: theme.border }}
      >
        <div className="max-w-7xl mx-auto space-y-3">
          <Link
            href={`/brands/${brand.slug}`}
            className="inline-flex items-center gap-1.5 text-xs font-mono hover:underline"
            style={{ color: theme.accent }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>
              {isId ? "Kembali ke Portofolio Properti" : "Back to Property Portfolio"}
            </span>
          </Link>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em]" style={{ color: theme.accent }}>
                <Building2 className="w-3.5 h-3.5" />
                <span>{property.property_code}</span>
                <span>·</span>
                <span>{property.division}</span>
                <span>·</span>
                <span>{property.location}</span>
              </div>
              <h1 className="font-serif text-3xl tracking-tight">{property.property_name}</h1>
              <p className="text-sm" style={{ color: theme.muted }}>
                {property.notes}
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs font-mono">
              <span className="px-3 py-1.5 border bg-white" style={{ borderColor: theme.border }}>
                {isId ? "Akuisisi:" : "Acquired:"} {fmtDate(property.acquisition_date)} (D{property.acquisition_day})
              </span>
              <span className="px-3 py-1.5 border bg-white uppercase" style={{ borderColor: theme.border }}>
                {property.status}
              </span>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Asset Valuation & Operational KPIs */}
        <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
            <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "Biaya Akuisisi" : "Acquisition Cost"}
            </div>
            <div className="mt-1 font-serif text-2xl tabular-nums">
              {fmtUsd(property.acquisition_cost, 0)}
            </div>
            <div className="mt-1 text-[11px] font-mono" style={{ color: theme.muted }}>
              {isId ? "Tanah" : "Land"} {fmtUsd(property.land_value, 0)}
            </div>
          </div>

          <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
            <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "Nilai Buku Bersih" : "Current Book Value"}
            </div>
            <div className="mt-1 font-serif text-2xl tabular-nums">
              {fmtUsd(property.current_book_value, 0)}
            </div>
            <div className="mt-1 text-[11px] font-mono" style={{ color: theme.muted }}>
              -{fmtUsd(property.accumulated_depreciation, 0)} {isId ? "akum. depr." : "depr."}
            </div>
          </div>

          <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
            <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "Est. Nilai Pasar*" : "Est. Market Value*"}
            </div>
            <div className="mt-1 font-serif text-2xl tabular-nums" style={{ color: "#B08D57" }}>
              {fmtUsd(property.estimated_market_value, 0)}
            </div>
            <div className="mt-1 text-[11px] font-mono" style={{ color: "#263B35" }}>
              +{property.unrealized_appreciation_pct.toFixed(1)}% {isId ? "non-tunai" : "appraisal"}
            </div>
          </div>

          <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
            <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "Okupansi Unit" : "Unit Occupancy"}
            </div>
            <div className="mt-1 font-serif text-2xl tabular-nums">
              {fmtPct(property.occupancy_rate_pct, 1)}
            </div>
            <div className="mt-1 text-[11px] font-mono" style={{ color: theme.muted }}>
              {property.occupied_units}/{property.total_units} · {fmtNum(property.rentable_sqm, 0)} m²
            </div>
          </div>

          <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
            <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "NOI 30 Hari" : "Trailing 30d NOI"}
            </div>
            <div className="mt-1 font-serif text-2xl tabular-nums text-emerald-700">
              {fmtUsd(property.monthly_noi, 0)}
            </div>
            <div className="mt-1 text-[11px] font-mono" style={{ color: theme.muted }}>
              Cap Rate {fmtPct(property.cap_rate_pct, 2)}
            </div>
          </div>

          <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
            <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "NOI 60 Hari Total" : "60d Cumulative NOI"}
            </div>
            <div className="mt-1 font-serif text-2xl tabular-nums">
              {fmtUsd(total60dNoi, 0)}
            </div>
            <div className="mt-1 text-[11px] font-mono" style={{ color: theme.muted }}>
              {isId ? "Sewa" : "Inc"} {fmtUsd(total60dRental, 0)} · OpEx {fmtUsd(total60dOpex, 0)}
            </div>
          </div>
        </section>

        {/* 30-Day Daily NOI Bar Telemetry */}
        <section className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-lg">
                {isId ? "Tren NOI Harian Properti (30 Hari Terakhir)" : "Property Daily NOI Telemetry (Last 30 Days)"}
              </h2>
              <p className="text-xs" style={{ color: theme.muted }}>
                {isId
                  ? "Sumber SQL langsung: property_daily_metrics (pendapatan sewa + parkir dikurangi opex & biaya perawatan)."
                  : "SQL-derived from property_daily_metrics (rental + service + parking revenue net of opex & maintenance)."}
              </p>
            </div>
            <span className="text-[11px] font-mono" style={{ color: theme.muted }}>
              {isId ? "Tunggakan Sewa:" : "Current Arrears:"} {fmtUsd(property.arrears_balance, 2)}
            </span>
          </div>

          {recentMetrics.length === 0 ? (
            <div
              className="border p-4 text-xs"
              style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted, color: theme.muted }}
            >
              {isId
                ? "Belum ada catatan property_daily_metrics pada Hari 0. Majukan simulasi untuk melihat telemetri NOI harian."
                : "No property_daily_metrics recorded at Day 0 yet. Advance simulation days to populate daily NOI telemetry."}
            </div>
          ) : (
            <>
              <div className="flex items-end gap-1 h-32 pt-4 border-b" style={{ borderColor: theme.border }}>
                {recentMetrics.map((m) => {
                  const hPct = Math.max(8, Math.round((Math.abs(m.noi) / maxNoiAbs) * 100));
                  return (
                    <div
                      key={m.sim_day}
                      title={`D${m.sim_day} (${m.sim_date}): NOI ${fmtUsd(m.noi, 2)} | Occ ${m.occupancy_rate_pct}% | Maint ${fmtUsd(m.maintenance_cost, 0)}`}
                      className="flex-1 flex flex-col justify-end items-center group"
                      style={{ height: "100%" }}
                    >
                      <div
                        className="w-full transition-opacity group-hover:opacity-75"
                        style={{
                          height: `${hPct}%`,
                          backgroundColor: m.noi >= 0 ? theme.accent : "#B91C1C",
                        }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-between text-[10px] font-mono" style={{ color: theme.muted }}>
                <span>D{recentMetrics[0]?.sim_day ?? "-"}</span>
                <span>D{recentMetrics[recentMetrics.length - 1]?.sim_day ?? "-"}</span>
              </div>
            </>
          )}
        </section>

        {/* Active Leases & Linked Financing */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: theme.border }}>
              <h3 className="font-serif text-lg inline-flex items-center gap-1.5">
                <Users className="w-4 h-4" style={{ color: theme.accent }} />
                <span>{isId ? "Daftar Kontrak Sewa & Tenant" : "Tenant Roster & Lease Contracts"}</span>
              </h3>
              <span className="text-[11px] font-mono" style={{ color: theme.muted }}>
                {leases.length} {isId ? "kontrak" : "contracts"}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2 pr-2">{isId ? "Kode Sewa" : "Lease"}</th>
                    <th className="py-2 px-2">{isId ? "Tenant" : "Tenant"}</th>
                    <th className="py-2 px-2 text-right">{isId ? "Unit" : "Units"}</th>
                    <th className="py-2 px-2 text-right">{isId ? "Sewa / Bln" : "Rent / Mo"}</th>
                    <th className="py-2 px-2 text-right">{isId ? "Akhir" : "End Day"}</th>
                    <th className="py-2 px-2 text-right">{isId ? "Tunggakan" : "Arrears"}</th>
                    <th className="py-2 pl-2 text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {leases.map((l) => (
                    <tr key={l.id} className="border-b" style={{ borderColor: theme.border }}>
                      <td className="py-2 pr-2 font-mono text-[11px]">{l.lease_code}</td>
                      <td className="py-2 px-2">
                        <div className="font-medium">
                          {l.tenant_name}
                          {l.is_intercompany && (
                            <span className="ml-1.5 px-1.5 py-0.5 text-[9px] font-mono uppercase bg-amber-100 text-amber-900">
                              IC
                            </span>
                          )}
                        </div>
                        <div className="text-[10px]" style={{ color: theme.muted }}>
                          {l.industry} · Rating {l.credit_rating}
                        </div>
                      </td>
                      <td className="py-2 px-2 text-right font-mono">{l.units_leased}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {fmtUsd(l.monthly_rent, 0)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono">D{l.end_day}</td>
                      <td className={`py-2 px-2 text-right font-mono tabular-nums ${l.arrears_balance > 0 ? "text-amber-800 font-semibold" : ""}`}>
                        {fmtUsd(l.arrears_balance, 2)}
                      </td>
                      <td className="py-2 pl-2 text-center">
                        <span
                          className="px-2 py-0.5 text-[10px] font-mono uppercase border"
                          style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}
                        >
                          {l.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: theme.border }}>
              <h3 className="font-serif text-lg inline-flex items-center gap-1.5">
                <Landmark className="w-4 h-4" style={{ color: theme.accent }} />
                <span>{isId ? "Fasilitas Kredit Properti" : "Linked CRE Financing"}</span>
              </h3>
            </div>
            {financing.length === 0 ? (
              <p className="text-xs py-4" style={{ color: theme.muted }}>
                {isId
                  ? "Aset ini dimiliki 100% tanpa utang hipotek langsung (unencumbered)."
                  : "This asset is held unencumbered without a directly allocated CRE loan."}
              </p>
            ) : (
              <div className="space-y-3">
                {financing.map((f) => (
                  <div
                    key={f.id}
                    className="border p-3 text-xs space-y-1.5"
                    style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}
                  >
                    <div className="flex justify-between font-mono font-semibold">
                      <span>{f.facility_code}</span>
                      <span>{f.loan_code ?? ""}</span>
                    </div>
                    <div className="text-[11px]" style={{ color: theme.muted }}>
                      {f.lender_name} · {f.facility_type}
                    </div>
                    <div className="flex justify-between pt-1">
                      <span style={{ color: theme.muted }}>{isId ? "Sisa Pokok" : "Outstanding"}</span>
                      <span className="font-mono font-semibold">{fmtUsd(f.outstanding_balance, 0)}</span>
                    </div>
                    <div className="flex justify-between text-[11px] font-mono" style={{ color: theme.muted }}>
                      <span>{(f.interest_rate_apy * 100).toFixed(2)}% APY</span>
                      <span>LTV {f.ltv_pct.toFixed(1)}%</span>
                      <span>DSCR {f.dscr_at_origination.toFixed(2)}×</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Maintenance History */}
        <section className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
          <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: theme.border }}>
            <h3 className="font-serif text-lg inline-flex items-center gap-1.5">
              <Wrench className="w-4 h-4" style={{ color: theme.accent }} />
              <span>{isId ? "Riwayat Perawatan & Operasional Aset" : "Asset Maintenance & Facility Log"}</span>
            </h3>
            <span className="text-[11px] font-mono" style={{ color: theme.muted }}>
              {maintenanceLogs.length} {isId ? "catatan terbaru" : "recent records"}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                  <th className="py-2 pr-2">{isId ? "Hari" : "Day"}</th>
                  <th className="py-2 px-2">{isId ? "Pekerjaan" : "Type"}</th>
                  <th className="py-2 px-2">{isId ? "Kategori" : "Category"}</th>
                  <th className="py-2 px-2">Vendor</th>
                  <th className="py-2 px-2 text-right">{isId ? "Biaya" : "Cost"}</th>
                  <th className="py-2 pl-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {maintenanceLogs.slice(0, 15).map((m) => (
                  <tr key={m.id} className="border-b" style={{ borderColor: theme.border }}>
                    <td className="py-2 pr-2 font-mono">D{m.sim_day}</td>
                    <td className="py-2 px-2 font-medium">{m.maintenance_type}</td>
                    <td className="py-2 px-2 font-mono text-[11px] uppercase" style={{ color: theme.accent }}>
                      {m.category}
                    </td>
                    <td className="py-2 px-2" style={{ color: theme.muted }}>{m.vendor_name}</td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">{fmtUsd(m.cost, 2)}</td>
                    <td className="py-2 pl-2 text-center font-mono text-[10px] uppercase">{m.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
