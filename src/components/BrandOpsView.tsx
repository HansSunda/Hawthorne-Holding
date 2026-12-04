"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FastForward, CheckCircle2, AlertTriangle, Lock, LogIn } from "lucide-react";
import type { BrandTheme } from "@/lib/brandThemes";
import type {
  AuthUser,
  BusinessSummary,
  DailyPnlRow,
  HoldingClock,
  UserRole,
} from "@/lib/types";

interface BrandOpsViewProps {
  user: AuthUser | null;
  brand: BusinessSummary;
  clock: HoldingClock | null;
  theme: BrandTheme;
  pnlHistory: DailyPnlRow[];
  isReconciled: boolean;
  ledgerEntries: Array<{
    id: number;
    sim_day: number;
    account_code: string;
    account_name: string;
    debit: number;
    credit: number;
    is_intercompany: boolean;
    elimination_category: string | null;
    memo: string | null;
  }>;
  secondaryRows: Array<{
    col1: string;
    col2: string;
    col3: string;
    col4: string;
    col5: string;
  }>;
  teamUsers: AuthUser[];
}

function fmtUsd(val: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

const ROLES: UserRole[] = ["customer", "analyst", "manager", "admin"];

export function BrandOpsView({
  user,
  brand,
  clock,
  theme,
  pnlHistory,
  isReconciled,
  ledgerEntries,
  secondaryRows,
  teamUsers,
}: BrandOpsViewProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"ledger" | "secondary" | "daily" | "team">(
    "ledger"
  );
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [users, setUsers] = useState(teamUsers);

  const canManage = user?.role === "manager" || user?.role === "admin";
  const isAdmin = user?.role === "admin";

  const netRev = pnlHistory.reduce((s, d) => s + d.net_revenue, 0);
  const discounts = pnlHistory.reduce((s, d) => s + d.discounts, 0);
  const cogs = pnlHistory.reduce((s, d) => s + d.cogs, 0);
  const grossProfit = netRev - cogs;
  const waste = pnlHistory.reduce((s, d) => s + d.waste_and_returns_cost, 0);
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

  async function advanceDays(days: number) {
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch("/api/ops/sim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "advance", days }),
      });
      const data = (await res.json()) as { error?: string; result?: { toDay: number } };
      if (!res.ok) {
        setErr(data.error ?? "Failed to advance simulation.");
        return;
      }
      setMsg(`Simulated through Day ${data.result?.toDay}.`);
      router.refresh();
    } catch {
      setErr("Network error.");
    } finally {
      setBusy(false);
    }
  }

  async function updateUserRole(userId: string, role: UserRole) {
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

  const secondaryLabel =
    brand.sector === "clothing"
      ? `APPAREL VARIANTS (${secondaryRows.length})`
      : brand.sector === "logistics"
      ? `SLA BY SENDER (${secondaryRows.length})`
      : brand.sector === "banking"
      ? `SME LOAN BOOK (${secondaryRows.length})`
      : `INVENTORY & BOM (${secondaryRows.length})`;

  return (
    <div>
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
              AUTONOMOUS BUSINESS OPERATIONS · {brand.brand_name.toUpperCase()} ·{" "}
              {clock?.sim_date ?? "2026-03-02"}
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl tracking-tight">
              Simulation Engine &amp; Operational Ledger
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <button
              type="button"
              disabled={!canManage || busy}
              onClick={() => void advanceDays(1)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border bg-white hover:border-black disabled:opacity-50 cursor-pointer"
              style={{ borderColor: theme.border }}
            >
              <FastForward className="w-3.5 h-3.5" />
              +1 DAY
            </button>
            <button
              type="button"
              disabled={!canManage || busy}
              onClick={() => void advanceDays(7)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border text-white disabled:opacity-50 cursor-pointer"
              style={{ backgroundColor: theme.ink, borderColor: theme.ink }}
            >
              <FastForward className="w-3.5 h-3.5" />
              +7 DAYS
            </button>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {!canManage && (
          <div
            className="border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
            style={{ backgroundColor: theme.surfaceMuted, borderColor: theme.border }}
          >
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4" style={{ color: theme.accent }} />
              <span>
                Read-only viewer mode. Sign in with{" "}
                <strong className="font-mono">manager</strong> or{" "}
                <strong className="font-mono">admin</strong> role to step the simulation engine.
              </span>
            </div>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-white font-mono uppercase"
              style={{ backgroundColor: theme.ink }}
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign In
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

        {/* SQL Double-Check Banner (Matches Screenshot #2) */}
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
                {isReconciled ? "RECONCILED (0.0000 DRIFT)" : "DRIFT DETECTED"}
              </div>
              <div className="text-xs" style={{ color: theme.muted }}>
                Cash &amp; Inventory Asset Delta = Net Profit · Balanced Double-Entry Journal
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-mono tabular-nums">
            <div>
              <div className="text-[10px]" style={{ color: theme.muted }}>NET REV</div>
              <div className="font-semibold">{fmtUsd(netRev)}</div>
            </div>
            <div>
              <div className="text-[10px]" style={{ color: theme.muted }}>DISCOUNTS</div>
              <div className="font-semibold">{fmtUsd(discounts)}</div>
            </div>
            <div>
              <div className="text-[10px]" style={{ color: theme.muted }}>COGS</div>
              <div className="font-semibold">{fmtUsd(cogs)}</div>
            </div>
            <div>
              <div className="text-[10px]" style={{ color: theme.muted }}>WASTE / PROV</div>
              <div className="font-semibold">{fmtUsd(waste)}</div>
            </div>
            <div>
              <div className="text-[10px]" style={{ color: theme.muted }}>OPEX</div>
              <div className="font-semibold">{fmtUsd(opex)}</div>
            </div>
          </div>
        </div>

        {/* 6 Editorial KPI Columns (Matches Screenshot #2) */}
        <div
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-5 py-4 border-y"
          style={{ borderColor: theme.border }}
        >
          <div>
            <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
              Net Revenue
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              {fmtUsd(netRev)}
            </div>
            <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
              {totalOrders.toLocaleString()} volume
            </div>
          </div>
          <div>
            <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
              Gross Profit
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#235E45]">
              {fmtUsd(grossProfit)}
            </div>
            <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
              {netRev > 0 ? ((grossProfit / netRev) * 100).toFixed(1) : "0.0"}% margin
            </div>
          </div>
          <div>
            <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
              Net Profit (P&amp;L)
            </div>
            <div
              className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                netProfit >= 0 ? "text-[#235E45]" : "text-[#B5382A]"
              }`}
            >
              {fmtUsd(netProfit)}
            </div>
            <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
              {netRev > 0 ? ((netProfit / netRev) * 100).toFixed(1) : "0.0"}% net
            </div>
          </div>
          <div>
            <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
              OpEx + Waste
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#B5382A]">
              {fmtUsd(opex + waste)}
            </div>
            <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
              Waste {fmtUsd(waste)}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
              Cash Balance
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              {fmtUsd(brand.cash_balance)}
            </div>
            <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
              Start {fmtUsd(brand.opening_cash)}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-mono uppercase" style={{ color: theme.muted }}>
              Simulated Days
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              {pnlHistory.length}
            </div>
            <div className="text-[11px] font-mono" style={{ color: theme.muted }}>
              Line {fmtUsd(brand.credit_limit)}
            </div>
          </div>
        </div>

        {/* Underline Tabs */}
        <div
          className="flex flex-wrap items-center gap-4 border-b text-xs font-mono uppercase tracking-wider"
          style={{ borderColor: theme.border }}
        >
          {(
            [
              ["ledger", `LEDGER JOURNALS (${ledgerEntries.length})`],
              ["secondary", secondaryLabel],
              ["daily", `DAILY P&L (${pnlHistory.length})`],
              ...(isAdmin ? [["team", `TEAM & ROLES (${users.length})`]] : []),
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k as typeof tab)}
              className="py-2.5 border-b-2 transition-colors cursor-pointer"
              style={{
                borderColor: tab === k ? theme.accent : "transparent",
                color: tab === k ? theme.ink : theme.muted,
                fontWeight: tab === k ? 600 : 400,
              }}
            >
              {lbl}
            </button>
          ))}
        </div>

        {/* Tab Tables */}
        <div className="border bg-white overflow-x-auto" style={{ borderColor: theme.border }}>
          {tab === "ledger" && (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                  <th className="p-3">Day</th>
                  <th className="p-3">Acct</th>
                  <th className="p-3">Account Name</th>
                  <th className="p-3">Scope</th>
                  <th className="p-3 text-right">Debit</th>
                  <th className="p-3 text-right">Credit</th>
                </tr>
              </thead>
              <tbody>
                {ledgerEntries.map((l) => (
                  <tr key={l.id} className="border-b" style={{ borderColor: theme.headerBg }}>
                    <td className="p-3 font-mono">D{String(l.sim_day).padStart(3, "0")}</td>
                    <td className="p-3 font-mono">{l.account_code}</td>
                    <td className="p-3 font-medium">{l.account_name}</td>
                    <td className="p-3 font-mono uppercase text-[11px]">
                      {l.is_intercompany ? l.elimination_category ?? "intercompany" : "external"}
                    </td>
                    <td className="p-3 text-right font-mono tabular-nums">
                      {l.debit > 0 ? fmtUsd(l.debit) : "—"}
                    </td>
                    <td className="p-3 text-right font-mono tabular-nums">
                      {l.credit > 0 ? fmtUsd(l.credit) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "secondary" && (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                  <th className="p-3">Code / Day</th>
                  <th className="p-3">Item / Entity</th>
                  <th className="p-3">Primary</th>
                  <th className="p-3">Activity</th>
                  <th className="p-3 text-right">Status / Metric</th>
                </tr>
              </thead>
              <tbody>
                {secondaryRows.map((r, i) => (
                  <tr key={i} className="border-b" style={{ borderColor: theme.headerBg }}>
                    <td className="p-3 font-mono">{r.col1}</td>
                    <td className="p-3 font-medium">{r.col2}</td>
                    <td className="p-3 font-mono">{r.col3}</td>
                    <td className="p-3 font-mono">{r.col4}</td>
                    <td className="p-3 text-right font-mono">{r.col5}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "daily" && (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                  <th className="p-3">Day</th>
                  <th className="p-3 text-right">Volume</th>
                  <th className="p-3 text-right">Net Rev</th>
                  <th className="p-3 text-right">COGS</th>
                  <th className="p-3 text-right">Waste/Prov</th>
                  <th className="p-3 text-right">Net Profit</th>
                  <th className="p-3 text-right">Cash</th>
                </tr>
              </thead>
              <tbody>
                {[...pnlHistory].reverse().map((p) => (
                  <tr key={p.sim_day} className="border-b" style={{ borderColor: theme.headerBg }}>
                    <td className="p-3 font-mono">D{String(p.sim_day).padStart(3, "0")}</td>
                    <td className="p-3 text-right font-mono tabular-nums">{p.orders_count}</td>
                    <td className="p-3 text-right font-mono tabular-nums">{fmtUsd(p.net_revenue)}</td>
                    <td className="p-3 text-right font-mono tabular-nums">{fmtUsd(p.cogs)}</td>
                    <td className="p-3 text-right font-mono tabular-nums">{fmtUsd(p.waste_and_returns_cost)}</td>
                    <td
                      className={`p-3 text-right font-mono font-semibold tabular-nums ${
                        p.net_profit >= 0 ? "text-[#235E45]" : "text-[#B5382A]"
                      }`}
                    >
                      {fmtUsd(p.net_profit)}
                    </td>
                    <td className="p-3 text-right font-mono tabular-nums">{fmtUsd(p.ending_cash)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "team" && isAdmin && (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                  <th className="p-3">Name</th>
                  <th className="p-3">Email</th>
                  <th className="p-3">Role</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b" style={{ borderColor: theme.headerBg }}>
                    <td className="p-3 font-medium">{u.display_name}</td>
                    <td className="p-3 font-mono">{u.email}</td>
                    <td className="p-3">
                      <select
                        value={u.role}
                        onChange={(e) =>
                          void updateUserRole(u.id, e.target.value as UserRole)
                        }
                        className="px-2 py-1 border bg-[#F7F4EE] font-mono"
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
          )}
        </div>
      </div>
    </div>
  );
}
