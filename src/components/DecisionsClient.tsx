"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { GitCompare, PlusCircle, ShieldAlert } from "lucide-react";
import type {
  AuthUser,
  BusinessOperatingParams,
  BusinessSummary,
} from "@/lib/types";
import type { DecisionEvaluation } from "@/app/api/decisions/route";

interface DecisionsClientProps {
  user: AuthUser | null;
  businesses: BusinessSummary[];
  params: BusinessOperatingParams[];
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

export function DecisionsClient({
  user,
  businesses,
  params,
  decisions,
}: DecisionsClientProps) {
  const router = useRouter();
  const [businessId, setBusinessId] = useState<number>(businesses[0]?.id ?? 1);
  const initialP = params.find((p) => p.business_id === businessId);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priceMult, setPriceMult] = useState(initialP?.price_multiplier ?? 1);
  const [promoPct, setPromoPct] = useState(initialP?.promo_discount_pct ?? 0);
  const [staffCount, setStaffCount] = useState(initialP?.staff_per_shift ?? 3);
  const [mktBudget, setMktBudget] = useState(
    initialP?.daily_marketing_budget ?? 40
  );
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const canManage = user?.role === "manager" || user?.role === "admin";

  function handleBizChange(id: number) {
    setBusinessId(id);
    const p = params.find((item) => item.business_id === id);
    if (p) {
      setPriceMult(p.price_multiplier);
      setPromoPct(p.promo_discount_pct);
      setStaffCount(p.staff_per_shift);
      setMktBudget(p.daily_marketing_budget);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setErr(null);

    try {
      const res = await fetch("/api/decisions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId,
          title,
          description,
          price_multiplier: priceMult,
          promo_discount_pct: promoPct,
          staff_per_shift: staffCount,
          daily_marketing_budget: mktBudget,
        }),
      });
      const data = (await res.json()) as { error?: string; decisionId?: number };
      if (!res.ok) {
        setErr(data.error ?? "Failed to record decision.");
        return;
      }
      setTitle("");
      setDescription("");
      setMsg(
        `Decision #${data.decisionId} logged. Advance subsequent simulation days in /ops to observe Before vs. After & Spillover.`
      );
      router.refresh();
    } catch {
      setErr("Network error while logging decision.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <section className="border-b border-[#262D3B] pb-5 space-y-1">
        <div className="text-xs font-mono uppercase tracking-[0.14em] text-[#C8A252]">
          Controlled Causal Experiments · 5-Day Pre vs. Post Windows
        </div>
        <h1 className="font-serif text-3xl tracking-tight text-[#F2ECE1]">
          Management Decisions &amp; Spillover Analysis
        </h1>
        <p className="text-sm text-[#9AA4B2] max-w-3xl">
          Record strategic changes on any subsidiary and evaluate both the
          entity&apos;s own Before/After KPIs and cross-brand cannibalization on
          competing sister entities.
        </p>
      </section>

      {!canManage && (
        <div className="border border-[#C8A252]/40 bg-[#C8A252]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-[#F2ECE1]">
            <ShieldAlert className="w-4 h-4 text-[#C8A252] shrink-0" />
            <span>
              Public viewers can inspect all Before/After results. Manager or
              Admin authentication is required to record new decisions.
            </span>
          </div>
          <Link
            href="/login"
            className="px-3 py-1.5 bg-[#C8A252] text-[#0B0D11] font-semibold font-mono uppercase whitespace-nowrap self-start sm:self-auto"
          >
            Sign In
          </Link>
        </div>
      )}

      {/* New Decision Form */}
      <section className="border border-[#262D3B] bg-[#141820] p-6 space-y-4">
        <div className="flex items-center gap-2 font-serif text-xl text-[#F2ECE1]">
          <PlusCircle className="w-5 h-5 text-[#C8A252]" />
          <span>Record New Management Decision</span>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
          <div className="md:col-span-4">
            <label className="block font-mono uppercase text-[#9AA4B2] mb-1">
              Target Subsidiary
            </label>
            <select
              value={businessId}
              onChange={(e) => handleBizChange(Number(e.target.value))}
              disabled={!canManage}
              className="w-full px-2.5 py-2 border border-[#262D3B] bg-[#191F29] text-[#F2ECE1] focus:outline-none focus:border-[#C8A252]"
            >
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.brand_name} ({b.sector})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-8">
            <label className="block font-mono uppercase text-[#9AA4B2] mb-1">
              Decision Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={!canManage}
              placeholder="e.g. Introduce 15% commuter promo at Birch & Steam and expand Cairn fleet"
              className="w-full px-3 py-2 border border-[#262D3B] bg-[#191F29] text-[#F2ECE1] placeholder:text-[#6E7887] focus:outline-none focus:border-[#C8A252]"
            />
          </div>

          <div className="md:col-span-6">
            <label className="block font-mono uppercase text-[#9AA4B2] mb-1">
              Hypothesis / Notes
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={!canManage}
              placeholder="Expected revenue lift vs cannibalization on Alder & Roast"
              className="w-full px-3 py-2 border border-[#262D3B] bg-[#191F29] text-[#F2ECE1] placeholder:text-[#6E7887] focus:outline-none focus:border-[#C8A252]"
            />
          </div>

          <div className="md:col-span-6 grid grid-cols-4 gap-2">
            <div>
              <label className="block font-mono uppercase text-[#9AA4B2] mb-1">
                Price ×
              </label>
              <input
                type="number"
                step="0.05"
                min="0.5"
                max="2.0"
                value={priceMult}
                onChange={(e) => setPriceMult(Number(e.target.value))}
                disabled={!canManage}
                className="w-full px-2 py-1.5 border border-[#262D3B] bg-[#191F29] text-[#F2ECE1] font-mono focus:outline-none focus:border-[#C8A252]"
              />
            </div>
            <div>
              <label className="block font-mono uppercase text-[#9AA4B2] mb-1">
                Promo %
              </label>
              <input
                type="number"
                step="1"
                min="0"
                max="50"
                value={promoPct}
                onChange={(e) => setPromoPct(Number(e.target.value))}
                disabled={!canManage}
                className="w-full px-2 py-1.5 border border-[#262D3B] bg-[#191F29] text-[#F2ECE1] font-mono focus:outline-none focus:border-[#C8A252]"
              />
            </div>
            <div>
              <label className="block font-mono uppercase text-[#9AA4B2] mb-1">
                Staff
              </label>
              <input
                type="number"
                step="1"
                min="1"
                max="25"
                value={staffCount}
                onChange={(e) => setStaffCount(Number(e.target.value))}
                disabled={!canManage}
                className="w-full px-2 py-1.5 border border-[#262D3B] bg-[#191F29] text-[#F2ECE1] font-mono focus:outline-none focus:border-[#C8A252]"
              />
            </div>
            <div>
              <label className="block font-mono uppercase text-[#9AA4B2] mb-1">
                Mkt $
              </label>
              <input
                type="number"
                step="5"
                min="0"
                max="500"
                value={mktBudget}
                onChange={(e) => setMktBudget(Number(e.target.value))}
                disabled={!canManage}
                className="w-full px-2 py-1.5 border border-[#262D3B] bg-[#191F29] text-[#F2ECE1] font-mono focus:outline-none focus:border-[#C8A252]"
              />
            </div>
          </div>

          <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-3">
            {msg && (
              <span className="font-mono text-emerald-400">{msg}</span>
            )}
            {err && <span className="font-mono text-rose-400">{err}</span>}
            <button
              type="submit"
              disabled={!canManage || saving}
              className="ml-auto px-5 py-2 bg-[#C8A252] text-[#0B0D11] font-semibold font-mono uppercase tracking-wider hover:bg-[#D8B464] disabled:opacity-50 cursor-pointer transition-colors"
            >
              {saving ? "Recording..." : "Apply & Record Decision"}
            </button>
          </div>
        </form>
      </section>

      {/* Decision Evaluation Timeline */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 font-serif text-2xl text-[#F2ECE1]">
          <GitCompare className="w-5 h-5 text-[#C8A252]" />
          <span>Logged Decisions ({decisions.length})</span>
        </div>

        {decisions.length === 0 ? (
          <div className="border border-[#262D3B] bg-[#141820] p-6 text-xs font-mono text-[#9AA4B2]">
            No decisions logged yet. Record one above or adjust levers in Operations.
          </div>
        ) : (
          <div className="space-y-4">
            {decisions.map((d) => {
              const revDelta = d.after_avg_rev - d.before_avg_rev;
              const profitDelta = d.after_avg_profit - d.before_avg_profit;
              return (
                <div
                  key={d.id}
                  className="border border-[#262D3B] bg-[#141820] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-mono uppercase text-[#C8A252]">
                        DAY {String(d.sim_day).padStart(3, "0")} · {d.brand_name} ({d.sector})
                      </div>
                      <h3 className="font-serif text-xl text-[#F2ECE1] mt-0.5">
                        {d.title}
                      </h3>
                      {d.description && (
                        <p className="text-xs text-[#9AA4B2] mt-1">{d.description}</p>
                      )}
                    </div>
                    <div className="text-[11px] font-mono text-[#9AA4B2]">
                      Actor: {d.actor_email ?? "system"}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                    <div className="border border-[#262D3B] bg-[#191F29] p-3">
                      <div className="text-[#9AA4B2]">AVG DAILY REVENUE</div>
                      <div className="mt-1 text-[#F2ECE1] tabular-nums">
                        Before ({d.before_days}d): {fmtUsd(d.before_avg_rev)} → After (
                        {d.after_days}d): {fmtUsd(d.after_avg_rev)}
                      </div>
                      <div
                        className={`mt-1 font-semibold ${
                          revDelta >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        Delta: {revDelta >= 0 ? "+" : ""}
                        {fmtUsd(revDelta)}/day
                      </div>
                    </div>

                    <div className="border border-[#262D3B] bg-[#191F29] p-3">
                      <div className="text-[#9AA4B2]">AVG DAILY PROFIT</div>
                      <div className="mt-1 text-[#F2ECE1] tabular-nums">
                        Before: {fmtUsd(d.before_avg_profit)} → After:{" "}
                        {fmtUsd(d.after_avg_profit)}
                      </div>
                      <div
                        className={`mt-1 font-semibold ${
                          profitDelta >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        Delta: {profitDelta >= 0 ? "+" : ""}
                        {fmtUsd(profitDelta)}/day
                      </div>
                    </div>

                    <div className="border border-[#262D3B] bg-[#191F29] p-3">
                      <div className="text-[#9AA4B2]">SISTER-BRAND SPILLOVER</div>
                      {d.spillovers.length === 0 ? (
                        <div className="mt-1 text-[#9AA4B2]">Single-entity sector</div>
                      ) : (
                        <div className="mt-1 space-y-0.5 text-[#F2ECE1]">
                          {d.spillovers.map((sp) => (
                            <div key={sp.slug} className="flex justify-between">
                              <span>{sp.slug}:</span>
                              <span
                                className={
                                  sp.delta_pct >= 0
                                    ? "text-emerald-400"
                                    : "text-rose-400"
                                }
                              >
                                {sp.delta_pct >= 0 ? "+" : ""}
                                {sp.delta_pct.toFixed(1)}% rev
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
