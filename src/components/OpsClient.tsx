"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Play, Pause, Save, ShieldAlert, CheckCircle2, RotateCcw } from "lucide-react";
import { AdvanceDaysControl } from "@/components/AdvanceDaysControl";
import { BrandLogo } from "@/components/BrandLogo";
import { useI18n } from "@/lib/i18n/LanguageProvider";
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
  const { locale, t, fmtDate } = useI18n();
  const [selectedSlug, setSelectedSlug] = useState(
    businesses[0]?.slug ?? "alder-roast"
  );
  const [advancing, setAdvancing] = useState(false);
  const [advanceProgress, setAdvanceProgress] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [togglingSlug, setTogglingSlug] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [autoMap, setAutoMap] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(businesses.map((b) => [b.slug, Boolean(b.is_auto_running)]))
  );
  const [speed, setSpeed] = useState<number>(clock?.speed_multiplier ?? 1);

  useEffect(() => {
    setAutoMap(
      Object.fromEntries(businesses.map((b) => [b.slug, Boolean(b.is_auto_running)]))
    );
  }, [businesses]);

  useEffect(() => {
    if (typeof clock?.speed_multiplier === "number") {
      setSpeed(clock.speed_multiplier);
    }
  }, [clock?.speed_multiplier]);

  const runningCount = Object.values(autoMap).filter(Boolean).length;
  const totalEntities = businesses.length;

  useEffect(() => {
    if (runningCount === 0 || advancing) return;
    const id = setInterval(async () => {
      try {
        const res = await fetch("/api/ops/tick", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          ticked?: boolean;
          result?: { toDay: number; brandsSimulated: number };
        };
        if (data.ticked) {
          setFeedback(
            `Auto-ticked Day ${data.result?.toDay} across ${data.result?.brandsSimulated} active entities.`
          );
          router.refresh();
        }
      } catch {
        // ignore transient polling error
      }
    }, 15000);
    return () => clearInterval(id);
  }, [runningCount, advancing, router]);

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
  const [seedInput, setSeedInput] = useState("20260101");
  const [resetting, setResetting] = useState(false);

  const canManage = user?.role === "manager" || user?.role === "admin";
  const isAdmin = user?.role === "admin";

  async function handleResetDataset() {
    if (
      !window.confirm(
        `Reset seluruh dataset Hawthorne Holding (ke-${totalEntities} perusahaan) kembali ke Day 0 (2026-01-01) dengan seed ini? Seluruh transaksi, P&L, dan log simulasi akan di-reset.`
      )
    ) {
      return;
    }
    setResetting(true);
    setFeedback(null);
    setError(null);
    try {
      const seedNum = Number(seedInput) || 20260101;
      const res = await fetch("/api/ops/sim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_simulation", seed: seedNum }),
      });
      const data = (await res.json()) as { error?: string; seed?: number };
      if (!res.ok) {
        setError(data.error ?? "Failed to reset holding dataset.");
        return;
      }
      setAutoMap(Object.fromEntries(businesses.map((b) => [b.slug, false])));
      setSpeed(1);
      setFeedback(
        `Holding dataset reset cleanly to Day 0 (2026-01-01) with deterministic seed ${data.seed ?? seedNum}.`
      );
      router.refresh();
    } catch {
      setError("Network error while resetting dataset.");
    } finally {
      setResetting(false);
    }
  }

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

  async function handleToggleCompanyAuto(biz: BusinessSummary, nextEnabled: boolean) {
    setTogglingSlug(biz.slug);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/ops/sim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_company_auto",
          businessId: biz.id,
          enabled: nextEnabled,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        runningSlugs?: string[];
      };
      if (!res.ok) {
        setError(data.error ?? "Failed to update company auto-run toggle.");
        return;
      }
      setAutoMap((prev) => ({ ...prev, [biz.slug]: nextEnabled }));
      setFeedback(
        `${biz.brand_name} Auto-Run ${nextEnabled ? "ENABLED" : "PAUSED"} (${data.runningSlugs?.length ?? 0}/${totalEntities} running).`
      );
      router.refresh();
    } catch {
      setError("Network error while toggling auto-run.");
    } finally {
      setTogglingSlug(null);
    }
  }

  async function handleToggleAllAuto(nextEnabled: boolean) {
    setTogglingSlug("ALL");
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/ops/sim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_all_auto", enabled: nextEnabled }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to toggle all subsidiaries.");
        return;
      }
      setAutoMap(Object.fromEntries(businesses.map((b) => [b.slug, nextEnabled])));
      setFeedback(
        nextEnabled
          ? `All ${totalEntities} subsidiaries Auto-Run ENABLED.`
          : `All ${totalEntities} subsidiaries PAUSED.`
      );
      router.refresh();
    } catch {
      setError("Network error while toggling all auto-run switches.");
    } finally {
      setTogglingSlug(null);
    }
  }

  async function handleSpeedChange(nextSpeed: number) {
    setSpeed(nextSpeed);
    setError(null);
    try {
      const res = await fetch("/api/ops/sim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_speed", speed_multiplier: nextSpeed }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to update simulation speed.");
        return;
      }
      setFeedback(`Auto-Run cadence set to ${nextSpeed}×.`);
      router.refresh();
    } catch {
      setError("Network error while updating speed.");
    }
  }

  async function handleAdvance(requestedDays: number) {
    const totalDays = Math.max(
      1,
      Math.min(365, Math.floor(Number(requestedDays) || 1))
    );
    const CHUNK_SIZE = 3;

    setAdvancing(true);
    setAdvanceProgress(totalDays > CHUNK_SIZE ? `0/${totalDays}D` : null);
    setFeedback(null);
    setError(null);

    let remaining = totalDays;
    let completed = 0;
    let firstFromDay: number | null = null;
    let lastToDay = 0;
    let lastBrandsSimulated = 0;
    let sumOrders = 0;
    let sumShipments = 0;
    let sumConsolidatedRev = 0;
    let lastOnTimeRatePct = 100;
    let maxDrift = 0;

    type AdvanceResponse = {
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

    const runChunk = async (chunk: number): Promise<{ res: Response; raw: string; data: AdvanceResponse | null }> => {
      const res = await fetch("/api/ops/sim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "advance",
          days: chunk,
          respectAutoToggles: true,
        }),
      });
      const raw = await res.text();
      let data: AdvanceResponse | null = null;
      try {
        data = raw ? (JSON.parse(raw) as AdvanceResponse) : null;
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
          setError(
            data?.error ??
              `HTTP ${res.status}: ${raw.replace(/<[^>]+>/g, " ").trim().slice(0, 120) || "Simulation request timed out."}`
          );
          if (completed > 0) {
            router.refresh();
          }
          return;
        }
        if (firstFromDay === null) {
          firstFromDay = data.result.fromDay;
        }
        lastToDay = data.result.toDay;
        lastBrandsSimulated = data.result.brandsSimulated;
        sumOrders += data.result.totalOrders;
        sumShipments += data.result.totalShipments;
        sumConsolidatedRev += data.result.consolidatedNetRevenue;
        lastOnTimeRatePct = data.result.onTimeRatePct;
        maxDrift = Math.max(maxDrift, data.result.maxAbsDrift);
        completed += chunk;
        remaining -= chunk;
        if (totalDays > CHUNK_SIZE) {
          setAdvanceProgress(`${completed}/${totalDays}D`);
        }
      }

      setFeedback(
        `Simulated Day ${firstFromDay ?? lastToDay}–${lastToDay} across ${lastBrandsSimulated} entities: ${sumOrders} commerce orders, ${sumShipments} courier shipments (${lastOnTimeRatePct.toFixed(1)}% SLA), ${fmtUsd(sumConsolidatedRev)} consolidated revenue, max drift ${maxDrift.toFixed(4)}.`
      );
      router.refresh();
    } catch {
      setError("Network error while advancing simulation.");
      if (completed > 0) {
        router.refresh();
      }
    } finally {
      setAdvanceProgress(null);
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
      <section className="border border-[#262D3B] bg-[#141820] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-mono uppercase tracking-[0.14em] text-[#C8A252]">
            {t.ops.holdingEyebrow}
          </div>
          <h1 className="font-serif text-3xl tracking-tight text-[#F2ECE1]">
            {t.ops.holdingTitle}
          </h1>
          <p className="text-sm text-[#9AA4B2]">
            {t.common.day} {clock?.current_sim_day ?? 0} ({clock?.sim_date ? fmtDate(clock.sim_date) : "2026-01-01"}) ·{" "}
            {t.ops.holdingSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!canManage || togglingSlug !== null}
            onClick={() => void handleToggleAllAuto(runningCount === 0)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono uppercase tracking-wider border transition-colors disabled:opacity-50 cursor-pointer ${
              runningCount > 0
                ? "bg-[#1B5E42] text-emerald-50 border-[#277A57]"
                : "bg-[#191F29] text-[#F2ECE1] border-[#3A4354] hover:border-[#C8A252]"
            }`}
          >
            {runningCount > 0 ? (
              <>
                <Pause className="w-3.5 h-3.5" /> {t.ops.pauseAll} ({runningCount}/{totalEntities})
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" /> {t.ops.enableAll}
              </>
            )}
          </button>
          <select
            aria-label="Holding auto-run speed"
            disabled={!canManage}
            value={String(speed)}
            onChange={(e) => void handleSpeedChange(Number(e.target.value))}
            className="px-2.5 py-2 text-xs font-mono bg-[#191F29] border border-[#262D3B] text-[#F2ECE1] focus:outline-none focus:border-[#C8A252] disabled:opacity-50"
          >
            <option value="1">1× (5m/day)</option>
            <option value="4">4× (75s/day)</option>
            <option value="12">12× (25s/day)</option>
          </select>
          <div className="h-6 w-px bg-[#262D3B] mx-1 hidden sm:block" />
          <AdvanceDaysControl
            disabled={!canManage || resetting || togglingSlug !== null}
            advancing={advancing}
            progressLabel={advanceProgress}
            onAdvance={handleAdvance}
            dark
          />

          {isAdmin && (
            <div className="flex items-center border border-[#262D3B] bg-[#191F29]">
              <input
                type="number"
                aria-label="Deterministic simulation seed"
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value)}
                disabled={resetting}
                className="w-24 px-2.5 py-2 text-xs font-mono bg-transparent text-[#F2ECE1] focus:outline-none disabled:opacity-50"
              />
              <button
                type="button"
                disabled={resetting || advancing}
                onClick={() => void handleResetDataset()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono uppercase text-rose-400 border-l border-[#262D3B] hover:bg-rose-950/50 disabled:opacity-50 cursor-pointer"
                title="Reset Holding dataset back to Day 0 (Admin only)"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {resetting ? t.common.loading : t.ops.resetDataset}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 9-Company Auto-Run Matrix */}
      <section className="border border-[#262D3B] bg-[#141820] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-xl text-[#F2ECE1]">
              {t.ops.autoRunMaster} ({runningCount}/{totalEntities} {t.ops.activeEntities})
            </h2>
            <p className="text-xs text-[#9AA4B2]">
              {locale === "id"
                ? `Mesin otomatis berkala: entitas aktif berjalan bersamaan tiap ${speed === 12 ? "25 detik" : speed === 4 ? "75 detik" : "5 menit"} saat halaman terbuka (selisih akuntansi 0,0000).`
                : `Alder-style tick-on-visit engine: active entities advance together every ${speed === 12 ? "25s" : speed === 4 ? "75s" : "5m"} while any portal page is open. Pausing Cairn Courier or Sterling & Vale safely switches stores to walk-in / direct settlement (0.0000 drift).`}
            </p>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px]">
            <button
              type="button"
              disabled={!canManage || togglingSlug !== null}
              onClick={() => void handleToggleAllAuto(true)}
              className="px-2.5 py-1 border border-emerald-500/50 text-emerald-300 hover:bg-emerald-950/60 disabled:opacity-50 cursor-pointer"
            >
              {t.ops.enableAll}
            </button>
            <button
              type="button"
              disabled={!canManage || togglingSlug !== null}
              onClick={() => void handleToggleAllAuto(false)}
              className="px-2.5 py-1 border border-[#262D3B] text-[#9AA4B2] hover:border-[#C8A252] hover:text-[#F2ECE1] disabled:opacity-50 cursor-pointer"
            >
              {t.ops.pauseAll}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {businesses.map((b) => {
            const on = Boolean(autoMap[b.slug]);
            const isBusy = togglingSlug === b.slug || togglingSlug === "ALL";
            return (
              <div
                key={b.id}
                className="border border-[#262D3B] bg-[#191F29] p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <BrandLogo slug={b.slug} size={24} className="shrink-0" />
                    <span className="font-medium text-sm text-[#F2ECE1] truncate">
                      {b.brand_name}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-[11px] font-mono text-[#9AA4B2]">
                    <span className="uppercase">{b.sector}</span>
                    <span>·</span>
                    <span>D{String(b.current_sim_day).padStart(3, "0")}</span>
                    <span>·</span>
                    <Link
                      href={`/brands/${b.slug}/ops`}
                      className="underline hover:text-[#E5C57B]"
                    >
                      Ops →
                    </Link>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={`Toggle auto-run for ${b.brand_name}`}
                  disabled={!canManage || isBusy}
                  onClick={() => void handleToggleCompanyAuto(b, !on)}
                  className={`shrink-0 px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider border transition-colors disabled:opacity-50 cursor-pointer ${
                    on
                      ? "bg-[#1B5E42] text-emerald-50 border-[#277A57]"
                      : "bg-[#101319] text-[#9AA4B2] border-[#262D3B] hover:border-[#C8A252] hover:text-[#F2ECE1]"
                  }`}
                >
                  {on ? "AUTO ON" : "PAUSED"}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Logistics SLA + Commercial Banking Health Strip */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="border border-[#262D3B] bg-[#141820] p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-mono uppercase tracking-wider text-[#C8A252]">
              Cairn Courier Co. · Inter-Company + 3PL SLA
            </div>
            <div className="font-serif text-2xl text-[#F2ECE1] tabular-nums">
              {latestFleet ? `${latestFleet.on_time_rate_pct.toFixed(1)}% On-Time` : "—"}
            </div>
            <div className="text-xs font-mono text-[#9AA4B2] tabular-nums">
              {latestFleet
                ? `${latestFleet.total_dispatched} shipments · ${latestFleet.active_drivers} drivers (cap ${latestFleet.max_deliveries_per_day}/day)`
                : "No shipments dispatched yet"}
            </div>
          </div>
        </div>

        <div className="border border-[#262D3B] bg-[#141820] p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-mono uppercase tracking-wider text-[#C8A252]">
              Sterling &amp; Vale Bank · Treasury &amp; SME Book
            </div>
            <div className="font-serif text-2xl text-[#F2ECE1] tabular-nums">
              {latestBankRatios
                ? `NIM ${latestBankRatios.nim_pct.toFixed(2)}% · LDR ${latestBankRatios.ldr_pct.toFixed(1)}%`
                : "—"}
            </div>
            <div className="text-xs font-mono text-[#9AA4B2] tabular-nums">
              {latestBankRatios
                ? `NPL Ratio ${latestBankRatios.npl_ratio_pct.toFixed(2)}% · Fee Income Share ${latestBankRatios.fee_income_share_pct.toFixed(1)}%`
                : "Baseline portfolio ready"}
            </div>
          </div>
        </div>
      </section>

      {!canManage && (
        <div className="border border-[#C8A252]/40 bg-[#C8A252]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-[#F2ECE1]">
            <ShieldAlert className="w-4 h-4 text-[#C8A252] shrink-0" />
            <span>
              Public viewers can inspect live P&amp;L and market share. Signing in
              with <span className="font-mono font-semibold text-[#E5C57B]">manager</span> or{" "}
              <span className="font-mono font-semibold text-[#E5C57B]">admin</span> role is
              required to advance days or edit subsidiary levers.
            </span>
          </div>
          <Link
            href="/login"
            className="px-3 py-1.5 bg-[#C8A252] text-[#0B0D11] font-semibold font-mono uppercase tracking-wider whitespace-nowrap self-start sm:self-auto"
          >
            Sign In
          </Link>
        </div>
      )}

      {feedback && (
        <div className="p-3 border border-emerald-700/60 bg-emerald-950/60 text-xs font-mono text-emerald-200">
          {feedback}
        </div>
      )}
      {error && (
        <div className="p-3 border border-rose-700/60 bg-rose-950/60 text-xs font-mono text-rose-200">
          {error}
        </div>
      )}

      {/* Brand Switcher + Operating Levers */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 border border-[#262D3B] bg-[#141820] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif text-xl text-[#F2ECE1]">
              Subsidiary Levers ({totalEntities} Entities)
            </h2>
            <select
              value={selectedSlug}
              onChange={(e) => handleSelectBrand(e.target.value)}
              className="px-2.5 py-1.5 border border-[#262D3B] bg-[#191F29] text-[#F2ECE1] text-xs font-mono max-w-[210px] focus:outline-none focus:border-[#C8A252]"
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
                <label className="block font-mono uppercase text-[#9AA4B2] mb-1">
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
                  className="w-full px-2.5 py-1.5 border border-[#262D3B] bg-[#191F29] text-[#F2ECE1] font-mono focus:outline-none focus:border-[#C8A252]"
                />
              </div>

              <div>
                <label className="block font-mono uppercase text-[#9AA4B2] mb-1">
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
                  className="w-full px-2.5 py-1.5 border border-[#262D3B] bg-[#191F29] text-[#F2ECE1] font-mono focus:outline-none focus:border-[#C8A252]"
                />
              </div>

              <div>
                <label className="block font-mono uppercase text-[#9AA4B2] mb-1">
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
                  className="w-full px-2.5 py-1.5 border border-[#262D3B] bg-[#191F29] text-[#F2ECE1] font-mono focus:outline-none focus:border-[#C8A252]"
                />
              </div>

              <div>
                <label className="block font-mono uppercase text-[#9AA4B2] mb-1">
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
                  className="w-full px-2.5 py-1.5 border border-[#262D3B] bg-[#191F29] text-[#F2ECE1] font-mono focus:outline-none focus:border-[#C8A252]"
                />
              </div>
            </div>

            <div>
              <label className="block font-mono uppercase text-[#9AA4B2] mb-1">
                Decision Log Note (Optional)
              </label>
              <input
                type="text"
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                disabled={!canManage}
                placeholder="e.g. Add 3 drivers to Cairn Courier to protect SLA"
                className="w-full px-2.5 py-1.5 border border-[#262D3B] bg-[#191F29] text-[#F2ECE1] placeholder:text-[#6E7887] focus:outline-none focus:border-[#C8A252]"
              />
            </div>

            <button
              type="submit"
              disabled={!canManage || saving}
              className="w-full inline-flex items-center justify-center gap-2 py-2 bg-[#C8A252] text-[#0B0D11] font-semibold font-mono uppercase tracking-wider hover:bg-[#D8B464] disabled:opacity-50 cursor-pointer transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? "Saving..." : "Save Levers & Log Decision"}
            </button>
          </form>
        </div>

        {/* Market Share Battle */}
        <div className="lg:col-span-7 border border-[#262D3B] bg-[#141820] p-5 space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-serif text-xl text-[#F2ECE1]">
              Latest Day Market Share Battle (Coffee, Dining &amp; Apparel)
            </h2>
            <span className="text-xs font-mono text-[#9AA4B2]">
              Shared Pools
            </span>
          </div>

          {marketShare.length === 0 ? (
            <p className="text-xs font-mono text-[#9AA4B2]">
              No simulated days yet. Run Advance +1 Day to generate market share metrics.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#262D3B] font-mono uppercase text-[#9AA4B2]">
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
                      className="border-b border-[#1E2430] text-[#F2ECE1]"
                    >
                      <td className="py-2 pr-3 font-mono text-[#9AA4B2]">
                        D{String(row.sim_day).padStart(3, "0")}
                      </td>
                      <td className="py-2 pr-3 font-mono uppercase text-[#C8A252]">
                        {row.sector}
                      </td>
                      <td className="py-2 pr-3 font-medium">{row.brand_name}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">
                        {row.orders_count}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">
                        {fmtUsd(row.net_revenue)}
                      </td>
                      <td className="py-2 text-right font-mono font-semibold tabular-nums text-[#E5C57B]">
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
        <div className="border border-[#262D3B] bg-[#141820] p-5 space-y-3">
          <h2 className="font-serif text-xl text-[#F2ECE1]">
            Recent Daily Subsidiary P&amp;L (All {totalEntities} Entities)
          </h2>
          {latestPnl.length === 0 ? (
            <p className="text-xs font-mono text-[#9AA4B2]">No P&amp;L rows yet.</p>
          ) : (
            <div className="overflow-x-auto max-h-[380px]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-[#191F29] border-b border-[#262D3B]">
                  <tr className="font-mono uppercase text-[#9AA4B2]">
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
                      className="border-b border-[#1E2430] text-[#F2ECE1]"
                    >
                      <td className="p-2 font-mono text-[#9AA4B2]">
                        D{String(p.sim_day).padStart(3, "0")}
                      </td>
                      <td className="p-2 font-medium whitespace-nowrap">
                        {p.slug}
                      </td>
                      <td className="p-2 text-right font-mono tabular-nums">
                        {fmtUsd(p.net_revenue)}
                      </td>
                      <td className="p-2 text-right font-mono tabular-nums text-[#E5C57B]">
                        {fmtUsd(p.waste_and_returns_cost)}
                      </td>
                      <td
                        className={`p-2 text-right font-mono font-semibold tabular-nums ${
                          p.net_profit >= 0 ? "text-emerald-400" : "text-rose-400"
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

        <div className="border border-[#262D3B] bg-[#141820] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl text-[#F2ECE1]">
              Double-Entry Reconciliation Audit
            </h2>
            <span className="inline-flex items-center gap-1 text-xs font-mono text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Target 0.0000 Drift
            </span>
          </div>
          {reconciliation.length === 0 ? (
            <p className="text-xs font-mono text-[#9AA4B2]">No audit rows yet.</p>
          ) : (
            <div className="overflow-x-auto max-h-[380px]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-[#191F29] border-b border-[#262D3B]">
                  <tr className="font-mono uppercase text-[#9AA4B2]">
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
                      className="border-b border-[#1E2430] text-[#F2ECE1]"
                    >
                      <td className="p-2 font-mono text-[#9AA4B2]">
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
                              ? "border-emerald-700/60 bg-emerald-950/60 text-emerald-300"
                              : "border-rose-700/60 bg-rose-950/60 text-rose-300"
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
