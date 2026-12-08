"use client";

import Link from "next/link";
import {
  Building2,
  Database,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Landmark,
  Truck,
  Server,
  Info,
} from "lucide-react";
import type { BrandTheme } from "@/lib/brandThemes";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type { PropertyConfigDiagnostics } from "@/lib/propertyDiagnostics";
import type { AuthUser, BusinessSummary } from "@/lib/types";

interface PropertiesConfigurationViewProps {
  user: AuthUser | null;
  brand: BusinessSummary;
  theme: BrandTheme;
  diagnostics: PropertyConfigDiagnostics;
}

export function PropertiesConfigurationView({
  user,
  brand,
  theme,
  diagnostics,
}: PropertiesConfigurationViewProps) {
  const { locale, fmtUsd, fmtNum, fmtDate } = useI18n();
  const isId = locale === "id";
  const { simClock, consistency, intercompany, tableCounts, viewCounts } = diagnostics;

  const parityChecks = [
    {
      label: isId
        ? "Max Daily P&L Drift (accounting_drift)"
        : "Max Daily P&L Drift (accounting_drift)",
      val: consistency.maxAbsDrift.toFixed(4),
      ok: consistency.maxAbsDrift <= 0.0001,
    },
    {
      label: isId
        ? "Max Ledger Imbalance (Debit - Kredit)"
        : "Max Ledger Imbalance (SUM Debit - Credit)",
      val: consistency.maxLedgerImbalance.toFixed(4),
      ok: consistency.maxLedgerImbalance <= 0.0001,
    },
    {
      label: isId
        ? "Max Balance Sheet Imbalance (A - L - E)"
        : "Max Balance Sheet Imbalance (Assets - L - E)",
      val: consistency.maxBsImbalance.toFixed(4),
      ok: consistency.maxBsImbalance <= 0.0001,
    },
    {
      label: isId
        ? "Varians Eliminasi Holding (v_holding_consolidated_daily)"
        : "Holding Elimination Variance",
      val: consistency.holdingEliminationVariance.toFixed(4),
      ok: consistency.holdingEliminationVariance <= 0.0001,
    },
    {
      label: isId
        ? "Paritas Jam Simulasi (Clock vs Neraca)"
        : "Simulation Day Parity (Clock vs Balance Sheet)",
      val: `${consistency.simDayParityDiff}d (BS D${consistency.bsLatestSimDay})`,
      ok: consistency.simDayParityDiff === 0,
    },
    {
      label: isId
        ? "Paritas Kas (Treasury Bank vs Entitas vs Neraca)"
        : "Cash Parity (Bank vs Entity vs Balance Sheet)",
      val: fmtUsd(consistency.cashParityDiff, 4),
      ok: consistency.cashParityDiff <= 0.01,
    },
    {
      label: isId
        ? "Paritas Utang CRE (Bank vs Financing vs Neraca)"
        : "CRE Debt Parity (Bank vs Financing vs Balance Sheet)",
      val: fmtUsd(consistency.debtParityDiff, 4),
      ok: consistency.debtParityDiff <= 0.01,
    },
    {
      label: isId
        ? "Paritas Persediaan CIP (Proyek vs Neraca)"
        : "CIP Development Parity (Projects vs Balance Sheet)",
      val: fmtUsd(consistency.cipParityDiff, 4),
      ok: consistency.cipParityDiff <= 0.01,
    },
    {
      label: isId
        ? "Paritas Nilai Buku Properti (Aset vs Neraca)"
        : "Property Book Value Parity (Properties vs Balance Sheet)",
      val: fmtUsd(consistency.bookValueParityDiff, 4),
      ok: consistency.bookValueParityDiff <= 0.01,
    },
    {
      label: isId
        ? "Paritas Piutang Sewa (Sewa vs Neraca)"
        : "Rent Receivable Parity (Leases Arrears vs Balance Sheet)",
      val: fmtUsd(consistency.arParityDiff, 4),
      ok: consistency.arParityDiff <= 0.01,
    },
    {
      label: isId
        ? "Paritas Unit Terisi (Properti vs Kontrak Sewa Aktif)"
        : "Occupied Units vs Active Leases Parity Diff",
      val: `${consistency.occupiedUnitsParityDiff} ${isId ? "unit" : "units"}`,
      ok: consistency.occupiedUnitsParityDiff === 0,
    },
  ];

  return (
    <div style={{ backgroundColor: theme.bg, color: theme.ink }} className="min-h-screen">
      {/* Header */}
      <section
        className="border-b px-4 sm:px-6 lg:px-8 py-6"
        style={{ backgroundColor: theme.headerBg, borderColor: theme.border }}
      >
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <div
              className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em]"
              style={{ color: theme.accent }}
            >
              <Server className="w-3.5 h-3.5" />
              <span>
                {isId
                  ? "DIAGNOSTIK BACKEND BACA-SAJA · TANPA KREDENSIAL"
                  : "READ-ONLY BACKEND OBSERVABILITY · ZERO CREDENTIALS EXPOSED"}
              </span>
            </div>
            <h1 className="font-serif text-3xl tracking-tight">
              {brand.brand_name} —{" "}
              {isId ? "Konfigurasi & Diagnostik Sistem" : "System Configuration & Diagnostics"}
            </h1>
            <p className="text-sm max-w-3xl" style={{ color: theme.muted }}>
              {isId
                ? "Status koneksi Neon PostgreSQL, mesin simulasi properti, tabel/view Star Schema & dependensinya, rekonsiliasi 11 titik akuntansi, serta integrasi sewa & kredit antar-perusahaan."
                : "Neon PostgreSQL health, real-estate simulation engine clock, Star Schema tables/views & dependencies, 11-point accounting reconciliation, and intercompany telemetry."}
            </p>
          </div>

          {(user?.role === "admin" || user?.role === "analyst") && (
            <Link
              href="/configuration"
              className="px-3.5 py-2 text-xs font-mono text-white hover:opacity-90"
              style={{ backgroundColor: theme.wallDark }}
            >
              {isId ? "Buka Konfigurasi Holding →" : "Open Holding Configuration →"}
            </Link>
          )}
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div
          className="flex items-center gap-2 px-4 py-2.5 border text-xs"
          style={{ backgroundColor: theme.surfaceMuted, borderColor: theme.border, color: theme.muted }}
        >
          <Info className="w-4 h-4 shrink-0" style={{ color: theme.accent }} />
          <span>
            {isId
              ? "Halaman ini murni inspeksi sistem baca-saja (read-only). Tindakan operasional (sewa, akuisisi, perawatan, penjualan) dilakukan di Operasional & Keputusan; kueri SQL khusus di Lab SQL."
              : "This Configuration view is strictly read-only for system observability. Execute operational changes in Operations or Decisions, and run ad-hoc queries in SQL Lab."}
          </span>
        </div>

        {/* Top Infrastructure & Clock Strip */}
        <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
            <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "Status Koneksi Database" : "Database Connection"}
            </div>
            <div className="mt-1 font-serif text-xl inline-flex items-center gap-1.5" style={{ color: "#263B35" }}>
              <CheckCircle2 className="w-4 h-4" />
              <span>{diagnostics.dbStatus.toUpperCase()}</span>
            </div>
            <div className="mt-1 text-[11px] font-mono" style={{ color: theme.muted }}>
              Latency: {diagnostics.dbLatencyMs} ms
            </div>
          </div>

          <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
            <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "Lingkungan Aktif" : "Active Environment"}
            </div>
            <div className="mt-1 font-serif text-xl uppercase">{diagnostics.environment}</div>
            <div className="mt-1 text-[11px] font-mono" style={{ color: theme.muted }}>
              {diagnostics.region} · {diagnostics.nodeVersion}
            </div>
          </div>

          <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
            <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "Jam Mesin Simulasi" : "Simulation Engine"}
            </div>
            <div className="mt-1 font-serif text-xl">
              {isId ? "Hari" : "Day"} {simClock.currentSimDay}
            </div>
            <div className="mt-1 text-[11px] font-mono" style={{ color: theme.muted }}>
              {fmtDate(simClock.simDate)} · {simClock.isRunning ? "AUTO-RUN" : "MANUAL"}
            </div>
          </div>

          <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
            <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "Eksekusi Tick Terakhir" : "Last Tick Execution"}
            </div>
            <div className="mt-1 font-mono text-xs pt-1 break-all">
              {simClock.lastRealTickAt ?? (isId ? "Manual / Terinisialisasi" : "Manual / Seeded")}
            </div>
          </div>
        </section>

        {/* Consistency & Intercompany Grid */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: theme.border }}>
              <h2 className="font-serif text-lg inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" style={{ color: theme.accent }} />
                <span>
                  {isId ? "Validasi Konsistensi 11-Titik & Akuntansi" : "11-Point Accounting & Data Consistency"}
                </span>
              </h2>
              <span
                className={`inline-flex items-center gap-1 font-mono text-xs font-semibold ${
                  consistency.isReconciled ? "text-[#263B35]" : "text-red-700"
                }`}
              >
                {consistency.isReconciled ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5" />
                )}
                {consistency.isReconciled ? "ALL RECONCILED" : "VARIANCE"}
              </span>
            </div>
            <div className="space-y-1 text-xs">
              {parityChecks.map((chk) => (
                <div
                  key={chk.label}
                  className="flex justify-between items-center py-1 border-b last:border-b-0"
                  style={{ borderColor: theme.border }}
                >
                  <span style={{ color: theme.muted }}>{chk.label}</span>
                  <span className={`font-mono ${chk.ok ? "text-[#263B35]" : "text-red-700 font-semibold"}`}>
                    {chk.val} {chk.ok ? "✓" : "✕"}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: theme.border }}>
              <h2 className="font-serif text-lg inline-flex items-center gap-1.5">
                <Building2 className="w-4 h-4" style={{ color: theme.accent }} />
                <span>
                  {isId ? "Status Integrasi Antar-Perusahaan" : "Intercompany Integration Status"}
                </span>
              </h2>
            </div>

            <div className="space-y-2.5 text-xs">
              <div
                className="border p-3 space-y-1"
                style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}
              >
                <div className="font-mono font-semibold inline-flex items-center gap-1.5">
                  <Landmark className="w-3.5 h-3.5" style={{ color: "#B08D57" }} />
                  <span>Sterling &amp; Vale Bank</span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: theme.muted }}>
                    {isId ? "Rekening Treasury" : "Treasury Account"} ({intercompany.bankAccountCode ?? "—"})
                  </span>
                  <span className="font-mono">
                    {fmtUsd(intercompany.bankAccountBalance, 2)} (Diff {intercompany.cashParityDiff.toFixed(4)})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: theme.muted }}>
                    {isId ? "Pinjaman CRE Aktif" : "Active CRE Loans"} ({intercompany.activeCreLoansCount})
                  </span>
                  <span className="font-mono">
                    Bank {fmtUsd(intercompany.bankLoanPrincipalTotal, 2)} / Prop {fmtUsd(intercompany.propFinancingTotal, 2)}
                  </span>
                </div>
              </div>

              <div
                className="border p-3 space-y-2"
                style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}
              >
                <div className="font-mono font-semibold inline-flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5" style={{ color: "#B08D57" }} />
                  <span>
                    {isId
                      ? "Kontrak Sewa Komersial Internal (Holding)"
                      : "Internal Holding Commercial & Retail Leases"}
                  </span>
                </div>
                {intercompany.intercompanyLeases.length === 0 ? (
                  <p style={{ color: theme.muted }}>
                    {isId ? "Belum ada kontrak sewa antar-perusahaan." : "No intercompany leases configured."}
                  </p>
                ) : (
                  <div className="space-y-1">
                    {intercompany.intercompanyLeases.map((ic) => (
                      <div
                        key={ic.leaseCode}
                        className="flex justify-between items-center border-t pt-1 text-[11px]"
                        style={{ borderColor: theme.border }}
                      >
                        <div>
                          <span className="font-mono font-semibold">{ic.leaseCode}</span>{" "}
                          <span style={{ color: theme.muted }}>
                            ({ic.counterpartySlug} @ {ic.propertyCode})
                          </span>
                        </div>
                        <div className="font-mono uppercase">
                          {ic.status} · {fmtUsd(ic.monthlyTotal, 0)}/mo
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Tables & Star Schema Views Row Counts */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
            <h3 className="font-serif text-lg inline-flex items-center gap-1.5">
              <Database className="w-4 h-4" style={{ color: theme.accent }} />
              <span>
                {isId ? "Tabel Skema Properti (11 Tabel)" : "Real Estate Schema Tables (11 Tables)"}
              </span>
            </h3>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                  <th className="py-1.5">public.table_name</th>
                  <th className="py-1.5 text-right">{isId ? "Jumlah Baris" : "Row Count"}</th>
                </tr>
              </thead>
              <tbody>
                {tableCounts.map((tb) => (
                  <tr key={tb.tableName} className="border-b" style={{ borderColor: theme.border }}>
                    <td className="py-1.5 font-mono">{tb.tableName}</td>
                    <td className="py-1.5 text-right font-mono tabular-nums">{fmtNum(tb.rowCount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
            <h3 className="font-serif text-lg inline-flex items-center gap-1.5">
              <Database className="w-4 h-4" style={{ color: theme.accent }} />
              <span>
                {isId ? "Star Schema, View SQL & Dependensi (11 View)" : "Star Schema, SQL Views & Dependencies (11 Views)"}
              </span>
            </h3>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                  <th className="py-1.5">public.view_name</th>
                  <th className="py-1.5">{isId ? "Tabel Sumber" : "Source Dependencies"}</th>
                  <th className="py-1.5 text-right">{isId ? "Baris" : "Rows"}</th>
                </tr>
              </thead>
              <tbody>
                {viewCounts.map((vw) => (
                  <tr key={vw.viewName} className="border-b" style={{ borderColor: theme.border }}>
                    <td className="py-1.5 font-mono font-medium">{vw.viewName}</td>
                    <td className="py-1.5 text-[11px]" style={{ color: theme.muted }}>
                      {vw.sourceTables}
                    </td>
                    <td className="py-1.5 text-right font-mono tabular-nums">{fmtNum(vw.rowCount)}</td>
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
