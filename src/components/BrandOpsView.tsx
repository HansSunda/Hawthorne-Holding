"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Play,
  Pause,
  CheckCircle2,
  AlertTriangle,
  Lock,
  LogIn,
  RefreshCw,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { AdvanceDaysControl } from "@/components/AdvanceDaysControl";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type { BrandTheme } from "@/lib/brandThemes";
import type { BrandOpsExtras } from "@/lib/brandQueries";
import type {
  AuthUser,
  BusinessOperatingParams,
  BusinessSummary,
  DailyPnlRow,
  HoldingClock,
  SectorType,
  UserRole,
} from "@/lib/types";

interface BrandOpsViewProps {
  user: AuthUser | null;
  brand: BusinessSummary;
  params: BusinessOperatingParams;
  clock: HoldingClock | null;
  theme: BrandTheme;
  pnlHistory: DailyPnlRow[];
  isReconciled: boolean;
  extras: BrandOpsExtras;
}

type OpsTabKey =
  | "transactions"
  | "inventory"
  | "supply_waste"
  | "marketing"
  | "events_opex"
  | "customers"
  | "daily"
  | "team";

function fmtUsd(val: number, decimals = 2): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val);
}

function fmtHour(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const suffix = h >= 12 ? "PM" : "AM";
  const hr12 = h % 12 === 0 ? 12 : h % 12;
  return `${hr12}:00 ${suffix}`;
}

function getSectorTabLabels(
  sector: SectorType,
  extras: BrandOpsExtras,
  pnlLength: number,
  usersLength: number
) {
  const txLabel =
    sector === "logistics"
      ? `SHIPMENTS (${extras.transactions.length})`
      : sector === "banking"
      ? `BANK LEDGER (${extras.transactions.length})`
      : `TRANSACTIONS (${extras.transactions.length})`;

  const invLabel =
    sector === "clothing"
      ? `SIZE MATRIX (${extras.inventoryTables.primaryRows.length})`
      : sector === "logistics"
      ? `FLEET & SLA (${extras.inventoryTables.primaryRows.length})`
      : sector === "banking"
      ? `LOAN BOOK (${extras.inventoryTables.primaryRows.length})`
      : `INVENTORY & BOM (${extras.inventoryTables.primaryRows.length})`;

  const supLabel =
    sector === "clothing"
      ? `RESTOCK & RETURNS (${extras.supplyTables.primaryRows.length})`
      : sector === "logistics"
      ? `ROUTES & LATE (${extras.supplyTables.primaryRows.length})`
      : sector === "banking"
      ? `UNDERWRITING & LOSS (${extras.supplyTables.primaryRows.length})`
      : `SUPPLY & WASTE (${extras.supplyTables.primaryRows.length})`;

  const mktLabel =
    sector === "clothing"
      ? "MARKETING & PROMO"
      : sector === "logistics"
      ? "3PL GROWTH & RATES"
      : sector === "banking"
      ? "ACQUIRING & FEES"
      : "MARKETING";

  const custLabel =
    sector === "logistics"
      ? `SENDER ACCOUNTS (${extras.customers.length})`
      : sector === "banking"
      ? `BORROWERS (${extras.customers.length})`
      : `CUSTOMERS (${extras.activeCustomersCount + extras.atRiskCustomersCount})`;

  return {
    transactions: txLabel,
    inventory: invLabel,
    supply_waste: supLabel,
    marketing: mktLabel,
    events_opex: `EVENTS & OPEX (${extras.decisionsLog.length + extras.macroSignals.length})`,
    customers: custLabel,
    daily: `DAILY P&L (${pnlLength}D)`,
    team: `TEAM & ROLES (${usersLength})`,
  };
}

const ROLES: UserRole[] = ["customer", "analyst", "manager", "admin"];

