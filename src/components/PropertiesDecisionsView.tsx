"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Building2,
  Play,
  FastForward,
  CheckCircle2,
  AlertCircle,
  Lock,
  Info,
  BarChart3,
} from "lucide-react";
import type { DecisionEvaluation } from "@/app/api/decisions/route";
import type { BrandTheme } from "@/lib/brandThemes";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type { PropertyPortfolioDataset } from "@/lib/propertiesQueries";
import type {
  AuthUser,
  BusinessOperatingParams,
  BusinessSummary,
  HoldingClock,
} from "@/lib/types";

interface PropertiesDecisionsViewProps {
  user: AuthUser | null;
  brand: BusinessSummary;
  clock: HoldingClock | null;
  theme: BrandTheme;
  params: BusinessOperatingParams;
  decisions: DecisionEvaluation[];
  dataset: PropertyPortfolioDataset;
}

type DecisionTab = "pricing" | "development" | "maintenance" | "financing";

export function PropertiesDecisionsView({
  user,
  brand,
  clock,
  theme,
  params,
  decisions,
  dataset,
}: PropertiesDecisionsViewProps) {
  const router = useRouter();
  const { locale, t, fmtUsd, fmtPct, fmtDate } = useI18n();
  const isId = locale === "id";
  const canManage = user?.role === "manager" || user?.role === "admin";

  const [tab, setTab] = useState<DecisionTab>("pricing");
  const [advancing, setAdvancing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Category A: Pricing & Leasing
  const [rentMult, setRentMult] = useState(String(params.rent_rate_multiplier ?? 1.0));
  const [saleMult, setSaleMult] = useState(String(params.sale_price_multiplier ?? 1.0));
  const [incentivePct, setIncentivePct] = useState(String(params.lease_incentive_pct ?? 0));
  const [occStrategy, setOccStrategy] = useState(params.occupancy_strategy ?? "balanced");
  const [pricingRationale, setPricingRationale] = useState("");
  const [listingPropId, setListingPropId] = useState<number>(
    dataset.properties[0]?.property_id ?? 0
  );
  const [listingStatus, setListingStatus] = useState<string>(
    dataset.properties[0]?.listing_status ?? "leased"
  );
  const [listingRationale, setListingRationale] = useState("");

  // Category B: Development & Investment
  const [devProjId, setDevProjId] = useState<number>(
    dataset.projects[0]?.project_id ?? 0
  );
  const selectedProj =
    dataset.projects.find((p) => p.project_id === devProjId) ?? dataset.projects[0];
  const [devPriority, setDevPriority] = useState<string>(
    selectedProj?.priority_level ?? "normal"
  );
  const [devBudget, setDevBudget] = useState<string>(
    selectedProj ? String(selectedProj.construction_budget) : "500000"
  );
  const [devRationale, setDevRationale] = useState("");

  // Category C: Maintenance & Operations
  const [maintBudget, setMaintBudget] = useState(
    String(params.daily_maintenance_budget ?? 450)
  );
  const [facBudget, setFacBudget] = useState(
    String(params.daily_facility_budget ?? 320)
  );
  const [secBudget, setSecBudget] = useState(
    String(params.daily_security_budget ?? 220)
  );
  const [staffCount, setStaffCount] = useState(String(params.staff_per_shift ?? 8));
  const [hqOverhead, setHqOverhead] = useState(
    String(params.daily_rent_overhead ?? 380)
  );
  const [opsRationale, setOpsRationale] = useState("");

  // Category D: Financing & Capital Allocation
  const [equityAmount, setEquityAmount] = useState("150000");
  const [equityRationale, setEquityRationale] = useState("");
  const [creLoanPropId, setCreLoanPropId] = useState<number>(
    dataset.properties[0]?.property_id ?? 0
  );
  const [creFacilityType, setCreFacilityType] = useState("commercial_mortgage");
  const [creLoanAmount, setCreLoanAmount] = useState("250000");

  async function handleAdvance(days: number) {
    if (!canManage) return;
    setAdvancing(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/ops/sim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ days }),
      });
      const data = (await res.json()) as { error?: string; toDay?: number };
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error ?? "Failed to advance simulation." });
      } else {
        setFeedback({
          type: "ok",
          text: isId
            ? `Simulasi dimajukan ke Hari ${data.toDay}. Ukur pergeseran NOI & okupansi pada Log Audit di bawah.`
            : `Simulation advanced to Day ${data.toDay}. Inspect 7-day NOI & occupancy shifts in the Audit Log below.`,
        });
        router.refresh();
      }
    } catch {
      setFeedback({ type: "err", text: t.common.networkError });
    } finally {
      setAdvancing(false);
    }
  }

  async function commitDecision(payload: Record<string, unknown>, okText: string) {
    if (!canManage) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/decisions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessId: brand.id, ...payload }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error ?? "Failed to log decision." });
      } else {
        setFeedback({ type: "ok", text: okText });
        router.refresh();
      }
    } catch {
      setFeedback({ type: "err", text: t.common.networkError });
    } finally {
      setSubmitting(false);
    }
  }

  async function commitPropertyAction(payload: Record<string, unknown>, okText: string) {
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
        setFeedback({ type: "err", text: data.error ?? "Failed to execute capital action." });
      } else {
        setFeedback({ type: "ok", text: okText });
        router.refresh();
      }
    } catch {
      setFeedback({ type: "err", text: t.common.networkError });
    } finally {
      setSubmitting(false);
    }
  }

  const tabs: Array<{ key: DecisionTab; label: string }> = [
    {
      key: "pricing",
      label: isId ? "A. HARGA & SEWA PROPERTI" : "A. PROPERTY PRICING & LEASING",
    },
    {
      key: "development",
      label: isId ? "B. PENGEMBANGAN & INVESTASI" : "B. DEVELOPMENT & INVESTMENT",
    },
    {
      key: "maintenance",
      label: isId ? "C. PERAWATAN & OPERASIONAL" : "C. MAINTENANCE & OPERATIONS",
    },
    {
      key: "financing",
      label: isId ? "D. PEMBIAYAAN & ALOKASI MODAL" : "D. FINANCING & CAPITAL ALLOCATION",
    },
  ];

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
              <Building2 className="w-3.5 h-3.5" />
              <span>{t.decisions.eyebrow}</span>
              <span>·</span>
              <span>
                {isId ? "Hari" : "Day"} {clock?.current_sim_day ?? brand.current_sim_day} ({fmtDate(clock?.sim_date ?? "2027-01-02")})
              </span>
            </div>
            <h1 className="font-serif text-3xl tracking-tight">
              {brand.brand_name} — {t.decisions.title}
            </h1>
            <p className="text-sm max-w-3xl" style={{ color: theme.muted }}>
              {t.decisions.brandSubtitleRealEstate}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <button
              type="button"
              disabled={!canManage || advancing}
              onClick={() => void handleAdvance(1)}
              className="inline-flex items-center gap-1.5 px-3 py-2 border bg-white hover:opacity-85 disabled:opacity-50 cursor-pointer"
              style={{ borderColor: theme.border }}
            >
              <Play className="w-3 h-3" />
              <span>{t.decisions.plus1Day}</span>
            </button>
            <button
              type="button"
              disabled={!canManage || advancing}
              onClick={() => void handleAdvance(7)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
              style={{ backgroundColor: theme.wallDark }}
            >
              <FastForward className="w-3 h-3" />
              <span>{t.decisions.plus7Days}</span>
            </button>
            <Link
              href={`/brands/${brand.slug}/analytics`}
              className="inline-flex items-center gap-1.5 px-3 py-2 border bg-white hover:opacity-85"
              style={{ borderColor: theme.border }}
            >
              <BarChart3 className="w-3.5 h-3.5" style={{ color: theme.accent }} />
              <span>{t.decisions.analyticsLink}</span>
            </Link>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {!canManage && (
          <div className="flex items-center gap-2 px-4 py-2.5 border bg-white text-xs" style={{ borderColor: theme.border, color: theme.muted }}>
            <Lock className="w-4 h-4 shrink-0" style={{ color: theme.accent }} />
            <span>{t.decisions.readOnlyHint}</span>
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
            {feedback.type === "ok" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Executive Controls */}
        <section className="bg-white border p-5 space-y-4" style={{ borderColor: theme.border }}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: theme.border }}>
            <h2 className="font-serif text-xl">{t.decisions.executiveControls}</h2>
            <div className="flex flex-wrap gap-1.5">
              {tabs.map((tb) => (
                <button
                  key={tb.key}
                  type="button"
                  onClick={() => setTab(tb.key)}
                  className="px-3 py-1.5 text-[11px] font-mono uppercase border cursor-pointer"
                  style={{
                    borderColor: tab === tb.key ? theme.accent : theme.border,
                    backgroundColor: tab === tb.key ? theme.wallDark : "#FFFFFF",
                    color: tab === tb.key ? "#FFFFFF" : theme.ink,
                  }}
                >
                  {tb.label}
                </button>
              ))}
            </div>
          </div>

          {/* A. PROPERTY PRICING & LEASING */}
          {tab === "pricing" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
              <div className="space-y-3 border p-4" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                <h3 className="font-serif text-base">
                  {isId ? "Kebijakan Tarif Sewa, Harga Jual & Insentif" : "Rental Rate, Sale Pricing & Occupancy Strategy"}
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                      {isId ? "Pengali Tarif Sewa (0.60–1.60×)" : "Rent Rate Multiplier (0.60–1.60×)"}
                    </label>
                    <input type="number" step="0.02" min="0.6" max="1.6" value={rentMult} onChange={(e) => setRentMult(e.target.value)} className="w-full px-2.5 py-2 border bg-white font-mono" style={{ borderColor: theme.border }} />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                      {isId ? "Pengali Harga Jual (0.70–1.50×)" : "Sale Price Multiplier (0.70–1.50×)"}
                    </label>
                    <input type="number" step="0.02" min="0.7" max="1.5" value={saleMult} onChange={(e) => setSaleMult(e.target.value)} className="w-full px-2.5 py-2 border bg-white font-mono" style={{ borderColor: theme.border }} />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                      {isId ? "Insentif Sewa / Konsesi (%)" : "Lease Incentive Concession (%)"}
                    </label>
                    <input type="number" step="0.5" min="0" max="30" value={incentivePct} onChange={(e) => setIncentivePct(e.target.value)} className="w-full px-2.5 py-2 border bg-white font-mono" style={{ borderColor: theme.border }} />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                      {isId ? "Strategi Okupansi" : "Occupancy Strategy"}
                    </label>
                    <select value={occStrategy} onChange={(e) => setOccStrategy(e.target.value)} className="w-full px-2.5 py-2 border bg-white" style={{ borderColor: theme.border }}>
                      <option value="maximize_occupancy">{isId ? "Maksimalkan Okupansi" : "Maximize Occupancy"}</option>
                      <option value="balanced">{isId ? "Seimbang (Default)" : "Balanced"}</option>
                      <option value="yield_focus">{isId ? "Fokus Imbal Hasil / Yield" : "Yield Focus"}</option>
                    </select>
                  </div>
                </div>
                <input
                  type="text"
                  placeholder={isId ? "Hipotesis / Alasan manajemen..." : "Management hypothesis / rationale..."}
                  value={pricingRationale}
                  onChange={(e) => setPricingRationale(e.target.value)}
                  className="w-full px-2.5 py-2 border bg-white"
                  style={{ borderColor: theme.border }}
                />
                <button
                  type="button"
                  disabled={!canManage || submitting}
                  onClick={() =>
                    void commitDecision(
                      {
                        decisionType: "real_estate_pricing_policy",
                        title: `Leasing & Pricing Policy (Rent ${Number(rentMult).toFixed(2)}×, Incentive ${incentivePct}%, Strategy ${occStrategy})`,
                        rationale: pricingRationale || "Adjusted rental pricing multiplier and lease-up incentives.",
                        rent_rate_multiplier: Number(rentMult),
                        sale_price_multiplier: Number(saleMult),
                        lease_incentive_pct: Number(incentivePct),
                        occupancy_strategy: occStrategy,
                      },
                      isId ? "Kebijakan harga sewa & okupansi diterapkan." : "Property pricing & leasing parameters updated."
                    )
                  }
                  className="w-full py-2.5 text-xs font-mono uppercase text-white disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: theme.wallDark }}
                >
                  {isId ? "Terapkan Kebijakan Sewa & Harga" : "Apply Pricing & Leasing Policy"}
                </button>
              </div>

              <div className="space-y-3 border p-4" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                <h3 className="font-serif text-base">
                  {isId ? "Status Pemasaran Properti" : "Property Market Listing Status"}
                </h3>
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>Property</label>
                  <select
                    value={listingPropId}
                    onChange={(e) => {
                      const pid = Number(e.target.value);
                      setListingPropId(pid);
                      const found = dataset.properties.find((p) => p.property_id === pid);
                      if (found) setListingStatus(found.listing_status);
                    }}
                    className="w-full px-2.5 py-2 border bg-white"
                    style={{ borderColor: theme.border }}
                  >
                    {dataset.properties.map((p) => (
                      <option key={p.property_id} value={p.property_id}>
                        {p.property_code} — {p.property_name} ({p.listing_status})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>Listing Status</label>
                  <select value={listingStatus} onChange={(e) => setListingStatus(e.target.value)} className="w-full px-2.5 py-2 border bg-white" style={{ borderColor: theme.border }}>
                    <option value="leased">leased</option>
                    <option value="for_lease">for_lease</option>
                    <option value="for_sale">for_sale</option>
                    <option value="under_development">under_development</option>
                    <option value="held">held</option>
                  </select>
                </div>
                <input
                  type="text"
                  placeholder={isId ? "Alasan perubahan listing..." : "Listing adjustment rationale..."}
                  value={listingRationale}
                  onChange={(e) => setListingRationale(e.target.value)}
                  className="w-full px-2.5 py-2 border bg-white"
                  style={{ borderColor: theme.border }}
                />
                <button
                  type="button"
                  disabled={!canManage || submitting}
                  onClick={() =>
                    void commitDecision(
                      {
                        decisionType: "real_estate_listing_status",
                        propertyId: listingPropId,
                        listingStatus,
                        rationale: listingRationale,
                      },
                      "Property listing status updated and logged."
                    )
                  }
                  className="w-full py-2.5 text-xs font-mono uppercase text-white disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: theme.wallDark }}
                >
                  {isId ? "Perbarui Status Listing" : "Update Property Listing Status"}
                </button>
              </div>
            </div>
          )}

          {/* B. DEVELOPMENT & INVESTMENT */}
          {tab === "development" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
              <div className="space-y-3 border p-4" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                <h3 className="font-serif text-base">
                  {isId ? "Alokasi Anggaran & Prioritas Proyek Pengembangan" : "Development Priority & Construction Budget Allocation"}
                </h3>
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>Development Project</label>
                  <select
                    value={devProjId}
                    onChange={(e) => {
                      const pid = Number(e.target.value);
                      setDevProjId(pid);
                      const found = dataset.projects.find((p) => p.project_id === pid);
                      if (found) {
                        setDevPriority(found.priority_level);
                        setDevBudget(String(found.construction_budget));
                      }
                    }}
                    className="w-full px-2.5 py-2 border bg-white"
                    style={{ borderColor: theme.border }}
                  >
                    {dataset.projects.map((p) => (
                      <option key={p.project_id} value={p.project_id}>
                        {p.project_code} — {p.project_name} ({p.construction_progress_pct.toFixed(1)}%)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>Priority Level</label>
                    <select value={devPriority} onChange={(e) => setDevPriority(e.target.value)} className="w-full px-2.5 py-2 border bg-white" style={{ borderColor: theme.border }}>
                      <option value="high">High (1.25× Build Pace)</option>
                      <option value="normal">Normal (1.00× Build Pace)</option>
                      <option value="low">Low (0.70× Build Pace)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>Construction Budget ($)</label>
                    <input type="number" min="50000" value={devBudget} onChange={(e) => setDevBudget(e.target.value)} className="w-full px-2.5 py-2 border bg-white font-mono" style={{ borderColor: theme.border }} />
                  </div>
                </div>
                <input
                  type="text"
                  placeholder={isId ? "Alasan alokasi proyek..." : "Development capital rationale..."}
                  value={devRationale}
                  onChange={(e) => setDevRationale(e.target.value)}
                  className="w-full px-2.5 py-2 border bg-white"
                  style={{ borderColor: theme.border }}
                />
                <button
                  type="button"
                  disabled={!canManage || submitting}
                  onClick={() =>
                    void commitDecision(
                      {
                        decisionType: "real_estate_project_priority",
                        projectId: devProjId,
                        priorityLevel: devPriority,
                        constructionBudget: Number(devBudget),
                        rationale: devRationale,
                      },
                      "Development priority & budget logged."
                    )
                  }
                  className="w-full py-2.5 text-xs font-mono uppercase text-white disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: theme.wallDark }}
                >
                  {isId ? "Simpan Kebijakan Pengembangan" : "Commit Development Allocation"}
                </button>
              </div>

              <div className="space-y-3 border p-4 flex flex-col justify-between" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                <div className="space-y-2">
                  <h3 className="font-serif text-base">
                    {isId ? "Akuisisi Lahan, Peluncuran Proyek & Pencairan CIP" : "Land Acquisitions & New Project Launches"}
                  </h3>
                  <p style={{ color: theme.muted }}>
                    {isId
                      ? "Akuisisi aset baru dari pasar dan peluncuran proyek konstruksi baru melibatkan pengeluaran kas investasi & underwriting Sterling & Vale Bank secara langsung di modul Operasional."
                      : "Purchasing market properties or breaking ground on new land parcels executes direct Balance Sheet capitalization and Sterling & Vale underwriting in the Operations hub."}
                  </p>
                </div>
                <Link
                  href={`/brands/${brand.slug}/ops`}
                  className="inline-flex items-center justify-center py-2.5 px-4 border bg-white font-mono uppercase hover:opacity-85"
                  style={{ borderColor: theme.border }}
                >
                  {isId ? "Buka Akuisisi & Proyek di Operasional →" : "Open Acquisitions & CIP Ops →"}
                </Link>
              </div>
            </div>
          )}

          {/* C. MAINTENANCE & OPERATIONS */}
          {tab === "maintenance" && (
            <div className="space-y-3 border p-4 text-xs" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
              <h3 className="font-serif text-base">
                {isId ? "Anggaran Perawatan, Fasilitas, Keamanan & Staf Properti" : "Maintenance, Facility Management, Security & Staffing Budgets"}
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>Daily Maint. ($)</label>
                  <input type="number" min="0" value={maintBudget} onChange={(e) => setMaintBudget(e.target.value)} className="w-full px-2.5 py-2 border bg-white font-mono" style={{ borderColor: theme.border }} />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>Daily Facility ($)</label>
                  <input type="number" min="0" value={facBudget} onChange={(e) => setFacBudget(e.target.value)} className="w-full px-2.5 py-2 border bg-white font-mono" style={{ borderColor: theme.border }} />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>Daily Security ($)</label>
                  <input type="number" min="0" value={secBudget} onChange={(e) => setSecBudget(e.target.value)} className="w-full px-2.5 py-2 border bg-white font-mono" style={{ borderColor: theme.border }} />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>Asset Staff</label>
                  <input type="number" min="1" max="30" value={staffCount} onChange={(e) => setStaffCount(e.target.value)} className="w-full px-2.5 py-2 border bg-white font-mono" style={{ borderColor: theme.border }} />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>HQ Overhead ($)</label>
                  <input type="number" min="20" value={hqOverhead} onChange={(e) => setHqOverhead(e.target.value)} className="w-full px-2.5 py-2 border bg-white font-mono" style={{ borderColor: theme.border }} />
                </div>
              </div>
              <input
                type="text"
                placeholder={isId ? "Alasan penyesuaian opex & perawatan..." : "Operating efficiency rationale..."}
                value={opsRationale}
                onChange={(e) => setOpsRationale(e.target.value)}
                className="w-full px-2.5 py-2 border bg-white"
                style={{ borderColor: theme.border }}
              />
              <button
                type="button"
                disabled={!canManage || submitting}
                onClick={() =>
                  void commitDecision(
                    {
                      decisionType: "real_estate_ops_budget",
                      title: `Asset Ops Allocation (Maint $${maintBudget}/d, Fac $${facBudget}/d, Sec $${secBudget}/d, Staff ${staffCount})`,
                      rationale: opsRationale || "Calibrated daily property maintenance, facility, security, and asset management budgets.",
                      daily_maintenance_budget: Number(maintBudget),
                      daily_facility_budget: Number(facBudget),
                      daily_security_budget: Number(secBudget),
                      staff_per_shift: Number(staffCount),
                      daily_rent_overhead: Number(hqOverhead),
                    },
                    isId ? "Anggaran perawatan & operasional gedung diperbarui." : "Maintenance & facility operating budgets updated."
                  )
                }
                className="px-6 py-2.5 text-xs font-mono uppercase text-white disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: theme.wallDark }}
              >
                {isId ? "Terapkan Anggaran Operasional" : "Apply Maintenance & Ops Budgets"}
              </button>
            </div>
          )}

          {/* D. FINANCING & CAPITAL ALLOCATION */}
          {tab === "financing" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
              <div className="space-y-3 border p-4" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                <h3 className="font-serif text-base">
                  {isId ? "Suntikan Modal Ekuitas Holding (Paid-In Equity)" : "Holding Paid-In Equity Injection"}
                </h3>
                <p style={{ color: theme.muted }}>
                  {isId
                    ? "Menambah kas perusahaan dan Ekuitas Disetor tanpa diakui sebagai pendapatan operasional."
                    : "Injects treasury cash and Paid-In Equity Capital directly onto the Balance Sheet without booking revenue."}
                </p>
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>Equity Injection Amount ($)</label>
                  <input type="number" min="10000" value={equityAmount} onChange={(e) => setEquityAmount(e.target.value)} className="w-full px-2.5 py-2 border bg-white font-mono" style={{ borderColor: theme.border }} />
                </div>
                <input
                  type="text"
                  placeholder={isId ? "Alasan alokasi modal ekuitas..." : "Capital allocation rationale..."}
                  value={equityRationale}
                  onChange={(e) => setEquityRationale(e.target.value)}
                  className="w-full px-2.5 py-2 border bg-white"
                  style={{ borderColor: theme.border }}
                />
                <button
                  type="button"
                  disabled={!canManage || submitting}
                  onClick={() =>
                    void commitDecision(
                      {
                        decisionType: "real_estate_equity_injection",
                        amount: Number(equityAmount),
                        rationale: equityRationale,
                      },
                      `Paid-in equity injection of ${fmtUsd(Number(equityAmount), 0)} reconciled.`
                    )
                  }
                  className="w-full py-2.5 text-xs font-mono uppercase text-white disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: theme.wallDark }}
                >
                  {isId ? "Eksekusi Suntikan Ekuitas" : "Commit Equity Capital Allocation"}
                </button>
              </div>

              <div className="space-y-3 border p-4" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                <h3 className="font-serif text-base">
                  {isId ? "Fasilitas Utang CRE Sterling & Vale Bank" : "Sterling & Vale CRE Debt Facility"}
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>Property Collateral</label>
                    <select value={creLoanPropId} onChange={(e) => setCreLoanPropId(Number(e.target.value))} className="w-full px-2 py-2 border bg-white" style={{ borderColor: theme.border }}>
                      {dataset.properties.map((p) => (
                        <option key={p.property_id} value={p.property_id}>
                          {p.property_code} — {p.property_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>Facility Type</label>
                    <select value={creFacilityType} onChange={(e) => setCreFacilityType(e.target.value)} className="w-full px-2 py-2 border bg-white" style={{ borderColor: theme.border }}>
                      <option value="commercial_mortgage">Commercial Mortgage</option>
                      <option value="construction_loan">Construction Loan</option>
                      <option value="refinancing">Refinancing</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>Principal ($)</label>
                  <input type="number" min="10000" value={creLoanAmount} onChange={(e) => setCreLoanAmount(e.target.value)} className="w-full px-2.5 py-2 border bg-white font-mono" style={{ borderColor: theme.border }} />
                </div>
                <button
                  type="button"
                  disabled={!canManage || submitting}
                  onClick={() =>
                    void commitPropertyAction(
                      {
                        action: "request_cre_financing",
                        propertyId: creLoanPropId,
                        facilityType: creFacilityType,
                        loanAmount: Number(creLoanAmount),
                      },
                      `Sterling & Vale underwrote & disbursed ${fmtUsd(Number(creLoanAmount), 0)}.`
                    )
                  }
                  className="w-full py-2.5 text-xs font-mono uppercase text-white disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: theme.wallDark }}
                >
                  {isId ? "Ajukan Kredit CRE Bank" : "Draw CRE Financing (Bank Underwritten)"}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Causal Disclosure */}
        <div
          className="flex items-start gap-2.5 px-4 py-3 border bg-white text-xs"
          style={{ borderColor: theme.border, color: theme.muted }}
        >
          <Info className="w-4 h-4 shrink-0 mt-0.5" style={{ color: theme.accent }} />
          <div>
            <span className="font-semibold" style={{ color: theme.ink }}>
              {t.decisions.attributionNoteTitle}
            </span>{" "}
            {isId
              ? "Perbandingan rata-rata 7 hari Sebelum vs. Sesudah menampilkan perubahan operasional aktual yang teramati. Kenaikan atau penurunan metrik setelah keputusan tidak otomatis membuktikan hubungan kausal tunggal apabila terdapat kontrak kedaluwarsa, pencairan konstruksi, atau faktor makro bersamaan."
              : "The 7-day Before vs. After log reports observed operational averages across periods. Observed post-intervention deltas do not claim isolated causal proof when concurrent lease expirations, CIP handovers, or bank rate cycles occur."}
          </div>
        </div>

        {/* Decision Audit Log & 7-Day Before / After Table */}
        <section className="bg-white border p-5 space-y-3" style={{ borderColor: theme.border }}>
          <div>
            <h2 className="font-serif text-xl">{t.decisions.auditLogHeading}</h2>
            <p className="text-xs" style={{ color: theme.muted }}>
              {t.decisions.auditLogSubtitle}
            </p>
          </div>

          {decisions.length === 0 ? (
            <p className="text-xs py-6 text-center" style={{ color: theme.muted }}>
              {t.decisions.emptyDecisions}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2 pr-2">{t.decisions.colDay}</th>
                    <th className="py-2 px-2">{t.decisions.colDecisionRationale}</th>
                    <th className="py-2 px-2 text-center">{t.decisions.colWindow}</th>
                    <th className="py-2 px-2 text-right">Occ %</th>
                    <th className="py-2 px-2 text-right">{isId ? "Sewa/Hr" : "Rental/Day"}</th>
                    <th className="py-2 px-2 text-right">OpEx/Day</th>
                    <th className="py-2 px-2 text-right">NOI/Day</th>
                    <th className="py-2 px-2 text-right">OCF/Day</th>
                    <th className="py-2 pl-2 text-right">{t.decisions.colNetProfitDay}</th>
                  </tr>
                </thead>
                <tbody>
                  {decisions.map((d) => {
                    const sm = d.sector_metrics;
                    return (
                      <tr key={d.id} className="border-b align-top" style={{ borderColor: theme.border }}>
                        <td className="py-2.5 pr-2 font-mono">D{d.sim_day}</td>
                        <td className="py-2.5 px-2 max-w-md">
                          <div className="font-medium">{d.title}</div>
                          <div className="text-[11px]" style={{ color: theme.muted }}>{d.description}</div>
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono text-[11px]">
                          <div>{t.decisions.beforeLabel}: {d.before_days}d</div>
                          <div>{t.decisions.afterLabel}: {d.after_days}d</div>
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          <div>{fmtPct(sm.before_avg_occupancy_pct ?? 0, 1)}</div>
                          <div style={{ color: theme.accent }}>{d.after_days > 0 ? fmtPct(sm.after_avg_occupancy_pct ?? 0, 1) : "—"}</div>
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          <div>{fmtUsd(sm.before_avg_rental_rev ?? d.before_avg_rev, 0)}</div>
                          <div style={{ color: theme.accent }}>{d.after_days > 0 ? fmtUsd(sm.after_avg_rental_rev ?? d.after_avg_rev, 0) : "—"}</div>
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          <div>{fmtUsd(sm.before_avg_prop_opex ?? 0, 0)}</div>
                          <div style={{ color: theme.accent }}>{d.after_days > 0 ? fmtUsd(sm.after_avg_prop_opex ?? 0, 0) : "—"}</div>
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold">
                          <div>{fmtUsd(sm.before_avg_noi ?? 0, 0)}</div>
                          <div style={{ color: theme.accent }}>{d.after_days > 0 ? fmtUsd(sm.after_avg_noi ?? 0, 0) : "—"}</div>
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          <div>{fmtUsd(sm.before_avg_ocf ?? 0, 0)}</div>
                          <div style={{ color: theme.accent }}>{d.after_days > 0 ? fmtUsd(sm.after_avg_ocf ?? 0, 0) : "—"}</div>
                        </td>
                        <td className="py-2.5 pl-2 text-right font-mono tabular-nums font-semibold">
                          <div>{fmtUsd(d.before_avg_profit, 0)}</div>
                          <div style={{ color: theme.accent }}>{d.after_days > 0 ? fmtUsd(d.after_avg_profit, 0) : "—"}</div>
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
