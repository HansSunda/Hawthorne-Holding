"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  Building2,
  Wrench,
  Users,
  Hammer,
  Tag,
  Landmark,
  CheckCircle2,
  AlertCircle,
  Lock,
  ArrowUpRight,
  Search,
  Play,
  Pause,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { AdvanceDaysControl } from "@/components/AdvanceDaysControl";
import type { BrandTheme } from "@/lib/brandThemes";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type { PropertyOpsDataset } from "@/lib/propertiesQueries";
import type {
  AuthUser,
  BusinessSummary,
  DailyPnlRow,
  HoldingClock,
} from "@/lib/types";

interface PropertiesOpsViewProps {
  user: AuthUser | null;
  brand: BusinessSummary;
  clock: HoldingClock | null;
  theme: BrandTheme;
  isReconciled: boolean;
  pnlHistory: DailyPnlRow[];
  dataset: PropertyOpsDataset;
}

type OpsTab = "properties" | "leasing" | "maintenance" | "acquisitions" | "development";

export function PropertiesOpsView({
  user,
  brand,
  clock,
  theme,
  isReconciled,
  dataset,
}: PropertiesOpsViewProps) {
  const router = useRouter();
  const { locale, t, fmtUsd, fmtPct, fmtDate } = useI18n();
  const isId = locale === "id";
  const canManage = user?.role === "manager" || user?.role === "admin";
  const isAdmin = user?.role === "admin";
  const currentSimDay = clock?.current_sim_day ?? brand.current_sim_day;

  const [activeTab, setActiveTab] = useState<OpsTab>("properties");
  const [busy, setBusy] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [advanceProgress, setAdvanceProgress] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [isAutoRunning, setIsAutoRunning] = useState(Boolean(brand.is_auto_running));
  const [speed, setSpeed] = useState<number>(clock?.speed_multiplier ?? 1);
  const [seedInput, setSeedInput] = useState("20260101");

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
          setFeedback({
            type: "ok",
            text: isId
              ? `Auto-Run mensimulasikan Hari ${data.result?.toDay} untuk ${brand.brand_name}.`
              : `Auto-Run simulated Day ${data.result?.toDay} for ${brand.brand_name}.`,
          });
          router.refresh();
        }
      } catch {
        // ignore polling error
      }
    }, 15000);
    return () => clearInterval(id);
  }, [isAutoRunning, advancing, brand.brand_name, isId, router]);

  const {
    properties,
    balanceSheet,
    marketListings,
    tenants,
    leases,
    projects,
    sales,
    maintenanceLogs,
    financing,
    bankApps,
  } = dataset;

  // Property filters (Tab 1)
  const [propSearch, setPropSearch] = useState("");
  const [propDivFilter, setPropDivFilter] = useState("all");

  // Lease filter & edit state (Tab 2)
  const [leaseFilter, setLeaseFilter] = useState<"all" | "active" | "expiring" | "arrears" | "intercompany">("all");
  const [editingLeaseId, setEditingLeaseId] = useState<number | null>(null);
  const [editRentInput, setEditRentInput] = useState("");
  const [editSvcInput, setEditSvcInput] = useState("");
  const [editMonthsInput, setEditMonthsInput] = useState("");

  // Create Lease Form
  const [leasePropId, setLeasePropId] = useState<number>(properties[0]?.property_id ?? 0);
  const [leaseTenantId, setLeaseTenantId] = useState<string>(String(tenants[0]?.id ?? "new"));
  const [newTenantName, setNewTenantName] = useState("");
  const [newTenantType, setNewTenantType] = useState("corporate");
  const [leaseUnits, setLeaseUnits] = useState("1");
  const [leaseMonthlyRent, setLeaseMonthlyRent] = useState("2400");
  const [leaseSvcCharge, setLeaseSvcCharge] = useState("220");
  const [leaseDeposit, setLeaseDeposit] = useState("4800");
  const [leaseMonths, setLeaseMonths] = useState("12");

  // Maintenance Form State (Tab 3)
  const [maintPropId, setMaintPropId] = useState<number>(properties[0]?.property_id ?? 0);
  const [maintType, setMaintType] = useState("HVAC Chiller & Air Handler Preventive");
  const [maintCategory, setMaintCategory] = useState("preventive");
  const [maintVendor, setMaintVendor] = useState("Cascade Mechanical Services");
  const [maintCost, setMaintCost] = useState("1250");
  const [maintNotes, setMaintNotes] = useState("");
  const [maintCatFilter, setMaintCatFilter] = useState("all");

  // Acquisition & Financing State (Tab 4)
  const [acqLoanPct, setAcqLoanPct] = useState<Record<number, number>>({});
  const [creFacilityType, setCreFacilityType] = useState("commercial_mortgage");
  const [crePropId, setCrePropId] = useState<number>(properties[0]?.property_id ?? 0);
  const [creAmount, setCreAmount] = useState("350000");

  // Development & Sales State (Tab 5)
  const [devName, setDevName] = useState("");
  const [devDivision, setDevDivision] = useState("residential");
  const [devType, setDevType] = useState("Mixed-Use Townhomes");
  const [devLocation, setDevLocation] = useState("North Harbor District");
  const [devContractor, setDevContractor] = useState("Pacific Horizon Builders");
  const [devLandCost, setDevLandCost] = useState("180000");
  const [devConstBudget, setDevConstBudget] = useState("480000");
  const [devUnits, setDevUnits] = useState("8");
  const [devExpectedSale, setDevExpectedSale] = useState("960000");
  const [devPriority, setDevPriority] = useState("normal");
  const [drawAmounts, setDrawAmounts] = useState<Record<number, string>>({});

  const sellableProjects = projects.filter(
    (p) =>
      p.unsold_units > 0 &&
      (p.construction_progress_pct >= 70 || p.status === "completed" || p.status === "launched")
  );
  const [saleProjId, setSaleProjId] = useState<number>(
    sellableProjects[0]?.project_id ?? projects[0]?.project_id ?? 0
  );
  const [saleBuyer, setSaleBuyer] = useState("Hawthorne Urban Family Trust");
  const [salePriceInput, setSalePriceInput] = useState("");

  // Whole-property sale
  const vacantProperties = properties.filter((p) => p.status === "active" && p.occupied_units === 0);
  const [sellPropId, setSellPropId] = useState<number>(vacantProperties[0]?.property_id ?? 0);
  const [sellPropBuyer, setSellPropBuyer] = useState("Pacific Institutional REIT");
  const [sellPropPrice, setSellPropPrice] = useState("");

  async function toggleBrandAuto() {
    if (!canManage) return;
    setBusy(true);
    setFeedback(null);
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
        setFeedback({ type: "err", text: data.error ?? "Failed to update Auto-Run toggle." });
        return;
      }
      setIsAutoRunning(nextEnabled);
      setFeedback({
        type: "ok",
        text: `${brand.brand_name} Auto-Run ${nextEnabled ? "STARTED" : "PAUSED"}.`,
      });
      router.refresh();
    } catch {
      setFeedback({ type: "err", text: "Network error updating Auto-Run toggle." });
    } finally {
      setBusy(false);
    }
  }

  async function updateSpeed(nextSpeed: number) {
    if (!canManage) return;
    setSpeed(nextSpeed);
    setFeedback(null);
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
        setFeedback({ type: "err", text: data.error ?? "Failed to update simulation speed." });
        return;
      }
      setFeedback({
        type: "ok",
        text: isId
          ? `Kecepatan Auto-Run diperbarui ke ${nextSpeed}×.`
          : `Auto-Run cadence updated to ${nextSpeed}×.`,
      });
      router.refresh();
    } catch {
      setFeedback({ type: "err", text: "Network error updating speed." });
    }
  }

  async function resetDataset() {
    if (!isAdmin) return;
    if (
      !window.confirm(
        isId
          ? "Reset seluruh dataset Hawthorne Holding (ke-10 perusahaan termasuk Hawthorne Properties) kembali ke Hari 0 (2026-01-01) dengan seed ini? Seluruh transaksi, P&L, dan log simulasi akan di-reset."
          : "Reset the entire Hawthorne Holding dataset (all 10 companies including Hawthorne Properties) back to Day 0 (2026-01-01) with this seed? All transactions, P&L, and simulation logs will be reset."
      )
    ) {
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const seedNum = Number(seedInput) || 20260101;
      const res = await fetch("/api/ops/sim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_simulation", seed: seedNum }),
      });
      const data = (await res.json()) as { error?: string; seed?: number };
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error ?? "Failed to reset dataset." });
        return;
      }
      setIsAutoRunning(false);
      setSpeed(1);
      setFeedback({
        type: "ok",
        text: isId
          ? `Dataset di-reset bersih ke Hari 0 (2026-01-01) dengan seed deterministik ${data.seed ?? seedNum}.`
          : `Dataset reset cleanly to Day 0 (2026-01-01) with deterministic seed ${data.seed ?? seedNum}.`,
      });
      router.refresh();
    } catch {
      setFeedback({ type: "err", text: "Network error while resetting dataset." });
    } finally {
      setBusy(false);
    }
  }

  async function handleAdvance(requestedDays: number) {
    if (!canManage) return;
    const totalDays = Math.max(1, Math.min(365, Math.floor(Number(requestedDays) || 1)));
    const CHUNK_SIZE = 3;

    setBusy(true);
    setAdvancing(true);
    setAdvanceProgress(totalDays > CHUNK_SIZE ? `0/${totalDays}D` : null);
    setFeedback(null);

    let remaining = totalDays;
    let completed = 0;
    let lastToDay = 0;

    type AdvanceResp = { error?: string; result?: { toDay: number; maxAbsDrift?: number } };
    const runChunk = async (chunk: number) => {
      const res = await fetch("/api/ops/sim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "advance",
          days: chunk,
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
          setFeedback({
            type: "err",
            text:
              data?.error ??
              `HTTP ${res.status}: ${raw.replace(/<[^>]+>/g, " ").trim().slice(0, 120) || "Simulation advance failed."}`,
          });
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

      setFeedback({
        type: "ok",
        text: isId
          ? `Simulasi dijalankan ${totalDays} hari hingga Hari ${lastToDay}.`
          : `Simulated ${totalDays} day(s) through Day ${lastToDay}.`,
      });
      router.refresh();
    } catch {
      setFeedback({ type: "err", text: "Network error advancing simulation." });
      if (completed > 0) {
        router.refresh();
      }
    } finally {
      setAdvanceProgress(null);
      setAdvancing(false);
      setBusy(false);
    }
  }

  async function postAction(payload: Record<string, unknown>, successMsg: string) {
    if (!canManage) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/brands/hawthorne-properties/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error ?? "Action failed." });
      } else {
        setFeedback({ type: "ok", text: successMsg });
        setEditingLeaseId(null);
        router.refresh();
      }
    } catch {
      setFeedback({ type: "err", text: "Network error executing action." });
    } finally {
      setSubmitting(false);
    }
  }

  const filteredProps = useMemo(() => {
    const q = propSearch.trim().toLowerCase();
    return properties.filter((p) => {
      if (propDivFilter !== "all" && p.division !== propDivFilter) return false;
      if (!q) return true;
      return (
        p.property_name.toLowerCase().includes(q) ||
        p.property_code.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q)
      );
    });
  }, [properties, propSearch, propDivFilter]);

  const filteredLeases = useMemo(() => {
    return leases.filter((l) => {
      if (leaseFilter === "active") return l.status === "active" || l.status === "pending";
      if (leaseFilter === "expiring")
        return l.status === "expiring_soon" || (l.end_day - currentSimDay <= 60 && l.status === "active");
      if (leaseFilter === "arrears") return l.arrears_balance > 0;
      if (leaseFilter === "intercompany") return l.is_intercompany;
      return true;
    });
  }, [leases, leaseFilter, currentSimDay]);

  const filteredMaint = useMemo(() => {
    if (maintCatFilter === "all") return maintenanceLogs;
    return maintenanceLogs.filter((m) => m.category === maintCatFilter);
  }, [maintenanceLogs, maintCatFilter]);

  const tabs: Array<{ key: OpsTab; label: string; icon: React.ReactNode }> = [
    {
      key: "properties",
      label: isId ? "Properti & Okupansi" : "Properties & Occupancy",
      icon: <Building2 className="w-3.5 h-3.5" />,
    },
    {
      key: "leasing",
      label: isId ? "Tenant & Kontrak Sewa" : "Tenants & Leases",
      icon: <Users className="w-3.5 h-3.5" />,
    },
    {
      key: "maintenance",
      label: isId ? "Perawatan & CapEx" : "Maintenance & CapEx",
      icon: <Wrench className="w-3.5 h-3.5" />,
    },
    {
      key: "acquisitions",
      label: isId ? "Akuisisi & Kredit CRE" : "Acquisitions & Debt",
      icon: <Landmark className="w-3.5 h-3.5" />,
    },
    {
      key: "development",
      label: isId ? "Proyek CIP & Penjualan" : "Development & Sales",
      icon: <Hammer className="w-3.5 h-3.5" />,
    },
  ];

  const currentCash = balanceSheet?.cash_balance ?? brand.cash_balance;
  const totalArrears = leases.reduce((s, l) => s + l.arrears_balance, 0);
  const totalDebt = balanceSheet?.total_debt ?? 0;
  const expiringCount = leases.filter(
    (l) => l.status === "expiring_soon" || ((l.status === "active") && l.end_day - currentSimDay <= 60)
  ).length;

  return (
    <div style={{ backgroundColor: theme.bg, color: theme.ink }} className="min-h-screen">
      {/* Header */}
      <section
        className="border-b px-4 sm:px-6 lg:px-8 py-6"
        style={{ backgroundColor: theme.headerBg, borderColor: theme.border }}
      >
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em]" style={{ color: theme.accent }}>
              <Building2 className="w-3.5 h-3.5" />
              <span>{isId ? "OPERASIONAL & MANAJEMEN ASET REAL ESTAT" : "REAL ESTATE OPERATIONS & EXECUTION"}</span>
              <span>·</span>
              <span>
                {isId ? "Hari" : "Day"} {currentSimDay} ({fmtDate(clock?.sim_date ?? "2026-01-01")})
              </span>
            </div>
            <h1 className="font-serif text-3xl tracking-tight">
              {brand.brand_name} — {isId ? "Pusat Operasional" : "Operations Dashboard"}
            </h1>
            <p className="text-sm max-w-3xl" style={{ color: theme.muted }}>
              {isId
                ? "Kelola bangunan & okupansi, kontrak tenant & sewa internal holding, penagihan piutang, perawatan/CapEx, akuisisi & pembiayaan CRE, serta proyek CIP."
                : "Manage buildings & occupancy, tenant & internal holding leases, rent collection, maintenance/CapEx, market acquisitions, CRE debt, and CIP developments."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <button
              type="button"
              disabled={!canManage || busy}
              onClick={() => void toggleBrandAuto()}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 border transition-colors disabled:opacity-50 cursor-pointer ${
                isAutoRunning
                  ? "bg-[#263B35] text-white border-[#263B35]"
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
              onAdvance={handleAdvance}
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
            <Link
              href={`/brands/${brand.slug}`}
              className="px-3 py-2 border bg-white text-xs font-mono hover:opacity-85"
              style={{ borderColor: theme.border }}
            >
              {isId ? "← Portofolio" : "← Portfolio"}
            </Link>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {/* Status KPI Strip */}
        <section className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div className="bg-white border p-3.5" style={{ borderColor: theme.border }}>
            <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "Kas Tersedia" : "Available Cash"}
            </div>
            <div className="mt-1 font-serif text-xl tabular-nums">{fmtUsd(currentCash, 0)}</div>
          </div>
          <div className="bg-white border p-3.5" style={{ borderColor: theme.border }}>
            <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "Sewa Aktif / Akan Berakhir" : "Active / Expiring Leases"}
            </div>
            <div className="mt-1 font-serif text-xl tabular-nums">
              {leases.filter((l) => l.status === "active" || l.status === "expiring_soon").length}{" "}
              <span className="text-xs font-mono" style={{ color: "#B08D57" }}>
                ({expiringCount} ≤60d)
              </span>
            </div>
          </div>
          <div className="bg-white border p-3.5" style={{ borderColor: theme.border }}>
            <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "Tunggakan Sewa (AR)" : "Rental Arrears (AR)"}
            </div>
            <div className="mt-1 font-serif text-xl tabular-nums" style={{ color: "#B08D57" }}>
              {fmtUsd(totalArrears, 2)}
            </div>
          </div>
          <div className="bg-white border p-3.5" style={{ borderColor: theme.border }}>
            <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "Utang CRE Bank" : "CRE Debt Balance"}
            </div>
            <div className="mt-1 font-serif text-xl tabular-nums">{fmtUsd(totalDebt, 0)}</div>
          </div>
          <div className="bg-white border p-3.5" style={{ borderColor: theme.border }}>
            <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "Rekonsiliasi" : "Reconciliation"}
            </div>
            <div className={`mt-1 font-mono text-sm font-semibold ${isReconciled ? "text-[#263B35]" : "text-red-700"}`}>
              {isReconciled ? "0.0000 RECONCILED" : "DRIFT"}
            </div>
          </div>
        </section>

        {!canManage && (
          <div className="flex items-center gap-2 px-4 py-2.5 border bg-white text-xs" style={{ borderColor: theme.border, color: theme.muted }}>
            <Lock className="w-4 h-4 shrink-0" style={{ color: theme.accent }} />
            <span>
              {isId
                ? "Mode baca-saja. Masuk sebagai Manager atau Admin untuk mengeksekusi transaksi operasional real estat."
                : "Read-only access. Sign in as a Manager or Admin to execute real estate operational actions."}
            </span>
          </div>
        )}

        {feedback && (
          <div
            className={`flex items-center gap-2 px-4 py-2.5 border text-xs ${
              feedback.type === "ok"
                ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                : "bg-red-50 border-red-300 text-red-900"
            }`}
          >
            {feedback.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b pb-3" style={{ borderColor: theme.border }}>
          {tabs.map((tb) => {
            const active = activeTab === tb.key;
            return (
              <button
                key={tb.key}
                type="button"
                onClick={() => setActiveTab(tb.key)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono uppercase border cursor-pointer transition-colors"
                style={{
                  borderColor: active ? theme.accent : theme.border,
                  backgroundColor: active ? theme.wallDark : "#FFFFFF",
                  color: active ? "#FFFFFF" : theme.ink,
                }}
              >
                {tb.icon}
                <span>{tb.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: PROPERTIES & OCCUPANCY */}
        {activeTab === "properties" && (
          <div className="bg-white border p-4 space-y-4" style={{ borderColor: theme.border }}>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl">
                  {isId ? "Manajemen Bangunan, Okupansi & Kekosongan Unit" : "Building Management, Occupancy & Vacancy Control"}
                </h2>
                <p className="text-xs" style={{ color: theme.muted }}>
                  {isId
                    ? "Pantau unit terisi vs unit kosong, pendapatan sewa 30h, OpEx, dan navigasi cepat ke sewa atau perawatan tiap aset."
                    : "Track leased vs. vacant inventory, trailing 30d rent & OpEx, and jump directly to leasing or maintenance per building."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5" style={{ color: theme.muted }} />
                  <input
                    type="text"
                    value={propSearch}
                    onChange={(e) => setPropSearch(e.target.value)}
                    placeholder={isId ? "Cari properti..." : "Search building..."}
                    className="pl-8 pr-3 py-1.5 border bg-white text-xs"
                    style={{ borderColor: theme.border }}
                  />
                </div>
                <select
                  value={propDivFilter}
                  onChange={(e) => setPropDivFilter(e.target.value)}
                  className="px-2.5 py-1.5 border bg-white text-xs font-mono"
                  style={{ borderColor: theme.border }}
                >
                  <option value="all">{isId ? "Semua Divisi" : "All Divisions"}</option>
                  <option value="commercial">{isId ? "Komersial" : "Commercial"}</option>
                  <option value="residential">{isId ? "Hunian" : "Residential"}</option>
                  <option value="development">{isId ? "Pengembangan" : "Development"}</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2 pr-2">{isId ? "Properti" : "Property"}</th>
                    <th className="py-2 px-2">{isId ? "Divisi" : "Division"}</th>
                    <th className="py-2 px-2">{isId ? "Okupansi / Unit Kosong" : "Occupancy / Vacancy"}</th>
                    <th className="py-2 px-2 text-right">{isId ? "Sewa (30h)" : "Rent (30d)"}</th>
                    <th className="py-2 px-2 text-right">{isId ? "OpEx (30h)" : "OpEx (30d)"}</th>
                    <th className="py-2 px-2 text-right">{isId ? "Tunggakan" : "Arrears"}</th>
                    <th className="py-2 pl-2 text-right">{isId ? "Kontrol" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProps.map((p) => (
                    <tr key={p.property_id} className="border-b hover:bg-[#F4F5F3]" style={{ borderColor: theme.border }}>
                      <td className="py-2.5 pr-2">
                        <Link
                          href={`/brands/${brand.slug}/properties/${p.property_id}`}
                          className="font-medium hover:underline inline-flex items-center gap-1"
                        >
                          <span>{p.property_code} — {p.property_name}</span>
                          <ArrowUpRight className="w-3 h-3" style={{ color: theme.accent }} />
                        </Link>
                        <div className="text-[11px]" style={{ color: theme.muted }}>
                          {p.location} · {p.active_leases} {isId ? "kontrak aktif" : "active leases"}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 font-mono text-[11px] uppercase" style={{ color: theme.accent }}>
                        {p.division}
                      </td>
                      <td className="py-2.5 px-2 min-w-[170px]">
                        <div className="flex justify-between text-[11px] font-mono mb-1">
                          <span>{fmtPct(p.occupancy_rate_pct, 1)}</span>
                          <span style={{ color: theme.muted }}>
                            {p.occupied_units}/{p.total_units} ({p.vacant_units} {isId ? "kosong" : "vac"})
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-[#D5CBB9]">
                          <div
                            className="h-1.5"
                            style={{
                              width: `${Math.min(100, p.occupancy_rate_pct)}%`,
                              backgroundColor: "#263B35",
                            }}
                          />
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">{fmtUsd(p.monthly_rental_income, 0)}</td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums" style={{ color: "#B08D57" }}>
                        {fmtUsd(p.monthly_operating_expenses, 0)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">{fmtUsd(p.arrears_balance, 2)}</td>
                      <td className="py-2.5 pl-2 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setLeasePropId(p.property_id);
                            setActiveTab("leasing");
                          }}
                          className="px-2 py-1 border bg-white font-mono text-[10px] cursor-pointer hover:opacity-80"
                          style={{ borderColor: theme.border }}
                        >
                          {isId ? "Sewa" : "Lease"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMaintPropId(p.property_id);
                            setActiveTab("maintenance");
                          }}
                          className="px-2 py-1 border bg-white font-mono text-[10px] cursor-pointer hover:opacity-80"
                          style={{ borderColor: theme.border }}
                        >
                          {isId ? "Perawatan" : "Maint"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: TENANTS & LEASING */}
        {activeTab === "leasing" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
              <h2 className="font-serif text-lg">
                {isId ? "Buat Kontrak Sewa Baru" : "Create New Lease Contract"}
              </h2>
              <div className="space-y-2 text-xs">
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                    {isId ? "Properti (dengan Unit Kosong)" : "Property (with Vacant Units)"}
                  </label>
                  <select
                    value={leasePropId}
                    onChange={(e) => setLeasePropId(Number(e.target.value))}
                    className="w-full px-2.5 py-2 border bg-white"
                    style={{ borderColor: theme.border }}
                  >
                    {properties.filter((p) => p.status === "active").map((p) => (
                      <option key={p.property_id} value={p.property_id}>
                        {p.property_code} — {p.property_name} ({p.vacant_units} {isId ? "kosong" : "vacant"})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                    {isId ? "Tenant (Eksternal atau Anak Perusahaan Holding)" : "Tenant (External or Sister Subsidiary IC)"}
                  </label>
                  <select
                    value={leaseTenantId}
                    onChange={(e) => setLeaseTenantId(e.target.value)}
                    className="w-full px-2.5 py-2 border bg-white"
                    style={{ borderColor: theme.border }}
                  >
                    {tenants.map((t) => (
                      <option key={t.id} value={String(t.id)}>
                        {t.tenant_name} ({t.tenant_type.toUpperCase()})
                      </option>
                    ))}
                    <option value="new">{isId ? "+ Tenant Eksternal Baru..." : "+ New External Tenant..."}</option>
                  </select>
                </div>
                {leaseTenantId === "new" && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder={isId ? "Nama Tenant Baru" : "New Tenant Name"}
                      value={newTenantName}
                      onChange={(e) => setNewTenantName(e.target.value)}
                      className="px-2 py-1.5 border bg-white"
                      style={{ borderColor: theme.border }}
                    />
                    <select
                      value={newTenantType}
                      onChange={(e) => setNewTenantType(e.target.value)}
                      className="px-2 py-1.5 border bg-white"
                      style={{ borderColor: theme.border }}
                    >
                      <option value="corporate">Corporate</option>
                      <option value="retail">Retail</option>
                      <option value="industrial">Industrial</option>
                      <option value="residential">Residential</option>
                    </select>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                      {isId ? "Jumlah Unit" : "Units"}
                    </label>
                    <input type="number" min="1" value={leaseUnits} onChange={(e) => setLeaseUnits(e.target.value)} className="w-full px-2 py-1.5 border bg-white font-mono" style={{ borderColor: theme.border }} />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                      {isId ? "Durasi (Bln)" : "Duration (Mo)"}
                    </label>
                    <input type="number" min="3" value={leaseMonths} onChange={(e) => setLeaseMonths(e.target.value)} className="w-full px-2 py-1.5 border bg-white font-mono" style={{ borderColor: theme.border }} />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                      {isId ? "Sewa/Bln" : "Rent/Mo"}
                    </label>
                    <input type="number" min="100" value={leaseMonthlyRent} onChange={(e) => setLeaseMonthlyRent(e.target.value)} className="w-full px-2 py-1.5 border bg-white font-mono" style={{ borderColor: theme.border }} />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                      {isId ? "Layanan" : "Service"}
                    </label>
                    <input type="number" min="0" value={leaseSvcCharge} onChange={(e) => setLeaseSvcCharge(e.target.value)} className="w-full px-2 py-1.5 border bg-white font-mono" style={{ borderColor: theme.border }} />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                      Deposit
                    </label>
                    <input type="number" min="0" value={leaseDeposit} onChange={(e) => setLeaseDeposit(e.target.value)} className="w-full px-2 py-1.5 border bg-white font-mono" style={{ borderColor: theme.border }} />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!canManage || submitting}
                  onClick={() =>
                    void postAction(
                      {
                        action: "create_lease",
                        propertyId: leasePropId,
                        tenantId: leaseTenantId === "new" ? null : Number(leaseTenantId),
                        newTenantName,
                        newTenantType,
                        unitsLeased: Number(leaseUnits),
                        monthlyRent: Number(leaseMonthlyRent),
                        monthlyServiceCharge: Number(leaseSvcCharge),
                        securityDeposit: Number(leaseDeposit),
                        durationMonths: Number(leaseMonths),
                      },
                      isId ? "Kontrak sewa diterbitkan & okupansi diperbarui." : "Lease contract created & property occupancy updated."
                    )
                  }
                  className="w-full py-2.5 text-xs font-mono uppercase text-white disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: theme.wallDark }}
                >
                  {isId ? "Terbitkan Kontrak Sewa" : "Execute Lease Contract"}
                </button>
              </div>
            </div>

            <div className="lg:col-span-2 bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-serif text-lg">
                  {isId ? "Daftar Kontrak Sewa, Penagihan & Kedaluwarsa" : "Lease Register, Collections & Expirations"}
                </h2>
                <div className="flex flex-wrap gap-1 text-[10px] font-mono uppercase">
                  {(
                    [
                      ["all", isId ? "Semua" : "All"],
                      ["active", isId ? "Aktif" : "Active"],
                      ["expiring", isId ? "Akan Berakhir" : "Expiring ≤60d"],
                      ["arrears", isId ? "Tunggakan" : "Arrears"],
                      ["intercompany", "IC"],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setLeaseFilter(k)}
                      className="px-2 py-1 border cursor-pointer"
                      style={{
                        borderColor: leaseFilter === k ? theme.accent : theme.border,
                        backgroundColor: leaseFilter === k ? theme.headerBg : "#FFFFFF",
                      }}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                      <th className="py-2 pr-2">{isId ? "Kontrak / Aset" : "Lease / Property"}</th>
                      <th className="py-2 px-2">Tenant</th>
                      <th className="py-2 px-2 text-right">{isId ? "Sewa / Bln" : "Rent / Mo"}</th>
                      <th className="py-2 px-2 text-right">{isId ? "Tunggakan" : "Arrears"}</th>
                      <th className="py-2 px-2 text-center">Status</th>
                      <th className="py-2 pl-2 text-right">{isId ? "Aksi" : "Actions"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLeases.map((l) => (
                      <tr key={l.id} className="border-b" style={{ borderColor: theme.border }}>
                        <td className="py-2 pr-2">
                          <div className="font-mono text-[11px]">{l.lease_code}</div>
                          <div className="text-[11px]" style={{ color: theme.muted }}>
                            {l.property_code} · {l.units_leased}u · D{l.start_day}→D{l.end_day}
                          </div>
                        </td>
                        <td className="py-2 px-2">
                          <div className="font-medium">
                            {l.tenant_name}
                            {l.is_intercompany && (
                              <span
                                className="ml-1 px-1 py-0.5 text-[9px] font-mono"
                                style={{ backgroundColor: "#D5CBB9", color: "#263B35" }}
                              >
                                IC
                              </span>
                            )}
                          </div>
                          <div className="text-[10px]" style={{ color: theme.muted }}>{l.credit_rating}</div>
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">{fmtUsd(l.monthly_rent, 0)}</td>
                        <td className={`py-2 px-2 text-right font-mono tabular-nums ${l.arrears_balance > 0 ? "font-semibold" : ""}`} style={l.arrears_balance > 0 ? { color: "#B08D57" } : undefined}>
                          {fmtUsd(l.arrears_balance, 2)}
                        </td>
                        <td className="py-2 px-2 text-center font-mono text-[10px] uppercase">{l.status}</td>
                        <td className="py-2 pl-2 text-right space-x-1 whitespace-nowrap">
                          {l.arrears_balance > 0 && (
                            <button
                              type="button"
                              disabled={!canManage || submitting}
                              onClick={() =>
                                void postAction(
                                  { action: "collect_arrears", leaseId: l.id, amount: l.arrears_balance },
                                  isId
                                    ? `Menagih tunggakan ${fmtUsd(l.arrears_balance, 2)} pada ${l.lease_code}.`
                                    : `Collected ${fmtUsd(l.arrears_balance, 2)} arrears on ${l.lease_code}.`
                                )
                              }
                              className="px-2 py-1 border bg-emerald-50 border-emerald-300 text-emerald-900 font-mono text-[10px] cursor-pointer"
                            >
                              {isId ? "Tagih" : "Collect"}
                            </button>
                          )}
                          {l.status !== "terminated" && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingLeaseId(editingLeaseId === l.id ? null : l.id);
                                setEditRentInput(String(l.monthly_rent));
                                setEditSvcInput(String(l.monthly_service_charge));
                                setEditMonthsInput(String(l.duration_months));
                              }}
                              className="px-2 py-1 border bg-white font-mono text-[10px] cursor-pointer"
                              style={{ borderColor: theme.border }}
                            >
                              {isId ? "Ubah" : "Edit"}
                            </button>
                          )}
                          {l.status !== "terminated" && (
                            <button
                              type="button"
                              disabled={!canManage || submitting}
                              onClick={() =>
                                void postAction(
                                  { action: "renew_lease", leaseId: l.id, durationMonths: 12 },
                                  isId ? `Memperpanjang ${l.lease_code} (+12 bln).` : `Renewed ${l.lease_code} for +12 months.`
                                )
                              }
                              className="px-2 py-1 border bg-white font-mono text-[10px] cursor-pointer"
                              style={{ borderColor: theme.border }}
                            >
                              +12m
                            </button>
                          )}
                          {(l.status === "active" || l.status === "expiring_soon") && (
                            <button
                              type="button"
                              disabled={!canManage || submitting}
                              onClick={() =>
                                void postAction(
                                  { action: "terminate_lease", leaseId: l.id },
                                  isId ? `Kontrak sewa ${l.lease_code} diakhiri.` : `Terminated lease ${l.lease_code}.`
                                )
                              }
                              className="px-2 py-1 border border-red-200 text-red-800 bg-red-50 font-mono text-[10px] cursor-pointer"
                            >
                              {isId ? "Akhiri" : "End"}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {editingLeaseId !== null && (
                <div
                  className="border p-3 text-xs space-y-2"
                  style={{ borderColor: theme.accent, backgroundColor: theme.surfaceMuted }}
                >
                  <div className="font-mono text-[11px] font-semibold">
                    {isId ? "Negosiasi Ulang Ketentuan Sewa" : "Adjust Tenant Lease Terms"} (ID #{editingLeaseId})
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block font-mono text-[10px]">{isId ? "Sewa / Bln" : "Rent / Mo"}</label>
                      <input type="number" value={editRentInput} onChange={(e) => setEditRentInput(e.target.value)} className="w-full px-2 py-1 border bg-white font-mono" style={{ borderColor: theme.border }} />
                    </div>
                    <div>
                      <label className="block font-mono text-[10px]">{isId ? "Service Charge" : "Service Charge"}</label>
                      <input type="number" value={editSvcInput} onChange={(e) => setEditSvcInput(e.target.value)} className="w-full px-2 py-1 border bg-white font-mono" style={{ borderColor: theme.border }} />
                    </div>
                    <div>
                      <label className="block font-mono text-[10px]">{isId ? "Durasi (Bln)" : "Term (Mo)"}</label>
                      <input type="number" value={editMonthsInput} onChange={(e) => setEditMonthsInput(e.target.value)} className="w-full px-2 py-1 border bg-white font-mono" style={{ borderColor: theme.border }} />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={!canManage || submitting}
                      onClick={() =>
                        void postAction(
                          {
                            action: "update_lease_terms",
                            leaseId: editingLeaseId,
                            monthlyRent: Number(editRentInput),
                            monthlyServiceCharge: Number(editSvcInput),
                            durationMonths: Number(editMonthsInput),
                          },
                          isId ? "Ketentuan kontrak sewa diperbarui." : "Lease terms updated."
                        )
                      }
                      className="px-3 py-1.5 text-[11px] font-mono uppercase text-white cursor-pointer"
                      style={{ backgroundColor: theme.wallDark }}
                    >
                      {isId ? "Simpan Ketentuan" : "Save Lease Terms"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingLeaseId(null)}
                      className="px-3 py-1.5 border bg-white text-[11px] font-mono cursor-pointer"
                      style={{ borderColor: theme.border }}
                    >
                      {isId ? "Batal" : "Cancel"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: MAINTENANCE & CAPEX */}
        {activeTab === "maintenance" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
              <h2 className="font-serif text-lg">
                {isId ? "Catat Perawatan atau Renovasi CapEx" : "Record Asset Maintenance or CapEx"}
              </h2>
              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                    {isId ? "Properti Target" : "Property"}
                  </label>
                  <select
                    value={maintPropId}
                    onChange={(e) => setMaintPropId(Number(e.target.value))}
                    className="w-full px-2.5 py-2 border bg-white"
                    style={{ borderColor: theme.border }}
                  >
                    {properties.map((p) => (
                      <option key={p.property_id} value={p.property_id}>
                        {p.property_code} — {p.property_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                    {isId ? "Jenis Pekerjaan" : "Maintenance Type"}
                  </label>
                  <input
                    type="text"
                    value={maintType}
                    onChange={(e) => setMaintType(e.target.value)}
                    className="w-full px-2.5 py-2 border bg-white"
                    style={{ borderColor: theme.border }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                      {isId ? "Kategori" : "Category"}
                    </label>
                    <select
                      value={maintCategory}
                      onChange={(e) => setMaintCategory(e.target.value)}
                      className="w-full px-2.5 py-2 border bg-white"
                      style={{ borderColor: theme.border }}
                    >
                      <option value="preventive">Preventive (OpEx)</option>
                      <option value="corrective">Corrective (OpEx)</option>
                      <option value="facility">Facility (OpEx)</option>
                      <option value="security">Security (OpEx)</option>
                      <option value="utilities">Utilities (OpEx)</option>
                      <option value="capital_improvement">CapEx Renovation (Asset)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                      {isId ? "Biaya ($)" : "Cost ($)"}
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={maintCost}
                      onChange={(e) => setMaintCost(e.target.value)}
                      className="w-full px-2.5 py-2 border bg-white font-mono"
                      style={{ borderColor: theme.border }}
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                    Vendor
                  </label>
                  <input
                    type="text"
                    value={maintVendor}
                    onChange={(e) => setMaintVendor(e.target.value)}
                    className="w-full px-2.5 py-2 border bg-white"
                    style={{ borderColor: theme.border }}
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                    {isId ? "Catatan" : "Notes"}
                  </label>
                  <input
                    type="text"
                    value={maintNotes}
                    onChange={(e) => setMaintNotes(e.target.value)}
                    placeholder={isId ? "Opsional..." : "Optional work order details..."}
                    className="w-full px-2.5 py-2 border bg-white"
                    style={{ borderColor: theme.border }}
                  />
                </div>
                <button
                  type="button"
                  disabled={!canManage || submitting}
                  onClick={() =>
                    void postAction(
                      {
                        action: "log_maintenance",
                        propertyId: maintPropId,
                        maintenanceType: maintType,
                        category: maintCategory,
                        vendorName: maintVendor,
                        cost: Number(maintCost),
                        notes: maintNotes,
                      },
                      isId ? "Aktivitas perawatan dicatat & dibukukan ke buku besar." : "Maintenance activity recorded and posted to general ledger."
                    )
                  }
                  className="w-full py-2.5 text-xs font-mono uppercase text-white disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: theme.wallDark }}
                >
                  {isId ? "Simpan & Bukukan Biaya" : "Record & Post to Ledger"}
                </button>
              </div>
            </div>

            <div className="lg:col-span-2 bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-serif text-lg">
                  {isId ? "Log Perawatan & Biaya Fasilitas" : "Property Maintenance & Facility Log"}
                </h2>
                <select
                  value={maintCatFilter}
                  onChange={(e) => setMaintCatFilter(e.target.value)}
                  className="px-2 py-1 border bg-white text-[11px] font-mono"
                  style={{ borderColor: theme.border }}
                >
                  <option value="all">{isId ? "Semua Kategori" : "All Categories"}</option>
                  <option value="preventive">Preventive</option>
                  <option value="corrective">Corrective</option>
                  <option value="facility">Facility</option>
                  <option value="security">Security</option>
                  <option value="capital_improvement">CapEx Improvement</option>
                </select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                      <th className="py-2 pr-2">{isId ? "Hari" : "Day"}</th>
                      <th className="py-2 px-2">{isId ? "Properti" : "Property"}</th>
                      <th className="py-2 px-2">{isId ? "Pekerjaan & Vendor" : "Activity & Vendor"}</th>
                      <th className="py-2 px-2">{isId ? "Kategori" : "Category"}</th>
                      <th className="py-2 pl-2 text-right">{isId ? "Biaya" : "Cost"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMaint.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-xs" style={{ color: theme.muted }}>
                          {isId
                            ? "Belum ada log perawatan pada hari ini. Catat work order di sebelah kiri atau majukan simulasi."
                            : "No maintenance records logged yet. Submit a work order on the left or advance simulation days."}
                        </td>
                      </tr>
                    ) : (
                      filteredMaint.slice(0, 25).map((m) => (
                        <tr key={m.id} className="border-b" style={{ borderColor: theme.border }}>
                          <td className="py-2 pr-2 font-mono">D{m.sim_day}</td>
                          <td className="py-2 px-2 font-mono text-[11px]">{m.property_code}</td>
                          <td className="py-2 px-2">
                            <div className="font-medium">{m.maintenance_type}</div>
                            <div className="text-[11px]" style={{ color: theme.muted }}>{m.vendor_name}</div>
                          </td>
                          <td className="py-2 px-2 font-mono text-[10px] uppercase" style={{ color: theme.accent }}>
                            {m.category}
                          </td>
                          <td className="py-2 pl-2 text-right font-mono tabular-nums">{fmtUsd(m.cost, 2)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: ACQUISITIONS & STERLING & VALE CRE FINANCING */}
        {activeTab === "acquisitions" && (
          <div className="space-y-5">
            <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-lg">
                  {isId ? "Akuisisi Properti dari Pasar (Tunai atau Kredit Sterling & Vale)" : "Market Property Acquisitions (Cash or Sterling & Vale CRE Financing)"}
                </h2>
                <span className="text-[11px] font-mono" style={{ color: theme.muted }}>
                  Max LTV 75% · Min DSCR 1.20×
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                      <th className="py-2 pr-2">{isId ? "Listing Properti" : "Listing"}</th>
                      <th className="py-2 px-2">{isId ? "Divisi / Unit" : "Div / Units"}</th>
                      <th className="py-2 px-2 text-right">{isId ? "Harga" : "Asking Price"}</th>
                      <th className="py-2 px-2 text-right">Est. Cap Rate</th>
                      <th className="py-2 px-2 text-right">{isId ? "Pinjaman Bank %" : "Sterling & Vale Loan %"}</th>
                      <th className="py-2 pl-2 text-right">{isId ? "Eksekusi" : "Execute"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {marketListings.map((m) => {
                      const pct = acqLoanPct[m.id] ?? 50;
                      const loanAmt = Math.round((m.asking_price * pct) / 100);
                      const cashNeed = m.asking_price - loanAmt;
                      return (
                        <tr key={m.id} className="border-b" style={{ borderColor: theme.border }}>
                          <td className="py-2.5 pr-2">
                            <div className="font-medium">{m.property_name}</div>
                            <div className="text-[11px]" style={{ color: theme.muted }}>
                              {m.listing_code} · {m.location}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 font-mono text-[11px]">
                            {m.division.toUpperCase()} · {m.total_units}u
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                            {fmtUsd(m.asking_price, 0)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono">
                            {m.est_cap_rate_pct > 0 ? fmtPct(m.est_cap_rate_pct, 1) : "Land"}
                          </td>
                          <td className="py-2.5 px-2 text-right">
                            {m.is_available ? (
                              <div className="inline-flex items-center gap-2">
                                <select
                                  value={pct}
                                  onChange={(e) =>
                                    setAcqLoanPct((prev) => ({
                                      ...prev,
                                      [m.id]: Number(e.target.value),
                                    }))
                                  }
                                  className="px-2 py-1 border bg-white font-mono text-[11px]"
                                  style={{ borderColor: theme.border }}
                                >
                                  <option value={0}>0% (All Cash)</option>
                                  <option value={50}>50% LTV</option>
                                  <option value={65}>65% LTV</option>
                                  <option value={75}>75% LTV</option>
                                </select>
                                <span className="text-[10px] font-mono" style={{ color: theme.muted }}>
                                  Cash {fmtUsd(cashNeed, 0)}
                                </span>
                              </div>
                            ) : (
                              <span className="text-[11px] font-mono text-[#263B35]">ACQUIRED</span>
                            )}
                          </td>
                          <td className="py-2.5 pl-2 text-right">
                            {m.is_available && (
                              <button
                                type="button"
                                disabled={!canManage || submitting}
                                onClick={() =>
                                  void postAction(
                                    {
                                      action: "acquire_property",
                                      listingId: m.id,
                                      loanAmount: loanAmt,
                                    },
                                    `Acquired ${m.property_name} (Cash ${fmtUsd(cashNeed, 0)}, CRE Loan ${fmtUsd(loanAmt, 0)}).`
                                  )
                                }
                                className="px-3 py-1.5 text-[11px] font-mono uppercase text-white disabled:opacity-50 cursor-pointer"
                                style={{ backgroundColor: theme.wallDark }}
                              >
                                {isId ? "Akuisisi" : "Acquire"}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* New Sterling & Vale Loan Request */}
              <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
                <h3 className="font-serif text-lg">
                  {isId ? "Ajukan Fasilitas CRE ke Sterling & Vale" : "Request CRE Loan (Sterling & Vale)"}
                </h3>
                <div className="space-y-2.5 text-xs">
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                      {isId ? "Jenis Fasilitas" : "Facility Type"}
                    </label>
                    <select
                      value={creFacilityType}
                      onChange={(e) => setCreFacilityType(e.target.value)}
                      className="w-full px-2.5 py-2 border bg-white"
                      style={{ borderColor: theme.border }}
                    >
                      <option value="commercial_mortgage">Commercial Mortgage</option>
                      <option value="construction_loan">Construction Loan</option>
                      <option value="refinancing">Refinancing Facility</option>
                      <option value="working_capital">Working Capital Line</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                      {isId ? "Agunan Properti" : "Collateral Property"}
                    </label>
                    <select
                      value={crePropId}
                      onChange={(e) => setCrePropId(Number(e.target.value))}
                      className="w-full px-2.5 py-2 border bg-white"
                      style={{ borderColor: theme.border }}
                    >
                      {properties.map((p) => (
                        <option key={p.property_id} value={p.property_id}>
                          {p.property_code} — {p.property_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                      {isId ? "Pokok Pinjaman ($)" : "Requested Principal ($)"}
                    </label>
                    <input
                      type="number"
                      min="10000"
                      value={creAmount}
                      onChange={(e) => setCreAmount(e.target.value)}
                      className="w-full px-2.5 py-2 border bg-white font-mono"
                      style={{ borderColor: theme.border }}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!canManage || submitting}
                    onClick={() =>
                      void postAction(
                        {
                          action: "request_cre_financing",
                          propertyId: crePropId,
                          facilityType: creFacilityType,
                          loanAmount: Number(creAmount),
                        },
                        `Sterling & Vale approved and disbursed ${fmtUsd(Number(creAmount), 0)} CRE facility.`
                      )
                    }
                    className="w-full py-2.5 text-xs font-mono uppercase text-white disabled:opacity-50 cursor-pointer"
                    style={{ backgroundColor: theme.wallDark }}
                  >
                    {isId ? "Ajukan Underwriting Bank" : "Submit to Bank Underwriting"}
                  </button>
                </div>
              </div>

              {/* Active Facilities & Repay + Underwriting Decisions */}
              <div className="lg:col-span-2 bg-white border p-4 space-y-4" style={{ borderColor: theme.border }}>
                <h3 className="font-serif text-lg">
                  {isId ? "Fasilitas Kredit Aktif & Riwayat Underwriting" : "Active CRE Facilities & Bank Underwriting History"}
                </h3>
                <div className="space-y-2 text-xs">
                  {financing.map((f) => (
                    <div
                      key={f.id}
                      className="flex flex-wrap items-center justify-between gap-2 border p-3"
                      style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}
                    >
                      <div>
                        <div className="font-mono font-semibold">
                          {f.facility_code} ({f.loan_code ?? ""}) · {f.lender_name}
                        </div>
                        <div className="text-[11px]" style={{ color: theme.muted }}>
                          {f.property_name ?? "Portfolio"} · {(f.interest_rate_apy * 100).toFixed(2)}% APY · LTV {f.ltv_pct.toFixed(1)}% · DSCR {f.dscr_at_origination.toFixed(2)}×
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold">{fmtUsd(f.outstanding_balance, 0)}</span>
                        {f.status === "active" && f.outstanding_balance > 0 && (
                          <button
                            type="button"
                            disabled={!canManage || submitting}
                            onClick={() =>
                              void postAction(
                                {
                                  action: "repay_loan",
                                  financingId: f.id,
                                  repayAmount: Math.min(25000, f.outstanding_balance),
                                },
                                `Repaid ${fmtUsd(Math.min(25000, f.outstanding_balance), 0)} principal on ${f.facility_code}.`
                              )
                            }
                            className="px-2.5 py-1 border bg-white font-mono text-[10px] uppercase disabled:opacity-50 cursor-pointer"
                            style={{ borderColor: theme.border }}
                          >
                            {isId ? "Bayar $25k" : "Pay $25k"}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {bankApps.length > 0 && (
                  <div className="overflow-x-auto pt-2">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                          <th className="py-1.5 pr-2">App Code</th>
                          <th className="py-1.5 px-2">{isId ? "Hari" : "Day"}</th>
                          <th className="py-1.5 px-2 text-right">{isId ? "Nominal" : "Amount"}</th>
                          <th className="py-1.5 px-2 text-right">LTV / DSCR</th>
                          <th className="py-1.5 pl-2">{isId ? "Keputusan" : "Decision"}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bankApps.map((a) => (
                          <tr key={a.id} className="border-b" style={{ borderColor: theme.border }}>
                            <td className="py-1.5 pr-2 font-mono">{a.application_code}</td>
                            <td className="py-1.5 px-2 font-mono">D{a.sim_day}</td>
                            <td className="py-1.5 px-2 text-right font-mono">{fmtUsd(a.requested_amount, 0)}</td>
                            <td className="py-1.5 px-2 text-right font-mono">{a.collateral_ltv_pct.toFixed(1)}% / {a.dscr.toFixed(2)}×</td>
                            <td className={`py-1.5 pl-2 font-mono uppercase ${a.decision === "approved" ? "text-[#263B35]" : "text-red-700"}`}>
                              {a.decision}{a.rejection_reason ? ` — ${a.rejection_reason}` : ""}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: DEVELOPMENT PROJECTS & PROPERTY SALES */}
        {activeTab === "development" && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
                <h2 className="font-serif text-lg">
                  {isId ? "Luncurkan Proyek Pengembangan Baru" : "Launch Development Project"}
                </h2>
                <div className="space-y-2 text-xs">
                  <input
                    type="text"
                    placeholder={isId ? "Nama Proyek..." : "Project Name..."}
                    value={devName}
                    onChange={(e) => setDevName(e.target.value)}
                    className="w-full px-2.5 py-2 border bg-white"
                    style={{ borderColor: theme.border }}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select value={devDivision} onChange={(e) => setDevDivision(e.target.value)} className="px-2 py-1.5 border bg-white" style={{ borderColor: theme.border }}>
                      <option value="residential">Residential</option>
                      <option value="commercial">Commercial</option>
                      <option value="development">Development</option>
                    </select>
                    <select value={devPriority} onChange={(e) => setDevPriority(e.target.value)} className="px-2 py-1.5 border bg-white" style={{ borderColor: theme.border }}>
                      <option value="high">Priority: High</option>
                      <option value="normal">Priority: Normal</option>
                      <option value="low">Priority: Low</option>
                    </select>
                  </div>
                  <input type="text" placeholder={isId ? "Tipe Properti" : "Property Type"} value={devType} onChange={(e) => setDevType(e.target.value)} className="w-full px-2.5 py-1.5 border bg-white" style={{ borderColor: theme.border }} />
                  <input type="text" placeholder={isId ? "Lokasi" : "Location"} value={devLocation} onChange={(e) => setDevLocation(e.target.value)} className="w-full px-2.5 py-1.5 border bg-white" style={{ borderColor: theme.border }} />
                  <input type="text" placeholder={isId ? "Kontraktor Utama" : "General Contractor"} value={devContractor} onChange={(e) => setDevContractor(e.target.value)} className="w-full px-2.5 py-1.5 border bg-white" style={{ borderColor: theme.border }} />
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-mono text-[10px]" style={{ color: theme.muted }}>Land Cost ($)</label>
                      <input type="number" value={devLandCost} onChange={(e) => setDevLandCost(e.target.value)} className="w-full px-2 py-1.5 border bg-white font-mono" style={{ borderColor: theme.border }} />
                    </div>
                    <div>
                      <label className="block font-mono text-[10px]" style={{ color: theme.muted }}>Const. Budget ($)</label>
                      <input type="number" value={devConstBudget} onChange={(e) => setDevConstBudget(e.target.value)} className="w-full px-2 py-1.5 border bg-white font-mono" style={{ borderColor: theme.border }} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-mono text-[10px]" style={{ color: theme.muted }}>Total Units</label>
                      <input type="number" value={devUnits} onChange={(e) => setDevUnits(e.target.value)} className="w-full px-2 py-1.5 border bg-white font-mono" style={{ borderColor: theme.border }} />
                    </div>
                    <div>
                      <label className="block font-mono text-[10px]" style={{ color: theme.muted }}>Exp. Sale Value ($)</label>
                      <input type="number" value={devExpectedSale} onChange={(e) => setDevExpectedSale(e.target.value)} className="w-full px-2 py-1.5 border bg-white font-mono" style={{ borderColor: theme.border }} />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canManage || submitting}
                    onClick={() =>
                      void postAction(
                        {
                          action: "create_development_project",
                          projectName: devName,
                          division: devDivision,
                          propertyType: devType,
                          location: devLocation,
                          contractorName: devContractor,
                          landCost: Number(devLandCost),
                          constructionBudget: Number(devConstBudget),
                          totalUnits: Number(devUnits),
                          expectedSellingPrice: Number(devExpectedSale),
                          priorityLevel: devPriority,
                        },
                        `Created development project "${devName}" and capitalized land to CIP.`
                      )
                    }
                    className="w-full py-2.5 text-xs font-mono uppercase text-white disabled:opacity-50 cursor-pointer"
                    style={{ backgroundColor: theme.wallDark }}
                  >
                    {isId ? "Mulai Proyek & Kapitalisasi CIP" : "Create Project & Capitalize CIP"}
                  </button>
                </div>
              </div>

              <div className="lg:col-span-2 bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
                <h2 className="font-serif text-lg">
                  {isId ? "Monitoring Konstruksi, Persetujuan & Pencairan CIP" : "Development Monitoring, Approval & CIP Draws"}
                </h2>
                <div className="space-y-3">
                  {projects.map((dp) => (
                    <div
                      key={dp.project_id}
                      className="border p-3.5 text-xs space-y-2"
                      style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}
                    >
                      <div className="flex flex-wrap justify-between gap-2">
                        <div>
                          <div className="font-mono text-[11px]" style={{ color: theme.accent }}>
                            {dp.project_code} · {dp.contractor_name} · Priority: {dp.priority_level.toUpperCase()}
                          </div>
                          <div className="font-serif text-base">{dp.project_name}</div>
                        </div>
                        <div className="text-right font-mono">
                          <div>{dp.construction_progress_pct.toFixed(1)}% · {dp.status.toUpperCase()}</div>
                          {dp.delay_days > 0 && (
                            <div style={{ color: "#B08D57" }}>{dp.delay_days}d delay</div>
                          )}
                        </div>
                      </div>
                      <div className="h-2 w-full bg-[#D5CBB9]">
                        <div
                          className="h-2"
                          style={{
                            width: `${Math.min(100, dp.construction_progress_pct)}%`,
                            backgroundColor: "#263B35",
                          }}
                        />
                      </div>
                      <div className="grid grid-cols-4 gap-2 text-[11px] font-mono">
                        <div>Budget: {fmtUsd(dp.construction_budget, 0)}</div>
                        <div>Actual: {fmtUsd(dp.actual_construction_cost, 0)}</div>
                        <div>CIP: {fmtUsd(dp.cip_inventory_balance, 0)}</div>
                        <div>Sold: {dp.units_sold}/{dp.total_units}</div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="number"
                          placeholder="Draw $25,000"
                          value={drawAmounts[dp.project_id] ?? "25000"}
                          onChange={(e) =>
                            setDrawAmounts((prev) => ({ ...prev, [dp.project_id]: e.target.value }))
                          }
                          className="w-32 px-2 py-1 border bg-white font-mono text-[11px]"
                          style={{ borderColor: theme.border }}
                        />
                        <button
                          type="button"
                          disabled={!canManage || submitting}
                          onClick={() =>
                            void postAction(
                              {
                                action: "advance_project",
                                projectId: dp.project_id,
                                drawAmount: Number(drawAmounts[dp.project_id] ?? 25000),
                              },
                              `Allocated CIP construction draw on ${dp.project_code}.`
                            )
                          }
                          className="px-3 py-1 text-[11px] font-mono uppercase text-white disabled:opacity-50 cursor-pointer"
                          style={{ backgroundColor: theme.wallDark }}
                        >
                          {isId ? "Cairkan CIP" : "Fund CIP Draw"}
                        </button>
                        {(dp.status === "planning" || dp.status === "on_hold") && (
                          <button
                            type="button"
                            disabled={!canManage || submitting}
                            onClick={() =>
                              void postAction(
                                { action: "approve_development_project", projectId: dp.project_id, priorityLevel: "high" },
                                `Approved ${dp.project_code} for active construction.`
                              )
                            }
                            className="px-3 py-1 border bg-white text-[11px] font-mono uppercase cursor-pointer"
                            style={{ borderColor: theme.border }}
                          >
                            {isId ? "Setujui Konstruksi" : "Approve Project"}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Unit Sales & Whole Property Divestment + Sales Ledger */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="space-y-4">
                <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
                  <h2 className="font-serif text-lg inline-flex items-center gap-1.5">
                    <Tag className="w-4 h-4" style={{ color: theme.accent }} />
                    <span>{isId ? "Jual Unit Proyek Selesai" : "Record Completed Unit Sale"}</span>
                  </h2>
                  <div className="space-y-2 text-xs">
                    <select
                      value={saleProjId}
                      onChange={(e) => setSaleProjId(Number(e.target.value))}
                      className="w-full px-2.5 py-2 border bg-white"
                      style={{ borderColor: theme.border }}
                    >
                      {projects.map((p) => (
                        <option key={p.project_id} value={p.project_id}>
                          {p.project_code} — {p.project_name} ({p.unsold_units} unsold, {p.construction_progress_pct.toFixed(0)}%)
                        </option>
                      ))}
                    </select>
                    <input type="text" value={saleBuyer} onChange={(e) => setSaleBuyer(e.target.value)} placeholder={isId ? "Nama Pembeli" : "Buyer Name"} className="w-full px-2.5 py-2 border bg-white" style={{ borderColor: theme.border }} />
                    <input type="number" placeholder={isId ? "Harga Jual ($) opsional" : "Sale Price ($) optional"} value={salePriceInput} onChange={(e) => setSalePriceInput(e.target.value)} className="w-full px-2.5 py-2 border bg-white font-mono" style={{ borderColor: theme.border }} />
                    <button
                      type="button"
                      disabled={!canManage || submitting}
                      onClick={() =>
                        void postAction(
                          {
                            action: "sell_property_unit",
                            projectId: saleProjId,
                            buyerName: saleBuyer,
                            salePrice: salePriceInput ? Number(salePriceInput) : undefined,
                          },
                          "Property unit sale recorded with matching CIP cost-of-sales release."
                        )
                      }
                      className="w-full py-2 text-xs font-mono uppercase text-white disabled:opacity-50 cursor-pointer"
                      style={{ backgroundColor: theme.wallDark }}
                    >
                      {isId ? "Jual Unit Proyek" : "Complete Unit Sale"}
                    </button>
                  </div>
                </div>

                <div className="bg-white border p-4 space-y-2.5 text-xs" style={{ borderColor: theme.border }}>
                  <h3 className="font-serif text-base">
                    {isId ? "Divestasi / Jual Aset Properti Kosong" : "Sell Owned Vacant Property Asset"}
                  </h3>
                  {vacantProperties.length === 0 ? (
                    <p style={{ color: theme.muted }}>
                      {isId
                        ? "Semua properti aktif masih memiliki sewa atau utang. Akhiri sewa & lunasi kredit terkait sebelum melepas aset."
                        : "All active properties have active leases. End leases and clear linked debt before whole-asset disposal."}
                    </p>
                  ) : (
                    <>
                      <select
                        value={sellPropId}
                        onChange={(e) => setSellPropId(Number(e.target.value))}
                        className="w-full px-2.5 py-2 border bg-white"
                        style={{ borderColor: theme.border }}
                      >
                        {vacantProperties.map((p) => (
                          <option key={p.property_id} value={p.property_id}>
                            {p.property_code} — {p.property_name} (Book {fmtUsd(p.current_book_value, 0)})
                          </option>
                        ))}
                      </select>
                      <input type="text" value={sellPropBuyer} onChange={(e) => setSellPropBuyer(e.target.value)} className="w-full px-2 py-1.5 border bg-white" style={{ borderColor: theme.border }} />
                      <input type="number" placeholder={isId ? "Harga Jual ($) opsional" : "Disposal Price ($) optional"} value={sellPropPrice} onChange={(e) => setSellPropPrice(e.target.value)} className="w-full px-2 py-1.5 border bg-white font-mono" style={{ borderColor: theme.border }} />
                      <button
                        type="button"
                        disabled={!canManage || submitting}
                        onClick={() =>
                          void postAction(
                            {
                              action: "sell_owned_property",
                              propertyId: sellPropId,
                              buyerName: sellPropBuyer,
                              salePrice: sellPropPrice ? Number(sellPropPrice) : undefined,
                            },
                            isId ? "Aset properti berhasil dijual & didekonsolidasi dari neraca." : "Property asset divested and derecognized cleanly."
                          )
                        }
                        className="w-full py-2 font-mono uppercase text-white cursor-pointer"
                        style={{ backgroundColor: "#B08D57" }}
                      >
                        {isId ? "Eksekusi Penjualan Aset" : "Execute Asset Disposal"}
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="lg:col-span-2 bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
                <h2 className="font-serif text-lg">
                  {isId ? "Buku Penjualan Properti & Laba Pengembangan" : "Property Sales Ledger & Development Profit"}
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                        <th className="py-2 pr-2">Sale # / Day</th>
                        <th className="py-2 px-2">Project / Asset</th>
                        <th className="py-2 px-2">Buyer</th>
                        <th className="py-2 px-2 text-right">Sale Price</th>
                        <th className="py-2 px-2 text-right">Book / CIP Cost</th>
                        <th className="py-2 pl-2 text-right">Gain / Profit</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sales.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-xs" style={{ color: theme.muted }}>
                            {isId
                              ? "Belum ada transaksi penjualan unit atau pelepasan aset pada periode berjalan."
                              : "No property unit sales or whole-asset disposals recorded yet."}
                          </td>
                        </tr>
                      ) : (
                        sales.map((s) => (
                          <tr key={s.id} className="border-b" style={{ borderColor: theme.border }}>
                            <td className="py-2 pr-2 font-mono text-[11px]">
                              {s.sale_code} · D{s.sim_day}
                            </td>
                            <td className="py-2 px-2">
                              <div className="font-medium">{s.project_name ?? "Owned Asset"}</div>
                              <div className="text-[11px]" style={{ color: theme.muted }}>{s.unit_label} ({s.division})</div>
                            </td>
                            <td className="py-2 px-2">{s.buyer_name}</td>
                            <td className="py-2 px-2 text-right font-mono">{fmtUsd(s.sale_price, 0)}</td>
                            <td className="py-2 px-2 text-right font-mono" style={{ color: theme.muted }}>{fmtUsd(s.cost_of_sales, 0)}</td>
                            <td className="py-2 pl-2 text-right font-mono font-semibold text-[#263B35]">
                              {fmtUsd(s.development_profit, 0)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
