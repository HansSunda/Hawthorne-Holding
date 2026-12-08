"use client";

import Link from "next/link";
import {
  CheckCircle2,
  Database,
  Server,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import type { BrandTheme } from "@/lib/brandThemes";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type {
  AuthUser,
  BusinessOperatingParams,
  BusinessSummary,
  HoldingClock,
} from "@/lib/types";

export interface SubsidiaryDiagnosticsSummary {
  dbStatus: "connected" | "error";
  dbLatencyMs: number;
  environment: string;
  region: string;
  nodeVersion: string;
  tableCounts: Array<{ tableName: string; rowCount: number }>;
  bankAccountCode: string | null;
  bankAccountBalance: number;
}

interface SubsidiaryConfigurationViewProps {
  user: AuthUser | null;
  brand: BusinessSummary;
  clock: HoldingClock | null;
  theme: BrandTheme;
  params: BusinessOperatingParams;
  maxAbsDrift: number;
  maxLedgerImbalance: number;
  isReconciled: boolean;
  diagnostics: SubsidiaryDiagnosticsSummary;
}

export function SubsidiaryConfigurationView({
  user,
  brand,
  clock,
  theme,
  params,
  maxAbsDrift,
  maxLedgerImbalance,
  isReconciled,
  diagnostics,
}: SubsidiaryConfigurationViewProps) {
  const { locale, fmtUsd, fmtNum, fmtDate } = useI18n();
  const isId = locale === "id";
  const cashDiff = Math.abs(diagnostics.bankAccountBalance - brand.cash_balance);

  return (
    <div style={{ backgroundColor: theme.bg, color: theme.ink }} className="min-h-screen">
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
                  : "READ-ONLY BACKEND DIAGNOSTICS · ZERO CREDENTIALS EXPOSED"}
              </span>
            </div>
            <h1 className="font-serif text-3xl tracking-tight">
              {brand.brand_name} — {isId ? "Konfigurasi & Status Sistem" : "System Configuration & Status"}
            </h1>
            <p className="text-sm" style={{ color: theme.muted }}>
              {isId
                ? "Koneksi Neon PostgreSQL, parameter operasi aktif, jumlah baris tabel anak perusahaan, dan pemeriksaan rekonsiliasi akuntansi."
                : "Neon PostgreSQL connection health, active operating parameters, subsidiary table row counts, and accounting reconciliation checks."}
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
              {isId ? "Jam Simulasi Holding" : "Simulation Engine"}
            </div>
            <div className="mt-1 font-serif text-xl">
              {isId ? "Hari" : "Day"} {clock?.current_sim_day ?? brand.current_sim_day}
            </div>
            <div className="mt-1 text-[11px] font-mono" style={{ color: theme.muted }}>
              {fmtDate(clock?.sim_date ?? "2026-01-01")} · {clock?.is_running ? "AUTO-RUN" : "MANUAL"}
            </div>
          </div>

          <div className="bg-white border p-4" style={{ borderColor: theme.border }}>
            <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "Eksekusi Tick Terakhir" : "Last Tick Execution"}
            </div>
            <div className="mt-1 font-mono text-xs pt-1 break-all">
              {clock?.last_real_tick_at ?? (isId ? "Manual / Terinisialisasi" : "Manual / Seeded")}
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: theme.border }}>
              <h2 className="font-serif text-lg inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" style={{ color: theme.accent }} />
                <span>{isId ? "Rekonsiliasi & Konsistensi Akuntansi" : "Accounting Reconciliation & Parity"}</span>
              </h2>
              <span
                className={`font-mono text-xs font-semibold ${
                  isReconciled ? "text-emerald-700" : "text-red-700"
                }`}
              >
                {isReconciled ? "RECONCILED" : "VARIANCE"}
              </span>
            </div>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between py-1 border-b" style={{ borderColor: theme.border }}>
                <span>Max Daily P&amp;L Drift (accounting_drift)</span>
                <span className="font-mono">{maxAbsDrift.toFixed(4)}</span>
              </div>
              <div className="flex justify-between py-1 border-b" style={{ borderColor: theme.border }}>
                <span>Max Ledger Imbalance (Debit - Credit)</span>
                <span className="font-mono">{maxLedgerImbalance.toFixed(4)}</span>
              </div>
              <div className="flex justify-between py-1 border-b" style={{ borderColor: theme.border }}>
                <span>{isId ? "Saldo Kas Entitas" : "Entity Cash Balance"}</span>
                <span className="font-mono">{fmtUsd(brand.cash_balance, 2)}</span>
              </div>
              {diagnostics.bankAccountCode && (
                <div className="flex justify-between py-1">
                  <span>
                    Sterling &amp; Vale Treasury ({diagnostics.bankAccountCode})
                  </span>
                  <span className="font-mono">
                    {fmtUsd(diagnostics.bankAccountBalance, 2)} (Diff {cashDiff.toFixed(4)})
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: theme.border }}>
              <h2 className="font-serif text-lg inline-flex items-center gap-1.5">
                <SlidersHorizontal className="w-4 h-4" style={{ color: theme.accent }} />
                <span>{isId ? "Parameter Operasi Aktif (business_operating_params)" : "Active Operating Parameters"}</span>
              </h2>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="border p-2.5" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>Price Multiplier</div>
                <div className="font-mono font-semibold">{params.price_multiplier.toFixed(2)}x</div>
              </div>
              <div className="border p-2.5" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>Promo Discount</div>
                <div className="font-mono font-semibold">{params.promo_discount_pct.toFixed(1)}%</div>
              </div>
              <div className="border p-2.5" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>Staff / Shift</div>
                <div className="font-mono font-semibold">{params.staff_per_shift}</div>
              </div>
              <div className="border p-2.5" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>Daily Marketing</div>
                <div className="font-mono font-semibold">{fmtUsd(params.daily_marketing_budget, 0)}</div>
              </div>
              <div className="border p-2.5" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>Daily Rent Overhead</div>
                <div className="font-mono font-semibold">{fmtUsd(params.daily_rent_overhead, 0)}</div>
              </div>
              <div className="border p-2.5" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>MDR Rate</div>
                <div className="font-mono font-semibold">{(params.mdr_rate * 100).toFixed(2)}%</div>
              </div>
            </div>
          </div>
        </section>

        <section className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
          <h3 className="font-serif text-lg inline-flex items-center gap-1.5">
            <Database className="w-4 h-4" style={{ color: theme.accent }} />
            <span>{isId ? "Ringkasan Baris Tabel Anak Perusahaan" : "Subsidiary Table Row Counts"}</span>
          </h3>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                <th className="py-1.5">public.table_name</th>
                <th className="py-1.5 text-right">{isId ? "Jumlah Baris" : "Row Count"}</th>
              </tr>
            </thead>
            <tbody>
              {diagnostics.tableCounts.map((tb) => (
                <tr key={tb.tableName} className="border-b" style={{ borderColor: theme.border }}>
                  <td className="py-1.5 font-mono">{tb.tableName}</td>
                  <td className="py-1.5 text-right font-mono tabular-nums">{fmtNum(tb.rowCount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
