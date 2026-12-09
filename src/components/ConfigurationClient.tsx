"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Database,
  Lock,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Table2,
  AlertTriangle,
} from "lucide-react";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type { AdminDiagnosticsPayload } from "@/lib/adminDiagnostics";
import type { AuthUser } from "@/lib/types";

interface ConfigurationClientProps {
  user: AuthUser | null;
  initialData: AdminDiagnosticsPayload | null;
}

type ConfigTab =
  | "overview"
  | "integrity"
  | "database"
  | "schema"
  | "activity"
  | "settings";

export function ConfigurationClient({
  user,
  initialData,
}: ConfigurationClientProps) {
  const { locale, fmtUsd, fmtNum } = useI18n();
  const isId = locale === "id";

  const [data, setData] = useState<AdminDiagnosticsPayload | null>(initialData);
  const [tab, setTab] = useState<ConfigTab>("overview");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  // Schema Explorer filters
  const [schemaSearch, setSchemaSearch] = useState("");
  const [schemaTypeFilter, setSchemaTypeFilter] = useState<"all" | "BASE TABLE" | "VIEW">("all");
  const [expandedTable, setExpandedTable] = useState<string | null>("orders");

  // Activity Log filters
  const [actCategoryFilter, setActCategoryFilter] = useState("all");
  const [actSeverityFilter, setActSeverityFilter] = useState("all");

  // Editable Configuration Form State (Admin only)
  const [configDraft, setConfigDraft] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const c of initialData?.configuration ?? []) {
      out[c.configKey] = c.configValue;
    }
    return out;
  });
  const [savingConfig, setSavingConfig] = useState(false);
  const [configNotice, setConfigNotice] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const isAdmin = user?.role === "admin";
  const isAnalyst = user?.role === "analyst";
  const hasAccess = isAdmin || isAnalyst;

  async function refreshDiagnostics() {
    setRefreshing(true);
    setRefreshError(null);
    try {
      const res = await fetch("/api/admin/diagnostics", { cache: "no-store" });
      const json = (await res.json()) as AdminDiagnosticsPayload & { error?: string };
      if (!res.ok) {
        setRefreshError(json.error ?? "Failed to refresh diagnostics.");
        return;
      }
      setData(json);
      if (json.configuration) {
        const nextDraft: Record<string, string> = {};
        for (const c of json.configuration) {
          nextDraft[c.configKey] = c.configValue;
        }
        setConfigDraft(nextDraft);
      }
    } catch {
      setRefreshError(
        isId ? "Gagal menyegarkan diagnostik jaringan." : "Network error refreshing diagnostics."
      );
    } finally {
      setRefreshing(false);
    }
  }

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingConfig(true);
    setConfigNotice(null);
    try {
      const res = await fetch("/api/admin/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ updates: configDraft }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        configuration?: NonNullable<AdminDiagnosticsPayload["configuration"]>;
      };
      if (!res.ok) {
        setConfigNotice({
          ok: false,
          message: json.error ?? (isId ? "Gagal menyimpan konfigurasi." : "Failed to save settings."),
        });
        return;
      }
      if (json.configuration) {
        setData((prev) =>
          prev ? { ...prev, configuration: json.configuration ?? prev.configuration } : prev
        );
      }
      setConfigNotice({
        ok: true,
        message: isId
          ? "Konfigurasi sistem berhasil disimpan & dicatat ke log aktivitas."
          : "Configuration updated and recorded in runtime activity log.",
      });
    } catch {
      setConfigNotice({
        ok: false,
        message: isId ? "Kesalahan jaringan saat menyimpan." : "Network error while saving.",
      });
    } finally {
      setSavingConfig(false);
    }
  }

  const filteredSchema = useMemo(() => {
    const list = data?.schemaExplorer ?? [];
    const q = schemaSearch.trim().toLowerCase();
    return list.filter((t) => {
      if (schemaTypeFilter !== "all" && t.tableType !== schemaTypeFilter) return false;
      if (!q) return true;
      return (
        t.tableName.toLowerCase().includes(q) ||
        t.columns.some((c) => c.name.toLowerCase().includes(q))
      );
    });
  }, [data?.schemaExplorer, schemaSearch, schemaTypeFilter]);

  const filteredActivity = useMemo(() => {
    const list = data?.activityLog?.entries ?? [];
    return list.filter((e) => {
      if (actCategoryFilter !== "all" && e.category !== actCategoryFilter) return false;
      if (actSeverityFilter !== "all" && e.severity !== actSeverityFilter) return false;
      return true;
    });
  }, [data?.activityLog?.entries, actCategoryFilter, actSeverityFilter]);

  // Role Gate for Unauthenticated, Customer, or Manager users
  if (!hasAccess || !data) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="bg-[#11151D] border border-[#262D3B] p-8 space-y-5">
          <div className="flex items-center gap-3 text-[#C8A252]">
            <Lock className="w-6 h-6 shrink-0" />
            <span className="font-mono text-xs uppercase tracking-[0.16em]">
              {isId ? "KONTROL AKSES BERBASIS PERAN (RBAC)" : "ROLE-BASED ACCESS CONTROL (RBAC)"}
            </span>
          </div>
          <h1 className="font-serif text-3xl text-[#F2ECE1]">
            {isId ? "Akses Konsol Konfigurasi Dibatasi" : "Configuration Console Access Restricted"}
          </h1>
          <p className="text-sm text-[#9AA4B2] leading-relaxed">
            {isId
              ? "Halaman diagnostik sistem, eksplorasi skema basis data, log aktivitas backend, dan pengaturan platform hanya tersedia untuk peran Admin (akses penuh) dan Analyst (hanya-baca Ringkasan Sistem & Audit Integritas Data)."
              : "System diagnostics, database schema inspection, backend activity logs, and operational configuration controls are restricted to Admin (full console) and Analyst (read-only System Overview & Data Integrity Audit)."}
          </p>
          <div className="p-4 bg-[#0B0D11] border border-[#1E2430] font-mono text-xs text-[#9AA4B2]">
            {user ? (
              <span>
                {isId ? "Masuk sebagai:" : "Signed in as:"}{" "}
                <strong className="text-[#F2ECE1]">{user.email}</strong> ({user.role.toUpperCase()})
              </span>
            ) : (
              <span>{isId ? "Status sesi: Tamu (belum masuk)" : "Session status: Guest (not signed in)"}</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/login"
              className="px-4 py-2 bg-[#C8A252] text-[#0B0D11] font-mono text-xs uppercase font-semibold hover:bg-[#D8B56B] transition-colors"
            >
              {isId ? "Masuk dengan Akun Admin / Analyst" : "Sign In as Admin / Analyst"}
            </Link>
            <Link
              href="/"
              className="px-4 py-2 border border-[#262D3B] text-[#9AA4B2] font-mono text-xs uppercase hover:text-[#F2ECE1] transition-colors"
            >
              {isId ? "Kembali ke Pusat Komando" : "Return to Command Center"}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const tabs: Array<{ key: ConfigTab; label: string; icon: React.ReactNode }> = isAdmin
    ? [
        { key: "overview", label: isId ? "Ringkasan Sistem" : "System Overview", icon: <Activity className="w-3.5 h-3.5" /> },
        { key: "integrity", label: isId ? "Integritas Data" : "Data Integrity", icon: <ShieldCheck className="w-3.5 h-3.5" /> },
        { key: "database", label: isId ? "Monitor Database" : "Database Monitor", icon: <Database className="w-3.5 h-3.5" /> },
        { key: "schema", label: "Schema Explorer", icon: <Table2 className="w-3.5 h-3.5" /> },
        { key: "activity", label: isId ? "Log Aktivitas" : "Activity Log", icon: <Server className="w-3.5 h-3.5" /> },
        { key: "settings", label: isId ? "Pengaturan & Infra" : "Settings & Infra", icon: <SlidersHorizontal className="w-3.5 h-3.5" /> },
      ]
    : [
        { key: "overview", label: isId ? "Ringkasan Sistem" : "System Overview", icon: <Activity className="w-3.5 h-3.5" /> },
        { key: "integrity", label: isId ? "Integritas Data" : "Data Integrity", icon: <ShieldCheck className="w-3.5 h-3.5" /> },
      ];

  const ov = data.systemOverview;
  const di = data.dataIntegrity;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Top Executive Header */}
      <section className="bg-[#11151D] border border-[#262D3B] p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-[0.16em] text-[#C8A252]">
              <span>
                {isId ? "KONSOL KONFIGURASI & OBSERVABILITAS" : "SYSTEM CONFIGURATION & OBSERVABILITY CONSOLE"}
              </span>
              <span className="px-2 py-0.5 bg-[#0B0D11] border border-[#262D3B] text-[#F2ECE1]">
                {isAdmin
                  ? isId
                    ? "AKSES PENUH ADMIN"
                    : "ADMIN FULL ACCESS"
                  : isId
                  ? "ANALYST HANYA-BACA"
                  : "ANALYST READ-ONLY SCOPE"}
              </span>
            </div>
            <h1 className="font-serif text-3xl text-[#F2ECE1] mt-2">
              {isId ? "Tata Kelola Platform & Diagnostik" : "Platform Governance & Diagnostics"}
            </h1>
            <p className="text-xs text-[#9AA4B2] mt-1">
              {isId
                ? "Pemantauan kesehatan Neon PostgreSQL real-time, audit integritas akuntansi zero-drift, eksplorasi skema, dan pengaturan runtime aman."
                : "Real-time Neon PostgreSQL telemetry, zero-drift accounting integrity audit, schema explorer, and whitelisted runtime parameters."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="px-3 py-2 bg-[#0B0D11] border border-[#262D3B] text-xs font-mono">
              <span className="text-[#6E7887]">DB LATENCY: </span>
              <span className="text-[#34D399] font-semibold">{ov.dbLatencyMs}ms</span>
            </div>
            <button
              type="button"
              onClick={refreshDiagnostics}
              disabled={refreshing}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#C8A252] text-[#0B0D11] font-mono text-xs uppercase font-semibold hover:bg-[#D8B56B] transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              {refreshing ? (isId ? "Menyegarkan..." : "Refreshing...") : isId ? "Segarkan" : "Refresh"}
            </button>
          </div>
        </div>

        {refreshError && (
          <div className="mt-4 p-3 bg-rose-950/50 border border-rose-700/60 text-xs font-mono text-rose-200">
            {refreshError}
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 mt-6 border-b border-[#262D3B] -mb-6 overflow-x-auto whitespace-nowrap">
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-mono uppercase border-b-2 transition-colors cursor-pointer shrink-0 ${
                tab === item.key
                  ? "border-[#C8A252] text-[#F2ECE1] bg-[#0B0D11]"
                  : "border-transparent text-[#9AA4B2] hover:text-[#F2ECE1]"
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {/* TAB 1: SYSTEM OVERVIEW (Admin + Analyst) */}
      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-[#11151D] border border-[#262D3B] p-4">
              <div className="text-[11px] font-mono uppercase text-[#6E7887]">
                {isId ? "Status Platform" : "Platform Health"}
              </div>
              <div className="mt-1.5 flex items-center gap-2 font-mono text-xl font-semibold text-[#34D399]">
                <CheckCircle2 className="w-5 h-5" />
                {ov.platformStatus === "healthy" ? (isId ? "SEHAT" : "HEALTHY") : "DEGRADED"}
              </div>
              <div className="text-[11px] font-mono text-[#9AA4B2] mt-1">
                {isId ? "Hari Simulasi" : "Sim Day"} D{String(ov.currentSimDay).padStart(3, "0")} · {ov.simDate}
              </div>
            </div>

            <div className="bg-[#11151D] border border-[#262D3B] p-4">
              <div className="text-[11px] font-mono uppercase text-[#6E7887]">
                {isId ? "Entitas & Pengguna" : "Entities & Users"}
              </div>
              <div className="mt-1.5 font-mono text-xl font-semibold text-[#F2ECE1]">
                {ov.activeBusinesses} / {ov.totalUsers}
              </div>
              <div className="text-[11px] font-mono text-[#9AA4B2] mt-1">
                {fmtNum(ov.totalCustomers)} {isId ? "pelanggan bersama" : "shared customers"}
              </div>
            </div>

            <div className="bg-[#11151D] border border-[#262D3B] p-4">
              <div className="text-[11px] font-mono uppercase text-[#6E7887]">
                {isId ? "Pesanan & Pengiriman" : "Orders & Shipments"}
              </div>
              <div className="mt-1.5 font-mono text-xl font-semibold text-[#F2ECE1] tabular-nums">
                {fmtNum(ov.totalOrders)}
              </div>
              <div className="text-[11px] font-mono text-[#9AA4B2] mt-1">
                {fmtNum(ov.totalShipments)} {isId ? "paket kurir" : "courier parcels"}
              </div>
            </div>

            <div className="bg-[#11151D] border border-[#262D3B] p-4">
              <div className="text-[11px] font-mono uppercase text-[#6E7887]">
                {isId ? "Buku Besar & Bank Tx" : "Ledger & Bank Tx"}
              </div>
              <div className="mt-1.5 font-mono text-xl font-semibold text-[#C8A252] tabular-nums">
                {fmtNum(ov.totalLedgerEntries)}
              </div>
              <div className="text-[11px] font-mono text-[#9AA4B2] mt-1">
                {fmtNum(ov.totalBankTx)} {isId ? "transaksi bank" : "bank sub-ledger tx"} · {ov.appliedMigrationsCount}{" "}
                {isId ? "migrasi" : "migrations"}
              </div>
            </div>
          </div>

          <div className="bg-[#11151D] border border-[#262D3B] p-5 text-xs text-[#9AA4B2] flex flex-wrap items-center justify-between gap-4">
            <div>
              <strong className="text-[#F2ECE1] font-mono uppercase">
                {isId ? "Jam Simulasi Global:" : "Global Simulation Clock:"}
              </strong>{" "}
              {ov.isRunning
                ? isId
                  ? "AUTO-RUN AKTIF"
                  : "AUTO-RUN ACTIVE"
                : isId
                ? "DIJEDA (KONTROL MANUAL)"
                : "PAUSED (MANUAL CONTROL)"}
            </div>
            <div className="font-mono text-[11px] text-[#6E7887]">
              {isId ? "Terakhir diperbarui:" : "Last sampled:"} {new Date(data.generatedAt).toLocaleString(isId ? "id-ID" : "en-US")}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DATA INTEGRITY AUDIT (Admin + Analyst) */}
      {tab === "integrity" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-[#11151D] border border-[#262D3B] p-4">
              <div className="text-[11px] font-mono uppercase text-[#6E7887]">
                {isId ? "Status Rekonsiliasi" : "Reconciliation Status"}
              </div>
              <div
                className={`mt-1.5 font-mono text-xl font-semibold ${
                  di.reconciliationStatus === "RECONCILED" ? "text-[#34D399]" : "text-rose-400"
                }`}
              >
                {di.reconciliationStatus}
              </div>
              <div className="text-[11px] font-mono text-[#9AA4B2] mt-1">
                Max Drift: {di.maxAbsDrift.toFixed(4)}
              </div>
            </div>

            <div className="bg-[#11151D] border border-[#262D3B] p-4">
              <div className="text-[11px] font-mono uppercase text-[#6E7887]">
                {isId ? "Varians Eliminasi IC" : "IC Elimination Variance"}
              </div>
              <div className="mt-1.5 font-mono text-xl font-semibold text-[#F2ECE1] tabular-nums">
                {fmtUsd(di.intercompanyEliminationVariance)}
              </div>
              <div className="text-[11px] font-mono text-[#9AA4B2] mt-1">
                {isId ? "Baris drift > 0:" : "Drift rows > 0:"} {di.driftRowsCount}
              </div>
            </div>

            <div className="bg-[#11151D] border border-[#262D3B] p-4">
              <div className="text-[11px] font-mono uppercase text-[#6E7887]">
                {isId ? "Order Tanpa Customer ID" : "Orphan Customer Orders"}
              </div>
              <div className="mt-1.5 font-mono text-xl font-semibold text-[#34D399] tabular-nums">
                {di.nullCustomerOrders}
              </div>
              <div className="text-[11px] font-mono text-[#9AA4B2] mt-1">
                {isId ? "Keterhubungan kohort 100%" : "Cohort FK linkage verified"}
              </div>
            </div>

            <div className="bg-[#11151D] border border-[#262D3B] p-4">
              <div className="text-[11px] font-mono uppercase text-[#6E7887]">
                {isId ? "Jadwal Kredit Yatim" : "Orphan Loan Schedules"}
              </div>
              <div className="mt-1.5 font-mono text-xl font-semibold text-[#34D399] tabular-nums">
                {di.orphanedLoanSchedules}
              </div>
              <div className="text-[11px] font-mono text-[#9AA4B2] mt-1">
                bank_loan_schedules → bank_loans
              </div>
            </div>
          </div>

          <section className="bg-[#11151D] border border-[#262D3B] overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-[#262D3B] bg-[#0B0D11]/60 font-serif text-lg text-[#F2ECE1]">
              {isId
                ? `Audit Rekonsiliasi Akuntansi Per Anak Perusahaan (${di.perBrandAudit.length} Entitas)`
                : `Per-Subsidiary Accounting Reconciliation Audit (${di.perBrandAudit.length} Entities)`}
            </div>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#262D3B] font-mono uppercase text-[#6E7887]">
                  <th className="py-2.5 px-4">{isId ? "Entitas" : "Subsidiary"}</th>
                  <th className="py-2.5 px-3">Slug</th>
                  <th className="py-2.5 px-3">{isId ? "Sektor" : "Sector"}</th>
                  <th className="py-2.5 px-3 text-right">{isId ? "Hari Terakhir" : "Latest Day"}</th>
                  <th className="py-2.5 px-3 text-right">{isId ? "Saldo Kas" : "Ending Cash"}</th>
                  <th className="py-2.5 px-3 text-right">Max Drift</th>
                  <th className="py-2.5 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2430]">
                {di.perBrandAudit.map((b) => (
                  <tr key={b.slug} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 px-4 font-medium text-[#F2ECE1]">{b.brandName}</td>
                    <td className="py-2.5 px-3 font-mono text-[#9AA4B2]">{b.slug}</td>
                    <td className="py-2.5 px-3 font-mono uppercase text-[#9AA4B2]">{b.sector}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#F2ECE1]">D{String(b.latestDay).padStart(3, "0")}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#F2ECE1]">{fmtUsd(b.endingCash)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#9AA4B2]">{b.maxAbsDrift.toFixed(4)}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-[#34D399]">{b.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {/* TAB 3: DATABASE MONITORING (Admin Only) */}
      {tab === "database" && isAdmin && data.databaseMonitoring && (
        <div className="space-y-6">
          <div className="bg-[#11151D] border border-[#262D3B] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-[11px] font-mono uppercase text-[#6E7887]">
                  {isId ? "Kapasitas Penyimpanan Neon Free Tier" : "Neon PostgreSQL Free Tier Storage"}
                </div>
                <div className="font-mono text-2xl font-semibold text-[#F2ECE1] mt-1">
                  {data.databaseMonitoring.dbSizeMb} MB{" "}
                  <span className="text-sm text-[#9AA4B2]">
                    / {data.databaseMonitoring.freeTierLimitMb} MB ({data.databaseMonitoring.usagePct}%)
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-6 text-xs font-mono">
                <div>
                  <span className="text-[#6E7887]">{isId ? "Koneksi Aktif:" : "Active Conns:"} </span>
                  <span className="text-[#F2ECE1]">{data.databaseMonitoring.activeConnections}</span>
                </div>
                <div>
                  <span className="text-[#6E7887]">{isId ? "Tabel:" : "Tables:"} </span>
                  <span className="text-[#F2ECE1]">{data.databaseMonitoring.tableCount}</span>
                </div>
                <div>
                  <span className="text-[#6E7887]">Views: </span>
                  <span className="text-[#F2ECE1]">{data.databaseMonitoring.viewCount}</span>
                </div>
              </div>
            </div>
            <div className="h-3 bg-[#0B0D11] border border-[#262D3B] overflow-hidden">
              <div
                className="h-full bg-[#C8A252] transition-all"
                style={{ width: `${Math.min(100, data.databaseMonitoring.usagePct)}%` }}
              />
            </div>
          </div>

          <section className="bg-[#11151D] border border-[#262D3B] overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-[#262D3B] bg-[#0B0D11]/60 font-serif text-lg text-[#F2ECE1]">
              {isId ? "15 Tabel Terbesar Berdasarkan Ukuran & Estimasi Baris" : "Top 15 Tables by Relation Size & Live Row Estimate"}
            </div>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#262D3B] font-mono uppercase text-[#6E7887]">
                  <th className="py-2.5 px-4">table_name</th>
                  <th className="py-2.5 px-3 text-right">{isId ? "Estimasi Baris" : "Live Row Estimate"}</th>
                  <th className="py-2.5 px-4 text-right">{isId ? "Ukuran Total (MB)" : "Total Size (MB)"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2430]">
                {data.databaseMonitoring.topTables.map((tb) => (
                  <tr key={tb.tableName} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 px-4 font-mono text-[#C8A252]">{tb.tableName}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#F2ECE1]">
                      {fmtNum(tb.rowEstimate)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#F2ECE1]">
                      {tb.totalSizeMb.toFixed(2)} MB
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {/* TAB 4: SCHEMA EXPLORER (Admin Only) */}
      {tab === "schema" && isAdmin && data.schemaExplorer && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#11151D] border border-[#262D3B] p-4">
            <input
              type="text"
              value={schemaSearch}
              onChange={(e) => setSchemaSearch(e.target.value)}
              placeholder={isId ? "Cari nama tabel atau kolom..." : "Filter table or column name..."}
              className="px-3 py-2 bg-[#0B0D11] border border-[#262D3B] text-xs font-mono text-[#F2ECE1] placeholder:text-[#6E7887] focus:outline-none focus:border-[#C8A252] w-full sm:w-72"
            />
            <div className="flex items-center gap-2 font-mono text-xs">
              {(["all", "BASE TABLE", "VIEW"] as const).map((tp) => (
                <button
                  key={tp}
                  type="button"
                  onClick={() => setSchemaTypeFilter(tp)}
                  className={`px-3 py-1.5 border cursor-pointer ${
                    schemaTypeFilter === tp
                      ? "border-[#C8A252] bg-[#0B0D11] text-[#F2ECE1]"
                      : "border-[#262D3B] text-[#9AA4B2]"
                  }`}
                >
                  {tp === "all" ? (isId ? "Semua" : "All") : tp}
                </button>
              ))}
              <span className="text-[#6E7887] ml-2">
                {filteredSchema.length} {isId ? "objek" : "objects"}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            {filteredSchema.map((tb) => {
              const isOpen = expandedTable === tb.tableName;
              return (
                <div key={tb.tableName} className="bg-[#11151D] border border-[#262D3B]">
                  <button
                    type="button"
                    onClick={() => setExpandedTable(isOpen ? null : tb.tableName)}
                    className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-white/[0.02] cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-mono uppercase border ${
                          tb.tableType === "VIEW"
                            ? "bg-emerald-950/60 border-emerald-700/40 text-emerald-300"
                            : "bg-[#0B0D11] border-[#262D3B] text-[#C8A252]"
                        }`}
                      >
                        {tb.tableType === "VIEW" ? "VIEW" : "TABLE"}
                      </span>
                      <span className="font-mono text-sm font-semibold text-[#F2ECE1]">
                        {tb.tableName}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-xs font-mono text-[#9AA4B2]">
                      <span>{tb.columns.length} cols</span>
                      {tb.tableType === "BASE TABLE" && (
                        <>
                          <span>~{fmtNum(tb.rowEstimate)} rows</span>
                          <span>{tb.sizeMb.toFixed(2)} MB</span>
                        </>
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="border-t border-[#262D3B] px-4 py-3 bg-[#0B0D11]/60 space-y-3 text-xs">
                      {tb.foreignKeys.length > 0 && (
                        <div className="font-mono text-[11px] text-[#9AA4B2] flex flex-wrap gap-2">
                          <span className="text-[#6E7887] uppercase">FK:</span>
                          {tb.foreignKeys.map((fk, idx) => (
                            <span key={`${fk.column}-${idx}`} className="px-2 py-0.5 bg-[#11151D] border border-[#262D3B]">
                              {fk.column} → {fk.refTable}.{fk.refColumn}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {tb.columns.map((col) => {
                          const isPk = tb.primaryKeys.includes(col.name);
                          return (
                            <div
                              key={col.name}
                              className="px-2.5 py-1.5 bg-[#11151D] border border-[#1E2430] flex items-center justify-between gap-2 font-mono text-[11px]"
                            >
                              <span className="truncate text-[#F2ECE1]">
                                {isPk && <span className="text-[#C8A252] mr-1">[PK]</span>}
                                {col.name}
                              </span>
                              <span className="text-[#6E7887] shrink-0">
                                {col.dataType}{col.nullable ? "?" : ""}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 5: BACKEND ACTIVITY LOG (Admin Only) */}
      {tab === "activity" && isAdmin && data.activityLog && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#11151D] border border-[#262D3B] p-4 text-xs font-mono">
            <div className="flex flex-wrap items-center gap-4">
              <span>
                24H EVENTS: <strong className="text-[#F2ECE1]">{data.activityLog.total24h}</strong>
              </span>
              <span>
                WARNINGS: <strong className="text-[#C8A252]">{data.activityLog.warnings24h}</strong>
              </span>
              <span>
                ERRORS: <strong className="text-rose-400">{data.activityLog.errors24h}</strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter category"
                value={actCategoryFilter}
                onChange={(e) => setActCategoryFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-[#0B0D11] border border-[#262D3B] text-[#F2ECE1] text-xs font-mono"
              >
                <option value="all">{isId ? "Semua Kategori" : "All Categories"}</option>
                <option value="auth">auth</option>
                <option value="simulation">simulation</option>
                <option value="decision">decision</option>
                <option value="sql_lab">sql_lab</option>
                <option value="configuration">configuration</option>
                <option value="system">system</option>
              </select>
              <select
                aria-label="Filter severity"
                value={actSeverityFilter}
                onChange={(e) => setActSeverityFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-[#0B0D11] border border-[#262D3B] text-[#F2ECE1] text-xs font-mono"
              >
                <option value="all">{isId ? "Semua Level" : "All Severities"}</option>
                <option value="info">info</option>
                <option value="warn">warn</option>
                <option value="error">error</option>
              </select>
            </div>
          </div>

          <section className="bg-[#11151D] border border-[#262D3B] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#262D3B] font-mono uppercase text-[#6E7887]">
                  <th className="py-2.5 px-4">{isId ? "Waktu" : "Timestamp"}</th>
                  <th className="py-2.5 px-3">{isId ? "Kategori" : "Category"}</th>
                  <th className="py-2.5 px-3">{isId ? "Aksi" : "Action"}</th>
                  <th className="py-2.5 px-3">{isId ? "Aktor" : "Actor"}</th>
                  <th className="py-2.5 px-3 text-right">HTTP</th>
                  <th className="py-2.5 px-3 text-right">{isId ? "Durasi" : "Duration"}</th>
                  <th className="py-2.5 px-4 text-right">{isId ? "Level" : "Severity"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2430]">
                {filteredActivity.map((ev) => (
                  <tr key={ev.id} className="hover:bg-white/[0.02]">
                    <td className="py-2 px-4 font-mono text-[#9AA4B2] whitespace-nowrap">
                      {new Date(ev.createdAt).toLocaleString(isId ? "id-ID" : "en-US")}
                    </td>
                    <td className="py-2 px-3 font-mono text-[#C8A252]">{ev.category}</td>
                    <td className="py-2 px-3 font-mono text-[#F2ECE1]">
                      {ev.action}
                      {Object.keys(ev.details).length > 0 && (
                        <div className="text-[10px] text-[#6E7887] truncate max-w-xs">
                          {JSON.stringify(ev.details)}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-3 font-mono text-[#9AA4B2]">
                      {ev.actorEmail ?? "guest"}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">{ev.statusCode}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{ev.durationMs}ms</td>
                    <td className="py-2 px-4 text-right font-mono uppercase">
                      <span
                        className={
                          ev.severity === "error"
                            ? "text-rose-400 font-semibold"
                            : ev.severity === "warn"
                            ? "text-[#C8A252] font-semibold"
                            : "text-[#34D399]"
                        }
                      >
                        {ev.severity}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {/* TAB 6: PLATFORM CONFIGURATION & INFRASTRUCTURE (Admin Only) */}
      {tab === "settings" && isAdmin && data.infrastructure && data.configuration && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Editable Whitelisted Settings */}
          <section className="lg:col-span-7 bg-[#11151D] border border-[#262D3B] p-6 space-y-5">
            <div>
              <h2 className="font-serif text-xl text-[#F2ECE1]">
                {isId ? "Pengaturan Operasional Platform (Aman & Tervalidasi)" : "Editable Platform Operational Settings"}
              </h2>
              <p className="text-xs text-[#9AA4B2] mt-1">
                {isId
                  ? "Hanya parameter non-destruktif yang diizinkan di sini; data historis & buku besar tidak pernah diubah."
                  : "Strictly whitelisted non-destructive operational defaults; historical simulation & ledger records cannot be altered here."}
              </p>
            </div>

            {configNotice && (
              <div
                className={`p-3 border text-xs font-mono flex items-center gap-2 ${
                  configNotice.ok
                    ? "bg-emerald-950/40 border-emerald-700/60 text-emerald-200"
                    : "bg-rose-950/50 border-rose-700/60 text-rose-200"
                }`}
              >
                {configNotice.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                {configNotice.message}
              </div>
            )}

            <form onSubmit={handleSaveConfig} className="space-y-4">
              {data.configuration.map((cfg) => {
                const val = configDraft[cfg.configKey] ?? cfg.configValue;
                return (
                  <div key={cfg.configKey} className="p-3.5 bg-[#0B0D11] border border-[#1E2430] space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label htmlFor={`cfg-${cfg.configKey}`} className="font-mono text-xs font-semibold text-[#C8A252]">
                        {cfg.configKey}
                      </label>
                      <span className="text-[10px] font-mono uppercase text-[#6E7887]">
                        {cfg.category} · {cfg.valueType}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#9AA4B2]">{cfg.description}</p>

                    {cfg.configKey === "default_locale" ? (
                      <select
                        id={`cfg-${cfg.configKey}`}
                        value={val}
                        onChange={(e) => setConfigDraft((d) => ({ ...d, [cfg.configKey]: e.target.value }))}
                        className="w-full px-3 py-2 bg-[#11151D] border border-[#262D3B] text-xs font-mono text-[#F2ECE1]"
                      >
                        <option value="en">en (English)</option>
                        <option value="id">id (Bahasa Indonesia)</option>
                      </select>
                    ) : cfg.configKey === "activity_log_verbosity" ? (
                      <select
                        id={`cfg-${cfg.configKey}`}
                        value={val}
                        onChange={(e) => setConfigDraft((d) => ({ ...d, [cfg.configKey]: e.target.value }))}
                        className="w-full px-3 py-2 bg-[#11151D] border border-[#262D3B] text-xs font-mono text-[#F2ECE1]"
                      >
                        <option value="errors">errors</option>
                        <option value="standard">standard</option>
                        <option value="verbose">verbose</option>
                      </select>
                    ) : cfg.valueType === "boolean" ? (
                      <select
                        id={`cfg-${cfg.configKey}`}
                        value={val}
                        onChange={(e) => setConfigDraft((d) => ({ ...d, [cfg.configKey]: e.target.value }))}
                        className="w-full px-3 py-2 bg-[#11151D] border border-[#262D3B] text-xs font-mono text-[#F2ECE1]"
                      >
                        <option value="true">true</option>
                        <option value="false">false</option>
                      </select>
                    ) : cfg.valueType === "number" ? (
                      <input
                        id={`cfg-${cfg.configKey}`}
                        type="number"
                        step="0.5"
                        value={val}
                        onChange={(e) => setConfigDraft((d) => ({ ...d, [cfg.configKey]: e.target.value }))}
                        className="w-full px-3 py-2 bg-[#11151D] border border-[#262D3B] text-xs font-mono text-[#F2ECE1]"
                      />
                    ) : (
                      <input
                        id={`cfg-${cfg.configKey}`}
                        type="text"
                        maxLength={160}
                        value={val}
                        placeholder={isId ? "(kosong = tidak ada banner)" : "(empty = no banner)"}
                        onChange={(e) => setConfigDraft((d) => ({ ...d, [cfg.configKey]: e.target.value }))}
                        className="w-full px-3 py-2 bg-[#11151D] border border-[#262D3B] text-xs font-mono text-[#F2ECE1]"
                      />
                    )}
                  </div>
                );
              })}

              <button
                type="submit"
                disabled={savingConfig}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#C8A252] text-[#0B0D11] font-mono text-xs uppercase font-semibold hover:bg-[#D8B56B] transition-colors cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {savingConfig
                  ? isId
                    ? "Menyimpan..."
                    : "Saving..."
                  : isId
                  ? "Simpan Konfigurasi"
                  : "Save Configuration"}
              </button>
            </form>
          </section>

          {/* Read-Only Infrastructure & Env Presence */}
          <section className="lg:col-span-5 space-y-6">
            <div className="bg-[#11151D] border border-[#262D3B] p-6 space-y-4">
              <h2 className="font-serif text-xl text-[#F2ECE1]">
                {isId ? "Status Infrastruktur & Environment" : "Infrastructure & Environment Status"}
              </h2>
              <div className="divide-y divide-[#1E2430] text-xs font-mono">
                <div className="py-2 flex justify-between">
                  <span className="text-[#6E7887]">Node.js</span>
                  <span className="text-[#F2ECE1]">{data.infrastructure.nodeVersion}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#6E7887]">Vercel Env</span>
                  <span className="text-[#C8A252] uppercase">{data.infrastructure.vercelEnv}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#6E7887]">Region</span>
                  <span className="text-[#F2ECE1]">{data.infrastructure.vercelRegion}</span>
                </div>
              </div>

              <div className="pt-2 space-y-2">
                <div className="text-[11px] font-mono uppercase text-[#6E7887]">
                  {isId ? "Kehadiran Env Var (Tanpa Rahasia)" : "Env Variable Presence (No Secrets Exposed)"}
                </div>
                {data.infrastructure.envPresence.map((ev) => (
                  <div
                    key={ev.key}
                    className="px-3 py-2 bg-[#0B0D11] border border-[#1E2430] flex items-center justify-between text-xs font-mono"
                  >
                    <span className="text-[#F2ECE1]">{ev.key}</span>
                    <span className={ev.present ? "text-[#34D399]" : "text-[#9AA4B2]"}>
                      {ev.present ? "CONFIGURED" : "UNSET"}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#11151D] border border-[#262D3B] p-6 space-y-3">
              <h2 className="font-serif text-lg text-[#F2ECE1]">
                {isId ? "Riwayat Migrasi Skema SQL" : "Applied SQL Migrations"}
              </h2>
              <div className="max-h-64 overflow-y-auto space-y-1.5 text-xs font-mono">
                {data.infrastructure.migrations.map((m) => (
                  <div
                    key={m.filename}
                    className="px-3 py-1.5 bg-[#0B0D11] border border-[#1E2430] flex items-center justify-between gap-2"
                  >
                    <span className="text-[#C8A252] truncate">{m.filename}</span>
                    <span className="text-[#6E7887] text-[10px] shrink-0">
                      {new Date(m.appliedAt).toISOString().slice(0, 10)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