export function BrandOpsView({
  user,
  brand,
  params,
  clock,
  theme,
  pnlHistory,
  isReconciled,
  extras,
}: BrandOpsViewProps) {
  const router = useRouter();
  const { locale, t, fmtDate } = useI18n();
  const [tab, setTab] = useState<OpsTabKey>("transactions");
  const [busy, setBusy] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [advanceProgress, setAdvanceProgress] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [users, setUsers] = useState(extras.teamUsers);
  const [isAutoRunning, setIsAutoRunning] = useState(
    Boolean(brand.is_auto_running)
  );
  const [speed, setSpeed] = useState<number>(clock?.speed_multiplier ?? 1);
  const [seedInput, setSeedInput] = useState("20260101");
  const tabRailRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setIsAutoRunning(Boolean(brand.is_auto_running));
  }, [brand.is_auto_running]);

  useEffect(() => {
    if (typeof clock?.speed_multiplier === "number") {
      setSpeed(clock.speed_multiplier);
    }
  }, [clock?.speed_multiplier]);

  useEffect(() => {
    if (!isAutoRunning || advancing) return;
    const id = setInterval(async () => {
      try {
        const res = await fetch("/api/ops/tick", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          ticked?: boolean;
          result?: { toDay: number };
        };
        if (data.ticked) {
          setMsg(
            `Auto-Run simulated Day ${data.result?.toDay} for ${brand.brand_name}.`
          );
          router.refresh();
        }
      } catch {
        // ignore polling error
      }
    }, 15000);
    return () => clearInterval(id);
  }, [isAutoRunning, advancing, brand.brand_name, router]);

  const canManage = user?.role === "manager" || user?.role === "admin";
  const isAdmin = user?.role === "admin";

  const scrollTabs = (dir: -1 | 1) => {
    tabRailRef.current?.scrollBy({ left: dir * 240, behavior: "smooth" });
  };

  const netRev = pnlHistory.reduce((s, d) => s + d.net_revenue, 0);
  const grossRev = pnlHistory.reduce((s, d) => s + d.gross_revenue, 0);
  const discounts = pnlHistory.reduce((s, d) => s + d.discounts, 0);
  const cogs = pnlHistory.reduce((s, d) => s + d.cogs, 0);
  const grossProfit = netRev - cogs;
  const waste = pnlHistory.reduce((s, d) => s + d.waste_and_returns_cost, 0);
  const mktSpendTotal = pnlHistory.reduce((s, d) => s + d.marketing_cost, 0);
  const opex = pnlHistory.reduce(
    (s, d) =>
      s +
      d.labor_cost +
      d.rent_and_overhead +
      d.marketing_cost +
      d.shipping_expense +
      d.bank_fees_and_interest,
    0
  );
  const netProfit = pnlHistory.reduce((s, d) => s + d.net_profit, 0);
  const totalOrders = pnlHistory.reduce((s, d) => s + d.orders_count, 0);

  // 10-day period rollups for Marketing & Commercial Strategy tab
  const marketingPeriods = useMemo(() => {
    const buckets: Array<{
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
      const startD = slice[0].sim_day;
      const endD = slice[slice.length - 1].sim_day;
      buckets.push({
        label: `D${String(startD).padStart(3, "0")}–D${String(endD).padStart(3, "0")}`,
        volume: slice.reduce((a, b) => a + b.orders_count, 0),
        grossRev: slice.reduce((a, b) => a + b.gross_revenue, 0),
        discounts: slice.reduce((a, b) => a + b.discounts, 0),
        mktSpend: slice.reduce((a, b) => a + b.marketing_cost, 0),
        netRev: slice.reduce((a, b) => a + b.net_revenue, 0),
        netProfit: slice.reduce((a, b) => a + b.net_profit, 0),
      });
    }
    return buckets.reverse();
  }, [pnlHistory]);

  async function toggleBrandAuto() {
    setBusy(true);
    setMsg(null);
    setErr(null);
    const nextEnabled = !isAutoRunning;
    try {
      const res = await fetch("/api/ops/sim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_company_auto",
          businessId: brand.id,
          enabled: nextEnabled,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErr(data.error ?? "Failed to update Auto-Run toggle.");
        return;
      }
      setIsAutoRunning(nextEnabled);
      setMsg(
        `${brand.brand_name} Auto-Run ${nextEnabled ? "STARTED" : "PAUSED"}.`
      );
      router.refresh();
    } catch {
      setErr("Network error.");
    } finally {
      setBusy(false);
    }
  }

  async function updateSpeed(nextSpeed: number) {
    setSpeed(nextSpeed);
    setErr(null);
    try {
      const res = await fetch("/api/ops/sim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_speed",
          speed_multiplier: nextSpeed,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErr(data.error ?? "Failed to update speed.");
        return;
      }
      setMsg(`Auto-Run cadence updated to ${nextSpeed}×.`);
      router.refresh();
    } catch {
      setErr("Network error.");
    }
  }

  async function resetDataset() {
    if (
      !window.confirm(
        "Reset seluruh dataset Hawthorne Holding (ke-10 perusahaan) kembali ke Day 0 (2026-01-01) dengan seed ini? Seluruh transaksi, P&L, dan log simulasi akan di-reset."
      )
    ) {
      return;
    }
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const seedNum = Number(seedInput) || 20260101;
      const res = await fetch("/api/ops/sim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_simulation", seed: seedNum }),
      });
      const data = (await res.json()) as { error?: string; seed?: number };
      if (!res.ok) {
        setErr(data.error ?? "Failed to reset dataset.");
        return;
      }
      setIsAutoRunning(false);
      setSpeed(1);
      setMsg(
        `Dataset reset cleanly to Day 0 (2026-01-01) with deterministic seed ${data.seed ?? seedNum}.`
      );
      router.refresh();
    } catch {
      setErr("Network error while resetting dataset.");
    } finally {
      setBusy(false);
    }
  }

  async function advanceDays(requestedDays: number) {
    const totalDays = Math.max(
      1,
      Math.min(365, Math.floor(Number(requestedDays) || 1))
    );
    const CHUNK_SIZE = 3;

    setBusy(true);
    setAdvancing(true);
    setAdvanceProgress(totalDays > CHUNK_SIZE ? `0/${totalDays}D` : null);
    setMsg(null);
    setErr(null);

    let remaining = totalDays;
    let completed = 0;
    let lastToDay = 0;

    type AdvanceResp = { error?: string; result?: { toDay: number } };
    const runChunk = async (chunk: number) => {
      const res = await fetch("/api/ops/sim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "advance",
          days: chunk,
          targetSlugs: isAutoRunning ? undefined : [brand.slug],
          respectAutoToggles: isAutoRunning,
        }),
      });
      const raw = await res.text();
      let data: AdvanceResp | null = null;
      try {
        data = raw ? (JSON.parse(raw) as AdvanceResp) : null;
      } catch {
        data = null;
      }
      return { res, raw, data };
    };

    try {
      while (remaining > 0) {
        const chunk = Math.min(CHUNK_SIZE, remaining);
        if (totalDays > CHUNK_SIZE) {
          setAdvanceProgress(`${completed}/${totalDays}D`);
        }
        let { res, raw, data } = await runChunk(chunk);
        if (res.status === 409) {
          await new Promise((r) => setTimeout(r, 1500));
          ({ res, raw, data } = await runChunk(chunk));
        }
        if (!res.ok || !data?.result) {
          setErr(
            data?.error ??
              `HTTP ${res.status}: ${raw.replace(/<[^>]+>/g, " ").trim().slice(0, 120) || "Failed to advance simulation."}`
          );
          if (completed > 0) {
            router.refresh();
          }
          return;
        }
        lastToDay = data.result.toDay;
        completed += chunk;
        remaining -= chunk;
        if (totalDays > CHUNK_SIZE) {
          setAdvanceProgress(`${completed}/${totalDays}D`);
        }
      }

      setMsg(`Simulated ${totalDays} day(s) through Day ${lastToDay}.`);
      router.refresh();
    } catch {
      setErr("Network error.");
      if (completed > 0) {
        router.refresh();
      }
    } finally {
      setAdvanceProgress(null);
      setAdvancing(false);
      setBusy(false);
    }
  }

  async function updateUserRole(userId: string, role: UserRole) {
    setErr(null);
    setMsg(null);
    const res = await fetch("/api/ops/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, role }),
    });
    const data = (await res.json()) as { error?: string; user?: AuthUser };
    if (!res.ok) {
      setErr(data.error ?? "Failed to update role.");
      return;
    }
    setUsers((prev) =>
      prev.map((u) => (u.id === userId && data.user ? data.user : u))
    );
    setMsg(`Updated role for ${data.user?.email} to ${role}.`);
    router.refresh();
  }

  const labels = getSectorTabLabels(
    brand.sector,
    extras,
    pnlHistory.length,
    users.length
  );

  const tabItems: Array<{ key: OpsTabKey; label: string }> = [
    { key: "transactions", label: labels.transactions },
    { key: "inventory", label: labels.inventory },
    { key: "supply_waste", label: labels.supply_waste },
    { key: "marketing", label: labels.marketing },
    { key: "events_opex", label: labels.events_opex },
    { key: "customers", label: labels.customers },
    { key: "daily", label: labels.daily },
    ...(isAdmin ? [{ key: "team" as const, label: labels.team }] : []),
  ];

  const isLogistics = brand.sector === "logistics";
  const isBanking = brand.sector === "banking";

  return (
    <div>
      {/* Editorial Control Ribbon */}
      <section
        className="border-b"
        style={{ backgroundColor: theme.headerBg, borderColor: theme.border }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <div
              className="text-xs font-mono uppercase tracking-[0.14em] mb-1.5"
              style={{ color: theme.muted }}
            >
              {t.ops.brandEyebrow} · {brand.brand_name.toUpperCase()} ·{" "}
              {clock?.sim_date ? fmtDate(clock.sim_date) : "2026-03-02"}
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl tracking-tight">
              {t.ops.brandTitle}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <button
              type="button"
              disabled={!canManage || busy}
              onClick={() => void toggleBrandAuto()}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 border transition-colors disabled:opacity-50 cursor-pointer ${
                isAutoRunning
                  ? "bg-[#235E45] text-white border-[#235E45]"
                  : "bg-white hover:border-black"
              }`}
              style={isAutoRunning ? undefined : { borderColor: theme.ink, color: theme.ink }}
            >
              {isAutoRunning ? (
                <>
                  <Pause className="w-3.5 h-3.5" /> {t.common.paused}
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" /> {t.ops.enableAll.split(" ")[0]}
                </>
              )}
            </button>
            <select
              aria-label="Simulation speed"
              disabled={!canManage || busy}
              value={String(speed)}
              onChange={(e) => void updateSpeed(Number(e.target.value))}
              className="px-2.5 py-2 bg-white border disabled:opacity-50"
              style={{ borderColor: theme.border, color: theme.ink }}
            >
              <option value="1">1× (5m/day)</option>
              <option value="4">4× (75s/day)</option>
              <option value="12">12× (25s/day)</option>
            </select>
            <div className="h-6 w-px mx-0.5 hidden sm:block" style={{ backgroundColor: theme.border }} />
            <AdvanceDaysControl
              disabled={!canManage || busy}
              advancing={advancing}
              progressLabel={advanceProgress}
              onAdvance={advanceDays}
              inkColor={theme.ink}
              borderColor={theme.border}
              mutedColor={theme.muted}
            />
            {isAdmin && (
              <div
                className="flex items-center border bg-white"
                style={{ borderColor: theme.border }}
              >
                <input
                  type="number"
                  aria-label="Deterministic seed"
                  value={seedInput}
                  onChange={(e) => setSeedInput(e.target.value)}
                  disabled={busy}
                  className="w-24 px-2 py-2 text-xs font-mono focus:outline-none disabled:opacity-50"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void resetDataset()}
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-mono uppercase text-[#B5382A] border-l hover:bg-[#B5382A]/10 disabled:opacity-50 cursor-pointer"
                  style={{ borderColor: theme.border }}
                  title="Reset Holding dataset back to Day 0 (Admin only)"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {t.common.reset}
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => router.refresh()}
              className="p-2 border bg-white hover:border-black cursor-pointer"
              style={{ borderColor: theme.border, color: theme.muted }}
              title="Refresh Ledger"
              aria-label="Refresh Ledger"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {!canManage && (
          <div
            className="border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
            style={{
              backgroundColor: theme.surfaceMuted,
              borderColor: theme.border,
            }}
          >
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4" style={{ color: theme.accent }} />
              <span>
                {t.common.readOnlyRole}
              </span>
            </div>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-white font-mono uppercase"
              style={{ backgroundColor: theme.ink }}
            >
              <LogIn className="w-3.5 h-3.5" />
              {t.nav.signIn}
            </Link>
          </div>
        )}

        {msg && (
          <div className="p-3 border border-emerald-300 bg-emerald-50 text-xs font-mono text-emerald-900">
            {msg}
          </div>
        )}
        {err && (
          <div className="p-3 border border-red-300 bg-red-50 text-xs font-mono text-red-800">
            {err}
          </div>
        )}

        {/* Active Market & Operational Signals Banner */}
        <div
          className="border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono"
          style={{
            borderColor: theme.accent,
            backgroundColor: theme.accentSoft,
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="uppercase font-semibold"
              style={{ color: theme.accent }}
            >
              ACTIVE SIGNALS:
            </span>
            {extras.latestSignal && (
              <span>
                <strong>D{extras.latestSignal.sim_day}</strong> · Weather:{" "}
                <strong className="uppercase">
                  {extras.latestSignal.weather_condition}
                </strong>
                {extras.latestSignal.is_payday_window ? " · Payday Window" : ""}
              </span>
            )}
            {extras.decisionsLog[0] && (
              <span>
                {" "}
                · Policy: <strong>{extras.decisionsLog[0].title}</strong> (D
                {extras.decisionsLog[0].sim_day})
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setTab("events_opex")}
            className="underline cursor-pointer"
            style={{ color: theme.accent }}
          >
            Inspect Events →
          </button>
        </div>

        {/* SQL Double-Check Banner */}
        <div
          className="border bg-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          style={{ borderColor: theme.border }}
        >
          <div className="flex items-start gap-2.5">
            {isReconciled ? (
              <CheckCircle2 className="w-4 h-4 text-[#235E45] mt-0.5 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-[#B5382A] mt-0.5 shrink-0" />
            )}
            <div>
              <div className="text-xs font-mono uppercase font-semibold">
                SQL DOUBLE-CHECK ACCOUNTING AUDIT —{" "}
                <span
                  className={
                    isReconciled ? "text-[#235E45]" : "text-[#B5382A]"
                  }
                >
                  {isReconciled ? "RECONCILED (0.0000 DRIFT)" : "DRIFT DETECTED"}
                </span>
              </div>
              <div className="text-xs" style={{ color: theme.muted }}>
                Cash &amp; Asset Delta = Net Profit · Balanced Double-Entry Journal
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-mono tabular-nums">
            <div>
              <div className="text-[10px]" style={{ color: theme.muted }}>
                NET REV
              </div>
              <div className="font-semibold">{fmtUsd(netRev)}</div>
            </div>
            <div>
              <div className="text-[10px]" style={{ color: theme.muted }}>
                DISCOUNTS
              </div>
              <div className="font-semibold">{fmtUsd(discounts)}</div>
            </div>
            <div>
              <div className="text-[10px]" style={{ color: theme.muted }}>
                {isBanking ? "COST OF FUNDS" : "COGS"}
              </div>
              <div className="font-semibold">{fmtUsd(cogs)}</div>
            </div>
            <div>
              <div className="text-[10px]" style={{ color: theme.muted }}>
                {isBanking ? "PROVISIONS" : brand.sector === "clothing" ? "RETURNS" : "WASTE"}
              </div>
              <div className="font-semibold">{fmtUsd(waste)}</div>
            </div>
            <div>
              <div className="text-[10px]" style={{ color: theme.muted }}>
                OPEX
              </div>
              <div className="font-semibold">{fmtUsd(opex)}</div>
            </div>
          </div>
        </div>

        {/* 6 Editorial KPI Columns */}
        <div
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-5 py-4 border-y"
          style={{ borderColor: theme.border }}
        >
          <div>
            <div
              className="text-[11px] font-mono uppercase"
              style={{ color: theme.muted }}
            >
              Net Revenue
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              {fmtUsd(netRev)}
            </div>
            <div
              className="text-[11px] font-mono"
              style={{ color: theme.muted }}
            >
              {totalOrders.toLocaleString()}{" "}
              {isLogistics ? "shipments" : isBanking ? "ledger tx" : "orders"}
            </div>
          </div>
          <div>
            <div
              className="text-[11px] font-mono uppercase"
              style={{ color: theme.muted }}
            >
              Gross Profit
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#235E45]">
              {fmtUsd(grossProfit)}
            </div>
            <div
              className="text-[11px] font-mono"
              style={{ color: theme.muted }}
            >
              {netRev > 0 ? ((grossProfit / netRev) * 100).toFixed(1) : "0.0"}%
              margin
            </div>
          </div>
          <div>
            <div
              className="text-[11px] font-mono uppercase"
              style={{ color: theme.muted }}
            >
              Net Profit (P&amp;L)
            </div>
            <div
              className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                netProfit >= 0 ? "text-[#235E45]" : "text-[#B5382A]"
              }`}
            >
              {fmtUsd(netProfit)}
            </div>
            <div
              className="text-[11px] font-mono"
              style={{ color: theme.muted }}
            >
              {netRev > 0 ? ((netProfit / netRev) * 100).toFixed(1) : "0.0"}% net
              margin
            </div>
          </div>
          <div>
            <div
              className="text-[11px] font-mono uppercase"
              style={{ color: theme.muted }}
            >
              OpEx + {isBanking ? "Prov" : "Waste"}
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#B5382A]">
              {fmtUsd(opex + waste)}
            </div>
            <div
              className="text-[11px] font-mono"
              style={{ color: theme.muted }}
            >
              {isBanking ? "Prov" : "Waste"} {fmtUsd(waste)}
            </div>
          </div>
          <div>
            <div
              className="text-[11px] font-mono uppercase"
              style={{ color: theme.muted }}
            >
              Cash Balance
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              {fmtUsd(brand.cash_balance)}
            </div>
            <div
              className="text-[11px] font-mono"
              style={{ color: theme.muted }}
            >
              Start {fmtUsd(brand.opening_cash)}
            </div>
          </div>
          <div>
            <div
              className="text-[11px] font-mono uppercase"
              style={{ color: theme.muted }}
            >
              {extras.sixthKpi.label}
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              {extras.sixthKpi.value}
            </div>
            <div
              className="text-[11px] font-mono"
              style={{ color: theme.accent }}
            >
              {extras.sixthKpi.sub}
            </div>
          </div>
        </div>

        {/* Single-Row Horizontal Carousel Tab Bar (TEAM & ROLES right beside DAILY P&L) */}
        <section>
          <div
            className="flex items-center border-b gap-1"
            style={{ borderColor: theme.border }}
          >
            <button
              type="button"
              onClick={() => scrollTabs(-1)}
              aria-label="Scroll tabs left"
              className="shrink-0 p-1.5 mb-1 border bg-white hover:border-black transition-colors cursor-pointer"
              style={{ borderColor: theme.border, color: theme.muted }}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>

            <div
              ref={tabRailRef}
              className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto flex-nowrap whitespace-nowrap scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {tabItems.map((item) => {
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTab(item.key)}
                    className="px-3.5 py-2.5 text-xs font-mono uppercase tracking-wider border-b-2 transition-colors shrink-0 cursor-pointer"
                    style={{
                      borderColor: active ? theme.accent : "transparent",
                      color: active ? theme.ink : theme.muted,
                      fontWeight: active ? 600 : 400,
                    }}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => scrollTabs(1)}
              aria-label="Scroll tabs right"
              className="shrink-0 p-1.5 mb-1 border bg-white hover:border-black transition-colors cursor-pointer"
              style={{ borderColor: theme.border, color: theme.muted }}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* TAB 1: TRANSACTIONS / SHIPMENTS / BANK LEDGER */}
          {tab === "transactions" && (
            <div
              className="border-x border-b bg-white overflow-x-auto"
              style={{ borderColor: theme.border }}
            >
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className="border-b font-mono uppercase"
                    style={{
                      borderColor: theme.border,
                      backgroundColor: theme.headerBg,
                      color: theme.muted,
                    }}
                  >
                    <th className="py-3 px-4">
                      {isLogistics ? "Shipment #" : isBanking ? "Tx #" : "Order #"}
                    </th>
                    <th className="py-3 px-3">Sim Time</th>
                    <th className="py-3 px-3">
                      {isLogistics ? "Sender" : isBanking ? "Counterparty / Loan" : "Customer"}
                    </th>
                    <th className="py-3 px-3">Src</th>
                    <th className="py-3 px-3">
                      {isLogistics ? "SLA / Route" : isBanking ? "Memo" : "Items"}
                    </th>
                    <th className="py-3 px-3 text-right">
                      {isBanking || isLogistics ? "Cost" : "Disc"}
                    </th>
                    <th className="py-3 px-3 text-right">
                      {isBanking ? "Amount" : "Net Rev"}
                    </th>
                    <th className="py-3 px-3 text-right">
                      {isBanking ? "Impact" : isLogistics ? "Profit" : "GP"}
                    </th>
                    <th className="py-3 px-4 text-right">
                      {isBanking ? "Type" : "Rating"}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {extras.transactions.map((t) => (
                    <tr
                      key={t.id}
                      className="border-b"
                      style={{ borderColor: theme.headerBg }}
                    >
                      <td className="py-2.5 px-4 font-mono font-medium whitespace-nowrap">
                        {t.code}
                      </td>
                      <td
                        className="py-2.5 px-3 font-mono whitespace-nowrap tabular-nums"
                        style={{ color: theme.muted }}
                      >
                        D{String(t.sim_day).padStart(3, "0")} · {fmtHour(t.hour)}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium">{t.party}</div>
                        <div
                          className="text-[11px] font-mono"
                          style={{ color: theme.muted }}
                        >
                          {t.sub_party}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        <span
                          className="px-1.5 py-0.5 text-[10px] uppercase border"
                          style={{
                            borderColor: theme.border,
                            backgroundColor: theme.surfaceMuted,
                          }}
                        >
                          {t.source}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 max-w-xs truncate" title={t.detail}>
                        {t.detail}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {isBanking || isLogistics
                          ? t.cost > 0
                            ? fmtUsd(t.cost)
                            : "—"
                          : t.discount > 0
                          ? `-${fmtUsd(t.discount)}`
                          : "—"}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">
                        {fmtUsd(t.amount)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                          t.profit >= 0 ? "text-[#235E45]" : "text-[#B5382A]"
                        }`}
                      >
                        {fmtUsd(t.profit)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-[11px]">
                        {t.metric_label}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 2: INVENTORY & BOM / SIZE MATRIX / FLEET / LOAN BOOK */}
          {tab === "inventory" && (
            <div className="space-y-6 pt-4">
              <div
                className="bg-white border overflow-x-auto"
                style={{ borderColor: theme.border }}
              >
                <div
                  className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2"
                  style={{
                    borderColor: theme.border,
                    backgroundColor: theme.headerBg,
                  }}
                >
                  <span className="text-xs font-mono uppercase tracking-wider font-semibold">
                    {extras.inventoryTables.primaryTitle}
                  </span>
                  <span className="text-[11px] font-mono" style={{ color: theme.muted }}>
                    {extras.inventoryTables.primarySubtitle}
                  </span>
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr
                      className="border-b font-mono uppercase"
                      style={{ borderColor: theme.border, color: theme.muted }}
                    >
                      {extras.inventoryTables.primaryHeaders.map((h) => (
                        <th key={h} className="py-2.5 px-3">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {extras.inventoryTables.primaryRows.map((row, idx) => (
                      <tr
                        key={idx}
                        className="border-b"
                        style={{ borderColor: theme.headerBg }}
                      >
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className={`py-2.5 px-3 ${
                              cIdx === 0 || cIdx >= row.length - 3
                                ? "font-mono"
                                : "font-medium"
                            }`}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div
                className="bg-white border overflow-x-auto"
                style={{ borderColor: theme.border }}
              >
                <div
                  className="px-4 py-3 border-b text-xs font-mono uppercase tracking-wider font-semibold"
                  style={{
                    borderColor: theme.border,
                    backgroundColor: theme.headerBg,
                  }}
                >
                  {extras.inventoryTables.secondaryTitle}
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr
                      className="border-b font-mono uppercase"
                      style={{ borderColor: theme.border, color: theme.muted }}
                    >
                      {extras.inventoryTables.secondaryHeaders.map((h) => (
                        <th key={h} className="py-2.5 px-3">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {extras.inventoryTables.secondaryRows.map((row, idx) => (
                      <tr
                        key={idx}
                        className="border-b"
                        style={{ borderColor: theme.headerBg }}
                      >
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className={`py-2 px-3 ${
                              cIdx === 1 ? "font-medium" : "font-mono"
                            }`}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: SUPPLY & WASTE / RETURNS / ROUTES / UNDERWRITING */}
          {tab === "supply_waste" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4">
              <div
                className="lg:col-span-7 bg-white border overflow-x-auto"
                style={{ borderColor: theme.border }}
              >
                <div
                  className="px-4 py-3 border-b flex flex-col gap-0.5"
                  style={{
                    borderColor: theme.border,
                    backgroundColor: theme.headerBg,
                  }}
                >
                  <span className="text-xs font-mono uppercase tracking-wider font-semibold">
                    {extras.supplyTables.primaryTitle}
                  </span>
                  <span className="text-[11px] font-mono" style={{ color: theme.muted }}>
                    {extras.supplyTables.primarySubtitle}
                  </span>
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr
                      className="border-b font-mono uppercase"
                      style={{ borderColor: theme.border, color: theme.muted }}
                    >
                      {extras.supplyTables.primaryHeaders.map((h) => (
                        <th key={h} className="py-2.5 px-3">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {extras.supplyTables.primaryRows.map((row, idx) => (
                      <tr
                        key={idx}
                        className="border-b"
                        style={{ borderColor: theme.headerBg }}
                      >
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className={`py-2 px-3 ${
                              cIdx === 1 || cIdx === 2 ? "font-medium" : "font-mono"
                            }`}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div
                className="lg:col-span-5 bg-white border overflow-x-auto"
                style={{ borderColor: theme.border }}
              >
                <div
                  className="px-4 py-3 border-b text-xs font-mono uppercase tracking-wider font-semibold"
                  style={{
                    borderColor: theme.border,
                    backgroundColor: theme.headerBg,
                  }}
                >
                  {extras.supplyTables.secondaryTitle}
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr
                      className="border-b font-mono uppercase"
                      style={{ borderColor: theme.border, color: theme.muted }}
                    >
                      {extras.supplyTables.secondaryHeaders.map((h) => (
                        <th key={h} className="py-2.5 px-3">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {extras.supplyTables.secondaryRows.map((row, idx) => (
                      <tr
                        key={idx}
                        className="border-b"
                        style={{ borderColor: theme.headerBg }}
                      >
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className={`py-2 px-3 ${
                              cIdx === 0 ? "font-medium" : "font-mono tabular-nums"
                            }`}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: MARKETING & COMMERCIAL LEVERS */}
          {tab === "marketing" && (
            <div className="space-y-6 pt-4">
              <div
                className="grid grid-cols-2 lg:grid-cols-5 gap-4 border bg-white p-4 text-xs"
                style={{ borderColor: theme.border }}
              >
                <div>
                  <div className="font-mono uppercase text-[10px]" style={{ color: theme.muted }}>
                    {isBanking ? "Rate / Spread Mult" : "Price Multiplier"}
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold">
                    {params.price_multiplier.toFixed(2)}×
                  </div>
                </div>
                <div>
                  <div className="font-mono uppercase text-[10px]" style={{ color: theme.muted }}>
                    Active Promo Discount
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold">
                    {params.promo_discount_pct.toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="font-mono uppercase text-[10px]" style={{ color: theme.muted }}>
                    Daily Marketing Budget
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold">
                    {fmtUsd(params.daily_marketing_budget)}/day
                  </div>
                </div>
                <div>
                  <div className="font-mono uppercase text-[10px]" style={{ color: theme.muted }}>
                    60d Ad Spend + Discounts
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-[#B45F24]">
                    {fmtUsd(mktSpendTotal + discounts)}
                  </div>
                </div>
                <div>
                  <div className="font-mono uppercase text-[10px]" style={{ color: theme.muted }}>
                    Net Revenue / Mkt Spend
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-[#235E45]">
                    {mktSpendTotal > 0 ? `${(netRev / mktSpendTotal).toFixed(1)}×` : "—"}
                  </div>
                </div>
              </div>

              <div
                className="bg-white border overflow-x-auto"
                style={{ borderColor: theme.border }}
              >
                <div
                  className="px-4 py-3 border-b text-xs font-mono uppercase tracking-wider font-semibold"
                  style={{
                    borderColor: theme.border,
                    backgroundColor: theme.headerBg,
                  }}
                >
                  10-Day Campaign, Pricing &amp; Demand Cohorts ({fmtUsd(grossRev)} Gross Rev)
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr
                      className="border-b font-mono uppercase"
                      style={{ borderColor: theme.border, color: theme.muted }}
                    >
                      <th className="py-3 px-4">Window</th>
                      <th className="py-3 px-3 text-right">Volume</th>
                      <th className="py-3 px-3 text-right">Gross Rev</th>
                      <th className="py-3 px-3 text-right">Discounts</th>
                      <th className="py-3 px-3 text-right">Ad Spend</th>
                      <th className="py-3 px-3 text-right">Net Rev</th>
                      <th className="py-3 px-3 text-right">Net Profit</th>
                      <th className="py-3 px-4 text-right">ROAS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {marketingPeriods.map((b) => {
                      const roas = b.mktSpend > 0 ? b.netRev / b.mktSpend : 0;
                      return (
                        <tr
                          key={b.label}
                          className="border-b"
                          style={{ borderColor: theme.headerBg }}
                        >
                          <td className="py-2.5 px-4 font-mono font-semibold">
                            {b.label}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {b.volume.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {fmtUsd(b.grossRev)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#B45F24]">
                            {fmtUsd(b.discounts)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {fmtUsd(b.mktSpend)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">
                            {fmtUsd(b.netRev)}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                              b.netProfit >= 0 ? "text-[#235E45]" : "text-[#B5382A]"
                            }`}
                          >
                            {fmtUsd(b.netProfit)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {roas.toFixed(1)}×
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: EVENTS & OPEX (6/6 SPLIT MATCHING ALDER & ROAST) */}
          {tab === "events_opex" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4">
              <div
                className="lg:col-span-6 bg-white border overflow-x-auto"
                style={{ borderColor: theme.border }}
              >
                <div
                  className="px-4 py-3 border-b text-xs font-mono uppercase tracking-wider font-semibold"
                  style={{
                    borderColor: theme.border,
                    backgroundColor: theme.headerBg,
                  }}
                >
                  Management Decisions &amp; Macro Weather Signals
                </div>
                <div className="divide-y" style={{ borderColor: theme.headerBg }}>
                  {extras.decisionsLog.map((d) => (
                    <div key={`dec-${d.id}`} className="p-4 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold">{d.title}</span>
                        <span
                          className="font-mono uppercase text-[10px] px-2 py-0.5 border"
                          style={{
                            borderColor: theme.accent,
                            color: theme.accent,
                            backgroundColor: theme.accentSoft,
                          }}
                        >
                          DECISION · D{d.sim_day}
                        </span>
                      </div>
                      <p className="mt-1" style={{ color: theme.muted }}>
                        {d.description}
                      </p>
                    </div>
                  ))}
                  {extras.macroSignals.slice(0, 12).map((m) => (
                    <div key={`mac-${m.sim_day}`} className="px-4 py-3 text-xs flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold">
                          D{String(m.sim_day).padStart(3, "0")} ({m.day_name})
                        </span>{" "}
                        ·{" "}
                        <span className="uppercase font-mono">{m.weather_condition}</span>
                        {m.is_payday_window ? " · Payday Window" : ""}
                      </div>
                      <div className="font-mono tabular-nums">
                        {m.orders_count} vol · {fmtUsd(m.net_revenue)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div
                className="lg:col-span-6 bg-white border overflow-x-auto"
                style={{ borderColor: theme.border }}
              >
                <div
                  className="px-4 py-3 border-b text-xs font-mono uppercase tracking-wider font-semibold"
                  style={{
                    borderColor: theme.border,
                    backgroundColor: theme.headerBg,
                  }}
                >
                  Double-Entry Ledger &amp; Itemized OpEx ({extras.ledgerEntries.length})
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr
                      className="border-b font-mono uppercase"
                      style={{ borderColor: theme.border, color: theme.muted }}
                    >
                      <th className="py-2.5 px-3">Day</th>
                      <th className="py-2.5 px-2">Acct</th>
                      <th className="py-2.5 px-3">Account</th>
                      <th className="py-2.5 px-3 text-right">Debit</th>
                      <th className="py-2.5 px-3 text-right">Credit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {extras.ledgerEntries.slice(0, 45).map((l) => (
                      <tr
                        key={l.id}
                        className="border-b"
                        style={{ borderColor: theme.headerBg }}
                      >
                        <td className="py-2 px-3 font-mono">
                          D{String(l.sim_day).padStart(3, "0")}
                        </td>
                        <td className="py-2 px-2 font-mono">{l.account_code}</td>
                        <td className="py-2 px-3">{l.account_name}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {l.debit > 0 ? fmtUsd(l.debit) : "—"}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {l.credit > 0 ? fmtUsd(l.credit) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 6: CUSTOMERS / SENDER ACCOUNTS / BORROWERS */}
          {tab === "customers" && (
            <div
              className="border-x border-b bg-white overflow-x-auto"
              style={{ borderColor: theme.border }}
            >
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className="border-b font-mono uppercase"
                    style={{
                      borderColor: theme.border,
                      backgroundColor: theme.headerBg,
                      color: theme.muted,
                    }}
                  >
                    <th className="py-3 px-4">Code</th>
                    <th className="py-3 px-3">
                      {isLogistics ? "Sender Account" : isBanking ? "Borrower" : "Customer"}
                    </th>
                    <th className="py-3 px-3">
                      {isBanking ? "Risk Tier" : "Segment"}
                    </th>
                    <th className="py-3 px-3">State</th>
                    <th className="py-3 px-3 text-right">
                      {isLogistics ? "Avg Min" : isBanking ? "APY" : "Affinity"}
                    </th>
                    <th className="py-3 px-3 text-right">
                      {isLogistics ? "On-Time %" : isBanking ? "LTV" : "Sat EMA"}
                    </th>
                    <th className="py-3 px-3 text-right">
                      {isLogistics ? "Late %" : isBanking ? "DPD" : "Churn Risk"}
                    </th>
                    <th className="py-3 px-3 text-right">
                      {isLogistics ? "Parcels" : isBanking ? "Orig Day" : "Orders"}
                    </th>
                    <th className="py-3 px-4 text-right">
                      {isBanking ? "Exposure" : "Total Value"}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {extras.customers.map((c) => (
                    <tr
                      key={c.code}
                      className="border-b"
                      style={{ borderColor: theme.headerBg }}
                    >
                      <td className="py-2.5 px-4 font-mono" style={{ color: theme.muted }}>
                        {c.code}
                      </td>
                      <td className="py-2.5 px-3 font-medium">{c.name}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] uppercase">
                        {c.segment}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px]">
                        <span
                          className={
                            c.is_alert
                              ? "text-[#B5382A] font-semibold"
                              : "text-[#235E45]"
                          }
                        >
                          {c.state}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {c.score_a}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {c.score_b}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {c.risk_pct}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">
                        {isBanking ? `D${c.volume}` : c.volume.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                        {fmtUsd(c.total_value)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 7: DAILY P&L (FULL 11-COLUMN ALDER & ROAST LEDGER) */}
          {tab === "daily" && (
            <div
              className="border-x border-b bg-white overflow-x-auto"
              style={{ borderColor: theme.border }}
            >
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className="border-b font-mono uppercase"
                    style={{
                      borderColor: theme.border,
                      backgroundColor: theme.headerBg,
                      color: theme.muted,
                    }}
                  >
                    <th className="py-3 px-4">Day</th>
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-3 text-right">Volume</th>
                    <th className="py-3 px-3 text-right">Net Rev</th>
                    <th className="py-3 px-3 text-right">Disc</th>
                    <th className="py-3 px-3 text-right">COGS</th>
                    <th className="py-3 px-3 text-right">Gross Profit</th>
                    <th className="py-3 px-3 text-right">Waste/Prov</th>
                    <th className="py-3 px-3 text-right">OpEx</th>
                    <th className="py-3 px-3 text-right">Net Profit</th>
                    <th className="py-3 px-4 text-right">End Cash</th>
                  </tr>
                </thead>
                <tbody>
                  {[...pnlHistory].reverse().map((d) => {
                    const gp = d.net_revenue - d.cogs;
                    const dayOpex =
                      d.labor_cost +
                      d.rent_and_overhead +
                      d.marketing_cost +
                      d.shipping_expense +
                      d.bank_fees_and_interest;
                    return (
                      <tr
                        key={d.sim_day}
                        className="border-b"
                        style={{ borderColor: theme.headerBg }}
                      >
                        <td className="py-2.5 px-4 font-mono font-medium">
                          D{String(d.sim_day).padStart(3, "0")}
                        </td>
                        <td
                          className="py-2.5 px-3 font-mono"
                          style={{ color: theme.muted }}
                        >
                          {d.sim_date}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">
                          {d.orders_count}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">
                          {fmtUsd(d.net_revenue)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#B45F24]">
                          {fmtUsd(d.discounts)}
                        </td>
                        <td
                          className="py-2.5 px-3 text-right font-mono tabular-nums"
                          style={{ color: theme.muted }}
                        >
                          {fmtUsd(d.cogs)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {fmtUsd(gp)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#B5382A]">
                          {fmtUsd(d.waste_and_returns_cost)}
                        </td>
                        <td
                          className="py-2.5 px-3 text-right font-mono tabular-nums"
                          style={{ color: theme.muted }}
                        >
                          {fmtUsd(dayOpex)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                            d.net_profit >= 0 ? "text-[#235E45]" : "text-[#B5382A]"
                          }`}
                        >
                          {fmtUsd(d.net_profit)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                          {fmtUsd(d.ending_cash)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 8: TEAM & ROLES (ADMIN ONLY, BESIDE DAILY P&L) */}
          {tab === "team" && isAdmin && (
            <div
              className="border-x border-b bg-white overflow-x-auto"
              style={{ borderColor: theme.border }}
            >
              <div
                className="px-4 py-3 border-b text-xs"
                style={{
                  borderColor: theme.border,
                  backgroundColor: theme.surfaceMuted,
                  color: theme.muted,
                }}
              >
                Assign workspace roles (<strong className="font-mono">customer</strong>,{" "}
                <strong className="font-mono">analyst</strong>,{" "}
                <strong className="font-mono">manager</strong>,{" "}
                <strong className="font-mono">admin</strong>) across Hawthorne Holding &amp; all 10 subsidiaries.
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className="border-b font-mono uppercase"
                    style={{
                      borderColor: theme.border,
                      backgroundColor: theme.headerBg,
                      color: theme.muted,
                    }}
                  >
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-3">Email</th>
                    <th className="py-3 px-3">Role</th>
                    <th className="py-3 px-4 text-right">Update</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr
                      key={u.id}
                      className="border-b"
                      style={{ borderColor: theme.headerBg }}
                    >
                      <td className="py-2.5 px-4 font-medium">{u.display_name}</td>
                      <td
                        className="py-2.5 px-3 font-mono"
                        style={{ color: theme.muted }}
                      >
                        {u.email}
                      </td>
                      <td className="py-2.5 px-3 font-mono uppercase font-semibold">
                        {u.role}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <select
                          aria-label={`Role for ${u.email}`}
                          value={u.role}
                          onChange={(e) =>
                            void updateUserRole(u.id, e.target.value as UserRole)
                          }
                          className="px-2.5 py-1 border bg-white font-mono text-xs"
                          style={{ borderColor: theme.border }}
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
