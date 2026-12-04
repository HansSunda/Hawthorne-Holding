"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Play, Save, ShieldAlert, CheckCircle2 } from "lucide-react";
import type {
  AuthUser,
  BusinessOperatingParams,
  BusinessSummary,
  DailyPnlRow,
  HoldingClock,
  MarketShareRow,
  ReconciliationRow,
} from "@/lib/types";

interface FleetSnapshot {
  sim_day: number;
  active_drivers: number;
  max_deliveries_per_day: number;
  total_dispatched: number;
  on_time_rate_pct: number;
}

interface BankRatioSnapshot {
  sim_day: number;
  total_deposits: number;
  total_loans: number;
  npl_balance: number;
  nim_pct: number;
  ldr_pct: number;
  npl_ratio_pct: number;
  fee_income_share_pct: number;
}

interface OpsClientProps {
  user: AuthUser | null;
  clock: HoldingClock | null;
  businesses: BusinessSummary[];
  params: BusinessOperatingParams[];
  latestPnl: DailyPnlRow[];
  reconciliation: ReconciliationRow[];
  marketShare: MarketShareRow[];
  latestFleet: FleetSnapshot | null;
  latestBankRatios: BankRatioSnapshot | null;
}

function fmtUsd(val: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

export function OpsClient({
  user,
  clock,
  businesses,
  params,
  latestPnl,
  reconciliation,
  marketShare,
  latestFleet,
  latestBankRatios,
}: OpsClientProps) {
  const router = useRouter();
  const [selectedSlug, setSelectedSlug] = useState(
    businesses[0]?.slug ?? "alder-roast"
  );
  const [advancing, setAdvancing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedBiz =
    businesses.find((b) => b.slug === selectedSlug) ?? businesses[0];
  const initialParam = params.find((p) => p.business_id === selectedBiz?.id);

  const [priceMult, setPriceMult] = useState(
    initialParam?.price_multiplier ?? 1.0
  );
  const [promoPct, setPromoPct] = useState(
    initialParam?.promo_discount_pct ?? 0
  );
  const [staffCount, setStaffCount] = useState(
    initialParam?.staff_per_shift ?? 3
  );
  const [marketingBudget, setMarketingBudget] = useState(
    initialParam?.daily_marketing_budget ?? 40
  );
  const [decisionNote, setDecisionNote] = useState("");

  const canManage = user?.role === "manager" || user?.role === "admin";

  function handleSelectBrand(slug: string) {
    setSelectedSlug(slug);
    const biz = businesses.find((b) => b.slug === slug);
    const p = params.find((item) => item.business_id === biz?.id);
    if (p) {
      setPriceMult(p.price_multiplier);
      setPromoPct(p.promo_discount_pct);
      setStaffCount(p.staff_per_shift);
      setMarketingBudget(p.daily_marketing_budget);
    }
    setFeedback(null);
    setError(null);
  }

  async function handleAdvance(days: number) {
    setAdvancing(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch("/api/ops/sim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "advance", days }),
      });
      const data = (await res.json()) as {
        error?: string;
        result?: {
          fromDay: number;
          toDay: number;
          brandsSimulated: number;
          totalOrders: number;
          totalShipments: number;
          consolidatedNetRevenue: number;
          onTimeRatePct: number;
          maxAbsDrift: number;
        };
      };
      if (!res.ok) {
        setError(data.error ?? "Simulation run failed.");
        return;
      }
      setFeedback(
        `Simulated Day ${data.result?.fromDay}–${data.result?.toDay} across ${data.result?.brandsSimulated} entities: ${data.result?.totalOrders} commerce orders, ${data.result?.totalShipments} courier shipments (${data.result?.onTimeRatePct.toFixed(1)}% SLA), ${fmtUsd(data.result?.consolidatedNetRevenue ?? 0)} consolidated revenue, max drift ${data.result?.maxAbsDrift.toFixed(4)}.`
      );
      router.refresh();
    } catch {
      setError("Network error while advancing simulation.");
    } finally {
      setAdvancing(false);
    }
  }

  async function handleSaveLevers(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBiz) return;
    setSaving(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch("/api/ops/sim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_params",
          businessId: selectedBiz.id,
          price_multiplier: priceMult,
          promo_discount_pct: promoPct,
          staff_per_shift: staffCount,
          daily_marketing_budget: marketingBudget,
          decisionTitle: decisionNote,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to update levers.");
        return;
      }
      setDecisionNote("");
      setFeedback(
        `Updated operating levers & logged decision for ${selectedBiz.brand_name}.`
      );
      router.refresh();
    } catch {
      setError("Network error while saving levers.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Header + Clock Controls */}
      <section className="border border-[#E2DACD] bg-white p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-mono uppercase tracking-[0.14em] text-[#B45F24]">
            All-Sector Holding Simulation Engine (9 Entities · 5 Sectors)
          </div>
          <h1 className="font-serif text-3xl tracking-tight text-[#1C1714]">
            Holding Operations Control
          </h1>
          <p className="text-sm text-[#5C4B3E]">
            Day {clock?.current_sim_day ?? 0} ({clock?.sim_date ?? "2026-01-01"}) ·
            Adjust any subsidiary&apos;s levers and advance the full ecosystem.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!canManage || advancing}
            onClick={() => void handleAdvance(1)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#1C1714] text-[#F7F4EE] text-xs font-mono uppercase tracking-wider hover:bg-[#332A24] disabled:opacity-50 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            {advancing ? "Simulating..." : "Advance +1 Day"}
          </button>
          <button
            type="button"
            disabled={!canManage || advancing}
            onClick={() => void handleAdvance(7)}
            className="inline-flex items-center gap-2 px-4 py-2 border border-[#1C1714] text-[#1C1714] text-xs font-mono uppercase tracking-wider hover:bg-[#EFECE4] disabled:opacity-50 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            Advance +7 Days
          </button>
        </div>
      </section>

      {/* Logistics SLA + Commercial Banking Health Strip */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="border border-[#E2DACD] bg-white p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-mono uppercase tracking-wider text-[#B45F24]">
              Cairn Courier Co. · Inter-Company + 3PL SLA
            </div>
            <div className="font-serif text-2xl text-[#1C1714] tabular-nums">
              {latestFleet ? `${latestFleet.on_time_rate_pct.toFixed(1)}% On-Time` : "—"}
            </div>
            <div className="text-xs font-mono text-[#5C4B3E] tabular-nums">
              {latestFleet
                ? `${latestFleet.total_dispatched} shipments · ${latestFleet.active_drivers} drivers (cap ${latestFleet.max_deliveries_per_day}/day)`
                : "No shipments dispatched yet"}
            </div>
          </div>
        </div>

        <div className="border border-[#E2DACD] bg-white p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-mono uppercase tracking-wider text-[#B45F24]">
              Sterling &amp; Vale Bank · Treasury &amp; SME Book
            </div>
            <div className="font-serif text-2xl text-[#1C1714] tabular-nums">
              {latestBankRatios
                ? `NIM ${latestBankRatios.nim_pct.toFixed(2)}% · LDR ${latestBankRatios.ldr_pct.toFixed(1)}%`
                : "—"}
            </div>
            <div className="text-xs font-mono text-[#5C4B3E] tabular-nums">
              {latestBankRatios
                ? `NPL Ratio ${latestBankRatios.npl_ratio_pct.toFixed(2)}% · Fee Income Share ${latestBankRatios.fee_income_share_pct.toFixed(1)}%`
                : "Baseline portfolio ready"}
            </div>
          </div>
        </div>
      </section>

      {!canManage && (
        <div className="border border-[#B45F24]/40 bg-[#FAF5F0] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-[#1C1714]">
            <ShieldAlert className="w-4 h-4 text-[#B45F24] shrink-0" />
            <span>
              Public viewers can inspect live P&amp;L and market share. Signing in
              with <span className="font-mono font-semibold">manager</span> or{" "}
              <span className="font-mono font-semibold">admin</span> role is
              required to advance days or edit subsidiary levers.
            </span>
          </div>
          <Link
            href="/login"
            className="px-3 py-1.5 bg-[#1C1714] text-[#F7F4EE] font-mono uppercase tracking-wider whitespace-nowrap self-start sm:self-auto"
          >
            Sign In
          </Link>
        </div>
      )}

      {feedback && (
        <div className="p-3 border border-emerald-300 bg-emerald-50 text-xs font-mono text-emerald-900">
          {feedback}
        </div>
      )}
      {error && (
        <div className="p-3 border border-red-300 bg-red-50 text-xs font-mono text-red-800">
          {error}
        </div>
      )}

      {/* Brand Switcher + Operating Levers */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 border border-[#E2DACD] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif text-xl text-[#1C1714]">
              Subsidiary Levers (9 Entities)
            </h2>
            <select
              value={selectedSlug}
              onChange={(e) => handleSelectBrand(e.target.value)}
              className="px-2.5 py-1.5 border border-[#E2DACD] bg-[#F7F4EE] text-xs font-mono max-w-[210px]"
            >
              {businesses.map((b) => (
                <option key={b.id} value={b.slug}>
                  {b.brand_name}
                </option>
              ))}
            </select>
          </div>

          <form onSubmit={handleSaveLevers} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-mono uppercase text-[#5C4B3E] mb-1">
                  Price Multiplier
                </label>
                <input
                  type="number"
                  step="0.05"
                  min="0.5"
                  max="2.0"
                  value={priceMult}
                  onChange={(e) => setPriceMult(Number(e.target.value))}
                  disabled={!canManage}
                  className="w-full px-2.5 py-1.5 border border-[#E2DACD] bg-[#F7F4EE] font-mono"
                />
              </div>

              <div>
                <label className="block font-mono uppercase text-[#5C4B3E] mb-1">
                  Promo Discount (%)
                </label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  max="50"
                  value={promoPct}
                  onChange={(e) => setPromoPct(Number(e.target.value))}
                  disabled={!canManage}
                  className="w-full px-2.5 py-1.5 border border-[#E2DACD] bg-[#F7F4EE] font-mono"
                />
              </div>

              <div>
                <label className="block font-mono uppercase text-[#5C4B3E] mb-1">
                  Staff / Drivers
                </label>
                <input
                  type="number"
                  step="1"
                  min="1"
                  max="25"
                  value={staffCount}
                  onChange={(e) => setStaffCount(Number(e.target.value))}
                  disabled={!canManage}
                  className="w-full px-2.5 py-1.5 border border-[#E2DACD] bg-[#F7F4EE] font-mono"
                />
              </div>

              <div>
                <label className="block font-mono uppercase text-[#5C4B3E] mb-1">
                  Daily Marketing ($)
                </label>
                <input
                  type="number"
                  step="5"
                  min="0"
                  max="500"
                  value={marketingBudget}
                  onChange={(e) => setMarketingBudget(Number(e.target.value))}
                  disabled={!canManage}
                  className="w-full px-2.5 py-1.5 border border-[#E2DACD] bg-[#F7F4EE] font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-mono uppercase text-[#5C4B3E] mb-1">
                Decision Log Note (Optional)
              </label>
              <input
                type="text"
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                disabled={!canManage}
                placeholder="e.g. Add 3 drivers to Cairn Courier to protect SLA"
                className="w-full px-2.5 py-1.5 border border-[#E2DACD] bg-[#F7F4EE]"
              />
            </div>

            <button
              type="submit"
              disabled={!canManage || saving}
              className="w-full inline-flex items-center justify-center gap-2 py-2 bg-[#1C1714] text-[#F7F4EE] font-mono uppercase tracking-wider hover:bg-[#332A24] disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? "Saving..." : "Save Levers & Log Decision"}
            </button>
          </form>
        </div>

        {/* Market Share Battle */}
        <div className="lg:col-span-7 border border-[#E2DACD] bg-white p-5 space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-serif text-xl text-[#1C1714]">
              Latest Day Market Share Battle (Coffee, Dining &amp; Apparel)
            </h2>
            <span className="text-xs font-mono text-[#5C4B3E]">
              Shared Pools
            </span>
          </div>

          {marketShare.length === 0 ? (
            <p className="text-xs font-mono text-[#5C4B3E]">
              No simulated days yet. Run Advance +1 Day to generate market share metrics.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E2DACD] font-mono uppercase text-[#5C4B3E]">
                    <th className="py-2 pr-3">Day</th>
                    <th className="py-2 pr-3">Sector</th>
                    <th className="py-2 pr-3">Brand</th>
                    <th className="py-2 pr-3 text-right">Orders</th>
                    <th className="py-2 pr-3 text-right">Net Rev</th>
                    <th className="py-2 text-right">Sector Share</th>
                  </tr>
                </thead>
                <tbody>
                  {marketShare.map((row) => (
                    <tr
                      key={`${row.sim_day}-${row.slug}`}
                      className="border-b border-[#EFECE4]"
                    >
                      <td className="py-2 pr-3 font-mono">
                        D{String(row.sim_day).padStart(3, "0")}
                      </td>
                      <td className="py-2 pr-3 font-mono uppercase text-[#B45F24]">
                        {row.sector}
                      </td>
                      <td className="py-2 pr-3 font-medium">{row.brand_name}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">
                        {row.orders_count}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">
                        {fmtUsd(row.net_revenue)}
                      </td>
                      <td className="py-2 text-right font-mono font-semibold tabular-nums">
                        {row.sector_revenue_share_pct.toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Latest Daily P&L + Reconciliation */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="border border-[#E2DACD] bg-white p-5 space-y-3">
          <h2 className="font-serif text-xl text-[#1C1714]">
            Recent Daily Subsidiary P&amp;L (All 9 Entities)
          </h2>
          {latestPnl.length === 0 ? (
            <p className="text-xs font-mono text-[#5C4B3E]">No P&amp;L rows yet.</p>
          ) : (
            <div className="overflow-x-auto max-h-[380px]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-[#EFECE4] border-b border-[#E2DACD]">
                  <tr className="font-mono uppercase text-[#5C4B3E]">
                    <th className="p-2">Day</th>
                    <th className="p-2">Entity</th>
                    <th className="p-2 text-right">Net Rev</th>
                    <th className="p-2 text-right">Waste/Ret/Prov</th>
                    <th className="p-2 text-right">Net Profit</th>
                  </tr>
                </thead>
                <tbody>
                  {latestPnl.map((p) => (
                    <tr
                      key={`${p.business_id}-${p.sim_day}`}
                      className="border-b border-[#EFECE4]"
                    >
                      <td className="p-2 font-mono">
                        D{String(p.sim_day).padStart(3, "0")}
                      </td>
                      <td className="p-2 font-medium whitespace-nowrap">
                        {p.slug}
                      </td>
                      <td className="p-2 text-right font-mono tabular-nums">
                        {fmtUsd(p.net_revenue)}
                      </td>
                      <td className="p-2 text-right font-mono tabular-nums text-[#8A4314]">
                        {fmtUsd(p.waste_and_returns_cost)}
                      </td>
                      <td
                        className={`p-2 text-right font-mono font-semibold tabular-nums ${
                          p.net_profit >= 0 ? "text-emerald-800" : "text-red-700"
                        }`}
                      >
                        {fmtUsd(p.net_profit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="border border-[#E2DACD] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl text-[#1C1714]">
              Double-Entry Reconciliation Audit
            </h2>
            <span className="inline-flex items-center gap-1 text-xs font-mono text-emerald-800">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Target 0.0000 Drift
            </span>
          </div>
          {reconciliation.length === 0 ? (
            <p className="text-xs font-mono text-[#5C4B3E]">No audit rows yet.</p>
          ) : (
            <div className="overflow-x-auto max-h-[380px]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-[#EFECE4] border-b border-[#E2DACD]">
                  <tr className="font-mono uppercase text-[#5C4B3E]">
                    <th className="p-2">Day</th>
                    <th className="p-2">Entity</th>
                    <th className="p-2 text-right">Cash Drift</th>
                    <th className="p-2 text-right">Ledger Imb.</th>
                    <th className="p-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {reconciliation.map((r) => (
                    <tr
                      key={`${r.slug}-${r.sim_day}`}
                      className="border-b border-[#EFECE4]"
                    >
                      <td className="p-2 font-mono">
                        D{String(r.sim_day).padStart(3, "0")}
                      </td>
                      <td className="p-2 font-mono">{r.slug}</td>
                      <td className="p-2 text-right font-mono tabular-nums">
                        {r.accounting_drift.toFixed(4)}
                      </td>
                      <td className="p-2 text-right font-mono tabular-nums">
                        {r.ledger_imbalance.toFixed(4)}
                      </td>
                      <td className="p-2 text-right font-mono">
                        <span
                          className={`px-1.5 py-0.5 border text-[10px] ${
                            r.audit_status === "RECONCILED"
                              ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                              : "border-red-300 bg-red-50 text-red-800"
                          }`}
                        >
                          {r.audit_status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
