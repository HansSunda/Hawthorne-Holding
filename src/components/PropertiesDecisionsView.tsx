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
import type { PropertyOpsDataset } from "@/lib/propertiesQueries";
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
  dataset: PropertyOpsDataset;
}

type DecisionTab = "pricing" | "acquisitions" | "development" | "maintenance";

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

  // Category A: Pricing, Leasing & Lease Terms
  const [rentMult, setRentMult] = useState(String(params.rent_rate_multiplier ?? 1.0));
  const [saleMult, setSaleMult] = useState(String(params.sale_price_multiplier ?? 1.0));
  const [incentivePct, setIncentivePct] = useState(String(params.lease_incentive_pct ?? 0));
  const [occStrategy, setOccStrategy] = useState(params.occupancy_strategy ?? "balanced");
  const [pricingRationale, setPricingRationale] = useState("");

  const activeLeases = dataset.leases.filter((l) => l.status !== "terminated");
  const [leaseId, setLeaseId] = useState<number>(activeLeases[0]?.id ?? 0);
  const selectedLease = activeLeases.find((l) => l.id === leaseId) ?? activeLeases[0];
  const [leaseRent, setLeaseRent] = useState(String(selectedLease?.monthly_rent ?? 2500));
  const [leaseSvc, setLeaseSvc] = useState(String(selectedLease?.monthly_service_charge ?? 220));
  const [leaseDur, setLeaseDur] = useState(String(selectedLease?.duration_months ?? 12));
  const [leaseRationale, setLeaseRationale] = useState("");

  // Category B: Acquisitions, Disposals & Listing Status
  const availMarket = dataset.marketListings.filter((m) => m.is_available);
  const [acqListingId, setAcqListingId] = useState<number>(availMarket[0]?.id ?? 0);
  const [acqLtvPct, setAcqLtvPct] = useState("50");

  const vacantAssets = dataset.properties.filter((p) => p.status === "active" && p.occupied_units === 0);
  const [sellPropId, setSellPropId] = useState<number>(vacantAssets[0]?.property_id ?? 0);
  const [sellBuyer, setSellBuyer] = useState("Pacific Institutional REIT");
  const [sellPrice, setSellPrice] = useState("");
  const [sellRationale, setSellRationale] = useState("");

  const [listingPropId, setListingPropId] = useState<number>(dataset.properties[0]?.property_id ?? 0);
  const [listingStatus, setListingStatus] = useState<string>(dataset.properties[0]?.listing_status ?? "leased");
  const [listingRationale, setListingRationale] = useState("");

  // Category C: Development Approval, Budgets & CapEx Renovations
  const [devProjId, setDevProjId] = useState<number>(dataset.projects[0]?.project_id ?? 0);
  const selectedProj = dataset.projects.find((p) => p.project_id === devProjId) ?? dataset.projects[0];
  const [devPriority, setDevPriority] = useState<string>(selectedProj?.priority_level ?? "normal");
  const [devBudget, setDevBudget] = useState<string>(
    selectedProj ? String(selectedProj.construction_budget) : "500000"
  );
  const [devRationale, setDevRationale] = useState("");

  const [capexPropId, setCapexPropId] = useState<number>(dataset.properties[0]?.property_id ?? 0);
  const [capexScope, setCapexScope] = useState("Lobby & ESG HVAC Modernization CapEx");
  const [capexCost, setCapexCost] = useState("25000");
  const [capexVendor, setCapexVendor] = useState("Cascade Structural CapEx Ltd.");

  // Category D: Maintenance Budgets, Staffing & Financing
  const [maintBudget, setMaintBudget] = useState(String(params.daily_maintenance_budget ?? 450));
  const [facBudget, setFacBudget] = useState(String(params.daily_facility_budget ?? 320));
  const [secBudget, setSecBudget] = useState(String(params.daily_security_budget ?? 220));
  const [staffCount, setStaffCount] = useState(String(params.staff_per_shift ?? 8));
  const [hqOverhead, setHqOverhead] = useState(String(params.daily_rent_overhead ?? 380));
  const [opsRationale, setOpsRationale] = useState("");

  const [equityAmount, setEquityAmount] = useState("150000");
  const [equityRationale, setEquityRationale] = useState("");
  const [creLoanPropId, setCreLoanPropId] = useState<number>(dataset.properties[0]?.property_id ?? 0);
  const [creFacilityType, setCreFacilityType] = useState("commercial_mortgage");
  const [creLoanAmount, setCreLoanAmount] = useState("250000");

  async function handleAdvance(requestedDays: number) {
    if (!canManage || advancing) return;
    const totalDays = Math.max(1, Math.min(365, Math.floor(Number(requestedDays) || 1)));
    const CHUNK_SIZE = 3;
    setAdvancing(true);
    setFeedback(null);

    let remaining = totalDays;
    let completed = 0;
    let lastToDay = 0;

    type AdvanceResp = { error?: string; result?: { toDay: number } };
    const runChunk = async (chunk: number) => {
      const res = await fetch("/api/ops/sim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "advance", days: chunk }),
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
              `HTTP ${res.status}: ${raw.replace(/<[^>]+>/g, " ").trim().slice(0, 120) || "Failed to advance simulation."}`,
          });
          if (completed > 0) router.refresh();
          return;
        }
        lastToDay = data.result.toDay;
        completed += chunk;
        remaining -= chunk;
      }
      setFeedback({
        type: "ok",
        text: isId
          ? `Simulasi dimajukan ke Hari ${lastToDay}. Ukur pergeseran NOI & okupansi pada Log Audit di bawah.`
          : `Simulation advanced to Day ${lastToDay}. Inspect 7-day NOI & occupancy shifts in the Audit Log below.`,
      });
      router.refresh();
    } catch {
      setFeedback({ type: "err", text: t.common.networkError });
      if (completed > 0) router.refresh();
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
      label: isId ? "A. HARGA SEWA & KONTRAK TENANT" : "A. PRICING & LEASE TERMS",
    },
    {
      key: "acquisitions",
      label: isId ? "B. AKUISISI & PELEPASAN ASET" : "B. ACQUISITIONS & DISPOSALS",
    },
    {
      key: "development",
      label: isId ? "C. PROYEK CIP & RENOVASI CAPEX" : "C. DEVELOPMENT & CAPEX",
    },
    {
      key: "maintenance",
      label: isId ? "D. PERAWATAN & PEMBIAYAAN" : "D. MAINTENANCE & FINANCING",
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
                {isId ? "Hari" : "Day"} {clock?.current_sim_day ?? brand.current_sim_day} ({fmtDate(clock?.sim_date ?? "2026-01-01")})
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

          {/* A. PRICING & TENANT LEASE TERMS */}
          {tab === "pricing" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
              <div className="space-y-3 border p-4" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                <h3 className="font-serif text-base">
                  {isId ? "1. Kebijakan Tarif Sewa, Harga Jual & Insentif" : "1. Rental Rate, Sale Pricing & Occupancy Strategy"}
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
                  {isId ? "2. Ubah Ketentuan Kontrak Sewa Tenant" : "2. Renegotiate Tenant Lease Terms"}
                </h3>
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                    {isId ? "Kontrak Sewa Aktif" : "Active Lease Contract"}
                  </label>
                  <select
                    value={leaseId}
                    onChange={(e) => {
                      const id = Number(e.target.value);
                      setLeaseId(id);
                      const found = activeLeases.find((l) => l.id === id);
                      if (found) {
                        setLeaseRent(String(found.monthly_rent));
                        setLeaseSvc(String(found.monthly_service_charge));
                        setLeaseDur(String(found.duration_months));
                      }
                    }}
                    className="w-full px-2.5 py-2 border bg-white"
                    style={{ borderColor: theme.border }}
                  >
                    {activeLeases.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.lease_code} · {l.tenant_name} ({fmtUsd(l.monthly_rent, 0)}/mo)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                      {isId ? "Sewa / Bln ($)" : "Rent / Mo ($)"}
                    </label>
                    <input type="number" value={leaseRent} onChange={(e) => setLeaseRent(e.target.value)} className="w-full px-2 py-2 border bg-white font-mono" style={{ borderColor: theme.border }} />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                      {isId ? "Service ($)" : "Service ($)"}
                    </label>
                    <input type="number" value={leaseSvc} onChange={(e) => setLeaseSvc(e.target.value)} className="w-full px-2 py-2 border bg-white font-mono" style={{ borderColor: theme.border }} />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                      {isId ? "Durasi (Bln)" : "Term (Mo)"}
                    </label>
                    <input type="number" value={leaseDur} onChange={(e) => setLeaseDur(e.target.value)} className="w-full px-2 py-2 border bg-white font-mono" style={{ borderColor: theme.border }} />
                  </div>
                </div>
                <input
                  type="text"
                  placeholder={isId ? "Alasan penyesuaian kontrak tenant..." : "Lease renegotiation rationale..."}
                  value={leaseRationale}
                  onChange={(e) => setLeaseRationale(e.target.value)}
                  className="w-full px-2.5 py-2 border bg-white"
                  style={{ borderColor: theme.border }}
                />
                <button
                  type="button"
                  disabled={!canManage || submitting}
                  onClick={() =>
                    void commitPropertyAction(
                      {
                        action: "update_lease_terms",
                        leaseId,
                        monthlyRent: Number(leaseRent),
                        monthlyServiceCharge: Number(leaseSvc),
                        durationMonths: Number(leaseDur),
                        rationale: leaseRationale || "Tenant lease commercial terms updated.",
                      },
                      isId ? "Ketentuan kontrak sewa berhasil diperbarui & dicatat." : "Tenant lease terms updated and logged."
                    )
                  }
                  className="w-full py-2.5 text-xs font-mono uppercase text-white disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: "#B08D57" }}
                >
                  {isId ? "Simpan Ketentuan Sewa Tenant" : "Update Tenant Lease Terms"}
                </button>
              </div>
            </div>
          )}

          {/* B. ACQUISITIONS, DISPOSALS & LISTING */}
          {tab === "acquisitions" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
              <div className="space-y-3 border p-4" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                <h3 className="font-serif text-base">
                  {isId ? "3. Akuisisi Properti Pasar" : "3. Acquire Market Property"}
                </h3>
                {availMarket.length === 0 ? (
                  <p style={{ color: theme.muted }}>{isId ? "Seluruh daftar pasar telah diakuisisi." : "All market listings acquired."}</p>
                ) : (
                  <>
                    <select value={acqListingId} onChange={(e) => setAcqListingId(Number(e.target.value))} className="w-full px-2.5 py-2 border bg-white" style={{ borderColor: theme.border }}>
                      {availMarket.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.listing_code} — {m.property_name} ({fmtUsd(m.asking_price, 0)})
                        </option>
                      ))}
                    </select>
                    <select value={acqLtvPct} onChange={(e) => setAcqLtvPct(e.target.value)} className="w-full px-2.5 py-2 border bg-white font-mono" style={{ borderColor: theme.border }}>
                      <option value="0">0% Loan (All Cash)</option>
                      <option value="50">50% Sterling & Vale LTV</option>
                      <option value="65">65% Sterling & Vale LTV</option>
                    </select>
                    <button
                      type="button"
                      disabled={!canManage || submitting}
                      onClick={() => {
                        const m = availMarket.find((x) => x.id === acqListingId) ?? availMarket[0];
                        const loanAmt = m ? Math.round((m.asking_price * Number(acqLtvPct)) / 100) : 0;
                        void commitPropertyAction(
                          { action: "acquire_property", listingId: acqListingId, loanAmount: loanAmt },
                          isId ? "Akuisisi properti berhasil dibukukan ke neraca." : "Property acquisition completed and capitalized."
                        );
                      }}
                      className="w-full py-2.5 font-mono uppercase text-white disabled:opacity-50 cursor-pointer"
                      style={{ backgroundColor: theme.wallDark }}
                    >
                      {isId ? "Eksekusi Akuisisi Properti" : "Acquire Selected Property"}
                    </button>
                  </>
                )}
              </div>

              <div className="space-y-3 border p-4" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                <h3 className="font-serif text-base">
                  {isId ? "4. Jual Properti Dimiliki (Kosong)" : "4. Sell Owned Property (Vacant)"}
                </h3>
                {vacantAssets.length === 0 ? (
                  <p style={{ color: theme.muted }}>
                    {isId
                      ? "Belum ada aset aktif yang 100% kosong. Kosongkan unit sewa & lunasi utang terkait di Operasional sebelum menjual aset."
                      : "No 100% vacant unencumbered asset ready for disposal. End active leases in Operations first."}
                  </p>
                ) : (
                  <>
                    <select value={sellPropId} onChange={(e) => setSellPropId(Number(e.target.value))} className="w-full px-2.5 py-2 border bg-white" style={{ borderColor: theme.border }}>
                      {vacantAssets.map((p) => (
                        <option key={p.property_id} value={p.property_id}>
                          {p.property_code} — {p.property_name} ({fmtUsd(p.current_book_value, 0)})
                        </option>
                      ))}
                    </select>
                    <input type="text" value={sellBuyer} onChange={(e) => setSellBuyer(e.target.value)} placeholder={isId ? "Pembeli..." : "Buyer..."} className="w-full px-2.5 py-1.5 border bg-white" style={{ borderColor: theme.border }} />
                    <input type="number" value={sellPrice} onChange={(e) => setSellPrice(e.target.value)} placeholder={isId ? "Harga jual (opsional)" : "Sale price (optional)"} className="w-full px-2.5 py-1.5 border bg-white font-mono" style={{ borderColor: theme.border }} />
                    <input type="text" value={sellRationale} onChange={(e) => setSellRationale(e.target.value)} placeholder={isId ? "Alasan divestasi..." : "Disposal rationale..."} className="w-full px-2.5 py-1.5 border bg-white" style={{ borderColor: theme.border }} />
                    <button
                      type="button"
                      disabled={!canManage || submitting}
                      onClick={() =>
                        void commitPropertyAction(
                          {
                            action: "sell_owned_property",
                            propertyId: sellPropId,
                            buyerName: sellBuyer,
                            salePrice: sellPrice ? Number(sellPrice) : undefined,
                            rationale: sellRationale || "Strategic portfolio disposal",
                          },
                          isId ? "Aset properti terjual & laba/rugi pelepasan dibukukan." : "Owned property divested and logged cleanly."
                        )
                      }
                      className="w-full py-2.5 font-mono uppercase text-white disabled:opacity-50 cursor-pointer"
                      style={{ backgroundColor: "#B08D57" }}
                    >
                      {isId ? "Eksekusi Penjualan Properti" : "Sell Owned Property"}
                    </button>
                  </>
                )}
              </div>

              <div className="space-y-3 border p-4" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                <h3 className="font-serif text-base">
                  {isId ? "Status Pemasaran Properti" : "Property Market Listing Status"}
                </h3>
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
                <select value={listingStatus} onChange={(e) => setListingStatus(e.target.value)} className="w-full px-2.5 py-2 border bg-white" style={{ borderColor: theme.border }}>
                  <option value="leased">leased</option>
                  <option value="for_lease">for_lease</option>
                  <option value="for_sale">for_sale</option>
                  <option value="under_development">under_development</option>
                  <option value="held">held</option>
                </select>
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
                      isId ? "Status pemasaran properti diperbarui." : "Property listing status updated and logged."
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

          {/* C. DEVELOPMENT PROJECTS & RENOVATIONS / CAPEX */}
          {tab === "development" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
              <div className="space-y-3 border p-4" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                <h3 className="font-serif text-base">
                  {isId ? "5. Setujui Proyek & Alokasikan Anggaran Konstruksi" : "5. Approve Development Projects & Construction Budgets"}
                </h3>
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                    {isId ? "Proyek Pengembangan" : "Development Project"}
                  </label>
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
                        {p.project_code} — {p.project_name} ({p.status}, {p.construction_progress_pct.toFixed(1)}%)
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
                  placeholder={isId ? "Alasan alokasi & persetujuan proyek..." : "Development capital rationale..."}
                  value={devRationale}
                  onChange={(e) => setDevRationale(e.target.value)}
                  className="w-full px-2.5 py-2 border bg-white"
                  style={{ borderColor: theme.border }}
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!canManage || submitting}
                    onClick={() =>
                      void commitPropertyAction(
                        {
                          action: "approve_development_project",
                          projectId: devProjId,
                          priorityLevel: devPriority,
                          constructionBudget: Number(devBudget),
                          rationale: devRationale || "Executive project approval & construction budget",
                        },
                        isId ? "Proyek disetujui & anggaran konstruksi dialokasikan." : "Development project approved & budget committed."
                      )
                    }
                    className="py-2.5 text-xs font-mono uppercase text-white disabled:opacity-50 cursor-pointer"
                    style={{ backgroundColor: theme.wallDark }}
                  >
                    {isId ? "Setujui & Alokasikan" : "Approve & Allocate"}
                  </button>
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
                        "Development priority & budget decision logged."
                      )
                    }
                    className="py-2.5 border bg-white text-xs font-mono uppercase disabled:opacity-50 cursor-pointer"
                    style={{ borderColor: theme.border }}
                  >
                    {isId ? "Catat ke Audit Log" : "Log Causal Decision"}
                  </button>
                </div>
              </div>

              <div className="space-y-3 border p-4" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                <h3 className="font-serif text-base">
                  {isId ? "6. Setujui Renovasi & CapEx Properti" : "6. Approve Property Renovations & Capital Expenditure"}
                </h3>
                <p style={{ color: theme.muted }}>
                  {isId
                    ? "Meningkatkan nilai buku bangunan (1500 Fixed Assets) dan menurunkan kas tanpa membebani laba operasional hari berjalan."
                    : "Capitalizes renovation investments onto Building Cost Basis (1500 Fixed Assets) cleanly via balanced double-entry ledger."}
                </p>
                <select value={capexPropId} onChange={(e) => setCapexPropId(Number(e.target.value))} className="w-full px-2.5 py-2 border bg-white" style={{ borderColor: theme.border }}>
                  {dataset.properties.filter((p) => p.status === "active").map((p) => (
                    <option key={p.property_id} value={p.property_id}>
                      {p.property_code} — {p.property_name}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" value={capexScope} onChange={(e) => setCapexScope(e.target.value)} placeholder={isId ? "Lingkup renovasi..." : "Renovation scope..."} className="px-2.5 py-2 border bg-white" style={{ borderColor: theme.border }} />
                  <input type="number" min="1000" value={capexCost} onChange={(e) => setCapexCost(e.target.value)} className="px-2.5 py-2 border bg-white font-mono" style={{ borderColor: theme.border }} />
                </div>
                <input type="text" value={capexVendor} onChange={(e) => setCapexVendor(e.target.value)} placeholder="Contractor / Vendor" className="w-full px-2.5 py-2 border bg-white" style={{ borderColor: theme.border }} />
                <button
                  type="button"
                  disabled={!canManage || submitting}
                  onClick={() =>
                    void commitPropertyAction(
                      {
                        action: "log_maintenance",
                        propertyId: capexPropId,
                        maintenanceType: capexScope,
                        category: "capital_improvement",
                        vendorName: capexVendor,
                        cost: Number(capexCost),
                        notes: "Executive CapEx renovation approval",
                      },
                      isId ? "Renovasi CapEx dikapitalisasi ke nilai aset properti." : "Renovation CapEx approved & capitalized to property book value."
                    )
                  }
                  className="w-full py-2.5 text-xs font-mono uppercase text-white disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: "#B08D57" }}
                >
                  {isId ? "Setujui Renovasi & Kapitalisasi CapEx" : "Approve Renovation & Capitalize CapEx"}
                </button>
              </div>
            </div>
          )}

          {/* D. MAINTENANCE BUDGETS & FINANCING */}
          {tab === "maintenance" && (
            <div className="space-y-4 text-xs">
              <div className="space-y-3 border p-4" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                <h3 className="font-serif text-base">
                  {isId ? "7. Anggaran Perawatan, Fasilitas, Keamanan & Staf Properti" : "7. Maintenance, Facility Management, Security & Staffing Budgets"}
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
                  {isId ? "Terapkan Anggaran Perawatan & Staf" : "Apply Maintenance & Ops Budgets"}
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-3 border p-4" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}>
                  <h3 className="font-serif text-base">
                    {isId ? "8a. Suntikan Modal Ekuitas Holding" : "8a. Holding Paid-In Equity Injection"}
                  </h3>
                  <input type="number" min="10000" value={equityAmount} onChange={(e) => setEquityAmount(e.target.value)} className="w-full px-2.5 py-2 border bg-white font-mono" style={{ borderColor: theme.border }} />
                  <input type="text" placeholder={isId ? "Alasan alokasi modal ekuitas..." : "Capital allocation rationale..."} value={equityRationale} onChange={(e) => setEquityRationale(e.target.value)} className="w-full px-2.5 py-2 border bg-white" style={{ borderColor: theme.border }} />
                  <button
                    type="button"
                    disabled={!canManage || submitting}
                    onClick={() =>
                      void commitDecision(
                        { decisionType: "real_estate_equity_injection", amount: Number(equityAmount), rationale: equityRationale },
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
                    {isId ? "8b. Fasilitas Utang CRE Sterling & Vale Bank" : "8b. Sterling & Vale CRE Debt Facility"}
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    <select value={creLoanPropId} onChange={(e) => setCreLoanPropId(Number(e.target.value))} className="w-full px-2 py-2 border bg-white" style={{ borderColor: theme.border }}>
                      {dataset.properties.map((p) => (
                        <option key={p.property_id} value={p.property_id}>
                          {p.property_code} — {p.property_name}
                        </option>
                      ))}
                    </select>
                    <select value={creFacilityType} onChange={(e) => setCreFacilityType(e.target.value)} className="w-full px-2 py-2 border bg-white" style={{ borderColor: theme.border }}>
                      <option value="commercial_mortgage">Commercial Mortgage</option>
                      <option value="construction_loan">Construction Loan</option>
                      <option value="refinancing">Refinancing</option>
                    </select>
                  </div>
                  <input type="number" min="10000" value={creLoanAmount} onChange={(e) => setCreLoanAmount(e.target.value)} className="w-full px-2.5 py-2 border bg-white font-mono" style={{ borderColor: theme.border }} />
                  <button
                    type="button"
                    disabled={!canManage || submitting}
                    onClick={() =>
                      void commitPropertyAction(
                        { action: "request_cre_financing", propertyId: creLoanPropId, facilityType: creFacilityType, loanAmount: Number(creLoanAmount) },
                        `Sterling & Vale underwrote & disbursed ${fmtUsd(Number(creLoanAmount), 0)}.`
                      )
                    }
                    className="w-full py-2.5 text-xs font-mono uppercase text-white disabled:opacity-50 cursor-pointer"
                    style={{ backgroundColor: "#B08D57" }}
                  >
                    {isId ? "Ajukan Kredit CRE Bank" : "Draw CRE Financing (Bank Underwritten)"}
                  </button>
                </div>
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
