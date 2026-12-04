"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FastForward, SlidersHorizontal, Lock, LogIn } from "lucide-react";
import type { BrandTheme } from "@/lib/brandThemes";
import type {
  AuthUser,
  BusinessOperatingParams,
  BusinessSummary,
  HoldingClock,
} from "@/lib/types";
import type { DecisionEvaluation } from "@/app/api/decisions/route";

interface BrandDecisionsViewProps {
  user: AuthUser | null;
  brand: BusinessSummary;
  clock: HoldingClock | null;
  theme: BrandTheme;
  params: BusinessOperatingParams;
  decisions: DecisionEvaluation[];
}

function fmtUsd(val: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

export function BrandDecisionsView({
  user,
  brand,
  clock,
  theme,
  params,
  decisions,
}: BrandDecisionsViewProps) {
  const router = useRouter();
  const [panelTab, setPanelTab] = useState<"pricing" | "staffing" | "marketing">(
    "pricing"
  );
  const [priceMult, setPriceMult] = useState(params.price_multiplier);
  const [promoPct, setPromoPct] = useState(params.promo_discount_pct);
  const [staffCount, setStaffCount] = useState(params.staff_per_shift);
  const [mktBudget, setMktBudget] = useState(params.daily_marketing_budget);
  const [title, setTitle] = useState("");
  const [rationale, setRationale] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [showSectorPeers, setShowSectorPeers] = useState(false);

  const canManage = user?.role === "manager" || user?.role === "admin";
  const visibleDecisions = showSectorPeers
    ? decisions
    : decisions.filter((d) => d.business_id === brand.id);

  async function applyDecision(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch("/api/decisions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId: brand.id,
          title:
            title.trim() ||
            `${brand.brand_name}: price ×${priceMult.toFixed(2)}, promo ${promoPct}%, staff ${staffCount}`,
          description: rationale,
          price_multiplier: priceMult,
          promo_discount_pct: promoPct,
          staff_per_shift: staffCount,
          daily_marketing_budget: mktBudget,
        }),
      });
      const data = (await res.json()) as { error?: string; decisionId?: number };
      if (!res.ok) {
        setErr(data.error ?? "Failed to apply decision.");
        return;
      }
      setTitle("");
      setRationale("");
      setMsg(`Decision #${data.decisionId} logged for ${brand.brand_name}.`);
      router.refresh();
    } catch {
      setErr("Network error.");
    } finally {
      setBusy(false);
    }
  }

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
        setErr(data.error ?? "Failed to advance days.");
        return;
      }
      setMsg(`Simulated through Day ${data.result?.toDay} to measure impact.`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <section
        className="border-b"
        style={{ backgroundColor: theme.headerBg, borderColor: theme.border }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-2xl">
            <div
              className="text-xs font-mono uppercase tracking-[0.14em] mb-1.5"
              style={{ color: theme.muted }}
            >
              MANAGEMENT EXPERIMENTATION LAB · {brand.brand_name.toUpperCase()} ·{" "}
              {clock?.sim_date ?? "2026-03-02"}
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl tracking-tight">
              Management Decisions &amp; Causal Impact
            </h1>
            <p className="mt-2 text-sm" style={{ color: theme.muted }}>
              Adjust {brand.brand_name} pricing, promotions, staffing, or marketing — then
              advance days to measure real Before vs. After impact and sister-brand spillover.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <button
              type="button"
              disabled={!canManage || busy}
              onClick={() => void advanceDays(1)}
              className="inline-flex items-center gap-1.5 px-3 py-2 border bg-white disabled:opacity-50 cursor-pointer"
              style={{ borderColor: theme.border }}
            >
              <FastForward className="w-3.5 h-3.5" />
              +1 DAY
            </button>
            <button
              type="button"
              disabled={!canManage || busy}
              onClick={() => void advanceDays(7)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-white disabled:opacity-50 cursor-pointer"
              style={{ backgroundColor: theme.ink }}
            >
              +7 DAYS (MEASURE IMPACT)
            </button>
            <Link
              href={`/brands/${brand.slug}/analytics`}
              className="px-3 py-2 border bg-white"
              style={{ borderColor: theme.border }}
            >
              ANALYTICS →
            </Link>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {!canManage && (
          <div
            className="border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
            style={{ backgroundColor: theme.surfaceMuted, borderColor: theme.border }}
          >
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4" style={{ color: theme.accent }} />
              <span>
                Sign in as <strong className="font-mono">manager</strong> or{" "}
                <strong className="font-mono">admin</strong> to execute experiments.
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

        {/* Executive Controls Card (Matches Screenshot #3) */}
        <section
          className="border bg-white p-6 space-y-5"
          style={{ borderColor: theme.border }}
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4" style={{ borderColor: theme.border }}>
            <div className="flex items-center gap-2 font-serif text-xl">
              <SlidersHorizontal className="w-4 h-4" style={{ color: theme.accent }} />
              <span>Executive Controls</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] uppercase">
              {(
                [
                  ["pricing", "Pricing & Promos"],
                  ["staffing", "Staffing & Capacity"],
                  ["marketing", "Marketing & Budget"],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setPanelTab(k)}
                  className="px-3 py-1.5 border cursor-pointer"
                  style={
                    panelTab === k
                      ? {
                          backgroundColor: theme.ink,
                          color: theme.bg,
                          borderColor: theme.ink,
                        }
                      : {
                          backgroundColor: theme.surfaceMuted,
                          color: theme.muted,
                          borderColor: theme.border,
                        }
                  }
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={applyDecision} className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
            <div className="space-y-3">
              {panelTab === "pricing" && (
                <>
                  <div>
                    <label className="block font-mono uppercase mb-1" style={{ color: theme.muted }}>
                      Price Multiplier (0.50 – 2.00)
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      min="0.5"
                      max="2.0"
                      disabled={!canManage}
                      value={priceMult}
                      onChange={(e) => setPriceMult(Number(e.target.value))}
                      className="w-full px-3 py-2 border bg-[#F7F4EE] font-mono"
                      style={{ borderColor: theme.border }}
                    />
                  </div>
                  <div>
                    <label className="block font-mono uppercase mb-1" style={{ color: theme.muted }}>
                      Promotional Discount (%)
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max="50"
                      disabled={!canManage}
                      value={promoPct}
                      onChange={(e) => setPromoPct(Number(e.target.value))}
                      className="w-full px-3 py-2 border bg-[#F7F4EE] font-mono"
                      style={{ borderColor: theme.border }}
                    />
                  </div>
                </>
              )}

              {panelTab === "staffing" && (
                <div>
                  <label className="block font-mono uppercase mb-1" style={{ color: theme.muted }}>
                    {brand.sector === "logistics"
                      ? "Active Fleet Drivers"
                      : "Staff per Shift (Headcount)"}
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    max="25"
                    disabled={!canManage}
                    value={staffCount}
                    onChange={(e) => setStaffCount(Number(e.target.value))}
                    className="w-full px-3 py-2 border bg-[#F7F4EE] font-mono"
                    style={{ borderColor: theme.border }}
                  />
                </div>
              )}

              {panelTab === "marketing" && (
                <div>
                  <label className="block font-mono uppercase mb-1" style={{ color: theme.muted }}>
                    Daily Marketing Budget ($)
                  </label>
                  <input
                    type="number"
                    step="5"
                    min="0"
                    max="500"
                    disabled={!canManage}
                    value={mktBudget}
                    onChange={(e) => setMktBudget(Number(e.target.value))}
                    className="w-full px-3 py-2 border bg-[#F7F4EE] font-mono"
                    style={{ borderColor: theme.border }}
                  />
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-mono uppercase mb-1" style={{ color: theme.muted }}>
                  Decision Title
                </label>
                <input
                  type="text"
                  disabled={!canManage}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={`e.g. Margin adjustment on ${brand.brand_name}`}
                  className="w-full px-3 py-2 border bg-[#F7F4EE]"
                  style={{ borderColor: theme.border }}
                />
              </div>
              <div>
                <label className="block font-mono uppercase mb-1" style={{ color: theme.muted }}>
                  Rationale / Hypothesis
                </label>
                <input
                  type="text"
                  disabled={!canManage}
                  value={rationale}
                  onChange={(e) => setRationale(e.target.value)}
                  placeholder="Expected net profit impact & sister-brand cannibalization"
                  className="w-full px-3 py-2 border bg-[#F7F4EE]"
                  style={{ borderColor: theme.border }}
                />
              </div>
              <button
                type="submit"
                disabled={!canManage || busy}
                className="px-5 py-2.5 text-white font-mono uppercase tracking-wider disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: theme.ink }}
              >
                Apply &amp; Log Decision
              </button>
            </div>
          </form>

          {msg && <div className="text-xs font-mono text-[#235E45]">{msg}</div>}
          {err && <div className="text-xs font-mono text-[#B5382A]">{err}</div>}
        </section>

        {/* Decision Audit Log (Matches Screenshot #3) */}
        <section
          className="border bg-white p-6 space-y-4"
          style={{ borderColor: theme.border }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl">
                Decision Audit Log &amp; 5-Day Before / After Impact
              </h2>
              <p className="text-xs" style={{ color: theme.muted }}>
                Comparing up to 5 days prior vs. up to 5 days after intervention.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-mono cursor-pointer">
              <input
                type="checkbox"
                checked={showSectorPeers}
                onChange={(e) => setShowSectorPeers(e.target.checked)}
              />
              Show sector peers ({brand.sector})
            </label>
          </div>

          {visibleDecisions.length === 0 ? (
            <div className="py-6 text-xs font-mono" style={{ color: theme.muted }}>
              No logged decisions for {brand.brand_name} yet. Adjust Executive Controls above or toggle sector peers.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2 pr-3">Day</th>
                    <th className="py-2 pr-3">Decision &amp; Rationale</th>
                    <th className="py-2 pr-3">Window</th>
                    <th className="py-2 pr-3 text-right">Orders/Day</th>
                    <th className="py-2 pr-3 text-right">Rev/Day</th>
                    <th className="py-2 pr-3 text-right">Profit/Day</th>
                    <th className="py-2">Peer Spillover</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleDecisions.map((d) => {
                    const pDelta = d.after_avg_profit - d.before_avg_profit;
                    return (
                      <tr key={d.id} className="border-b" style={{ borderColor: theme.headerBg }}>
                        <td className="py-3 pr-3 font-mono">
                          D{String(d.sim_day).padStart(3, "0")}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-medium">{d.title}</div>
                          <div className="text-[11px]" style={{ color: theme.muted }}>
                            {d.brand_name} · {d.description}
                          </div>
                        </td>
                        <td className="py-3 pr-3 font-mono">
                          {d.before_days}d / {d.after_days}d
                        </td>
                        <td className="py-3 pr-3 text-right font-mono tabular-nums">
                          {d.before_avg_orders.toFixed(0)} → {d.after_avg_orders.toFixed(0)}
                        </td>
                        <td className="py-3 pr-3 text-right font-mono tabular-nums">
                          {fmtUsd(d.before_avg_rev)} → {fmtUsd(d.after_avg_rev)}
                        </td>
                        <td
                          className={`py-3 pr-3 text-right font-mono font-semibold tabular-nums ${
                            pDelta >= 0 ? "text-[#235E45]" : "text-[#B5382A]"
                          }`}
                        >
                          {fmtUsd(d.before_avg_profit)} → {fmtUsd(d.after_avg_profit)}
                        </td>
                        <td className="py-3 font-mono text-[11px]">
                          {d.spillovers.length === 0
                            ? "—"
                            : d.spillovers
                                .map(
                                  (sp) =>
                                    `${sp.slug} (${sp.delta_pct >= 0 ? "+" : ""}${sp.delta_pct.toFixed(1)}%)`
                                )
                                .join(" · ")}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
