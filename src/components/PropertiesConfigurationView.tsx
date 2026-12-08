"use client";

import Link from "next/link";
import {
  Building2,
  Database,
  ShieldCheck,
  CheckCircle2,
  Landmark,
  Truck,
  Server,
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
              <Server className="w-3.5 h-3.5" />
              <span>{isId ? "OBSERVABILITAS BACKEND BACA-SAJA · TANPA KREDENSIAL" : "READ-ONLY BACKEND OBSERVABILITY · ZERO CREDENTIALS EXPOSED"}</span>
            </div>
            <h1 className="font-serif text-3xl tracking-tight">
              {brand.brand_name} — {isId ? "Konfigurasi & Diagnostik Sistem" : "System Configuration & Diagnostics"}
            </h1>
            <p className="text-sm" style={{ color: theme.muted }}>
              {isId
                ? "Status koneksi Neon PostgreSQL, mesin simulasi properti, jumlah baris tabel/view Star Schema, rekonsiliasi akuntansi, dan integrasi antar-perusahaan."
                : "Neon PostgreSQL health, property simulation engine clock, Star Schema table/view row counts, accounting parity, and intercompany telemetry."}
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
        {/* Top Infrastructure & Clock Strip */}
        <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
            <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "Status Koneksi Database" : "Database Connection"}
            </div>
            <div className="mt-1 font-serif text-xl inline-flex items-center gap-1.5 text-emerald-700">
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
              {simClock.lastRealTickAt ?? "Manual / Seeded"}
            </div>
          </div>
        </section>

        {/* Consistency & Intercompany Grid */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: theme.border }}>
              <h2 className="font-serif text-lg inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" style={{ color: theme.accent }} />
                <span>{isId ? "Pemeriksaan Konsistensi & Rekonsiliasi" : "Accounting Reconciliation & Data Consistency"}</span>
              </h2>
              <span className={`font-mono text-xs font-semibold ${consistency.isReconciled ? "text-emerald-700" : "text-red-700"}`}>
                {consistency.isReconciled ? "RECONCILED" : "VARIANCE"}
              </span>
            </div>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between py-1 border-b" style={{ borderColor: theme.border }}>
                <span>Max Daily P&amp;L Drift (accounting_drift)</span>
                <span className="font-mono">{consistency.maxAbsDrift.toFixed(4)}</span>
              </div>
              <div className="flex justify-between py-1 border-b" style={{ borderColor: theme.border }}>
                <span>Max Ledger Imbalance (SUM Debit - Credit)</span>
                <span className="font-mono">{consistency.maxLedgerImbalance.toFixed(4)}</span>
              </div>
              <div className="flex justify-between py-1 border-b" style={{ borderColor: theme.border }}>
                <span>Max Balance Sheet Imbalance (Assets - L - E)</span>
                <span className="font-mono">{consistency.maxBsImbalance.toFixed(4)}</span>
              </div>
              <div className="flex justify-between py-1 border-b" style={{ borderColor: theme.border }}>
                <span>Holding Intercompany Elimination Variance</span>
                <span className="font-mono">{consistency.holdingEliminationVariance.toFixed(4)}</span>
              </div>
              <div className="flex justify-between py-1">
                <span>Property Occupied Units vs Active Leases Parity Diff</span>
                <span className="font-mono">{consistency.occupiedUnitsParityDiff} units</span>
              </div>
            </div>
          </div>

          <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: theme.border }}>
              <h2 className="font-serif text-lg inline-flex items-center gap-1.5">
                <Building2 className="w-4 h-4" style={{ color: theme.accent }} />
                <span>{isId ? "Status Integrasi Antar-Perusahaan" : "Intercompany Integration Status"}</span>
              </h2>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="border p-3 space-y-1" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                <div className="font-mono font-semibold inline-flex items-center gap-1.5">
                  <Landmark className="w-3.5 h-3.5" style={{ color: theme.accent }} />
                  <span>Sterling &amp; Vale Bank</span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: theme.muted }}>Treasury Account ({intercompany.bankAccountCode ?? "—"})</span>
                  <span className="font-mono">{fmtUsd(intercompany.bankAccountBalance, 2)} (Diff {intercompany.cashParityDiff.toFixed(4)})</span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: theme.muted }}>Active CRE Loans ({intercompany.activeCreLoansCount})</span>
                  <span className="font-mono">Bank {fmtUsd(intercompany.bankLoanPrincipalTotal, 2)} / Prop {fmtUsd(intercompany.propFinancingTotal, 2)}</span>
                </div>
              </div>

              <div className="border p-3 space-y-1" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                <div className="font-mono font-semibold inline-flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5" style={{ color: theme.accent }} />
                  <span>Cairn Courier Co. (Optional Industrial Lease)</span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: theme.muted }}>Lease Contract ({intercompany.cairnLeaseCode ?? "None"})</span>
                  <span className="font-mono uppercase">
                    {intercompany.cairnLeaseStatus ?? "—"} · {fmtUsd(intercompany.cairnMonthlyRent, 0)}/mo
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Tables & Star Schema Views Row Counts */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
            <h3 className="font-serif text-lg inline-flex items-center gap-1.5">
              <Database className="w-4 h-4" style={{ color: theme.accent }} />
              <span>{isId ? "Tabel Skema Properti (11 Tabel)" : "Real Estate Schema Tables (11 Tables)"}</span>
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
              <span>{isId ? "Star Schema & View Analitik SQL (11 View)" : "Star Schema & SQL Views (11 Views)"}</span>
            </h3>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                  <th className="py-1.5">public.view_name</th>
                  <th className="py-1.5 text-right">{isId ? "Jumlah Baris" : "Row Count"}</th>
                </tr>
              </thead>
              <tbody>
                {viewCounts.map((vw) => (
                  <tr key={vw.viewName} className="border-b" style={{ borderColor: theme.border }}>
                    <td className="py-1.5 font-mono">{vw.viewName}</td>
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
