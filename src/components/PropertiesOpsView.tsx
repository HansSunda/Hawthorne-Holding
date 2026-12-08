"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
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

type OpsTab = "maintenance" | "acquisitions" | "leasing" | "development" | "sales";

export function PropertiesOpsView({
  user,
  brand,
  clock,
  theme,
  isReconciled,
  dataset,
}: PropertiesOpsViewProps) {
  const router = useRouter();
  const { locale, fmtUsd, fmtPct, fmtDate } = useI18n();
  const isId = locale === "id";
  const canManage = user?.role === "manager" || user?.role === "admin";

  const [activeTab, setActiveTab] = useState<OpsTab>("maintenance");
  const [advancing, setAdvancing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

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

  // Maintenance Form State
  const [maintPropId, setMaintPropId] = useState<number>(properties[0]?.property_id ?? 0);
  const [maintType, setMaintType] = useState("HVAC Chiller & Air Handler Preventive");
  const [maintCategory, setMaintCategory] = useState("preventive");
  const [maintVendor, setMaintVendor] = useState("Cascade Mechanical Services");
  const [maintCost, setMaintCost] = useState("1250");
  const [maintNotes, setMaintNotes] = useState("");

  // Acquisition Loan Map
  const [acqLoanPct, setAcqLoanPct] = useState<Record<number, number>>({});

  // New CRE Financing Form
  const [creFacilityType, setCreFacilityType] = useState("commercial_mortgage");
  const [crePropId, setCrePropId] = useState<number>(properties[0]?.property_id ?? 0);
  const [creAmount, setCreAmount] = useState("350000");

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

  // Create Dev Project Form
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

  // Draw Form per project
  const [drawAmounts, setDrawAmounts] = useState<Record<number, string>>({});

  // Unit Sale Form
  const sellableProjects = projects.filter(
    (p) => p.unsold_units > 0 && (p.construction_progress_pct >= 70 || p.status === "completed" || p.status === "launched")
  );
  const [saleProjId, setSaleProjId] = useState<number>(sellableProjects[0]?.project_id ?? projects[0]?.project_id ?? 0);
  const [saleBuyer, setSaleBuyer] = useState("Hawthorne Urban Family Trust");
  const [salePriceInput, setSalePriceInput] = useState("");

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
      const data = (await res.json()) as { error?: string; toDay?: number; maxAbsDrift?: number };
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error ?? "Simulation advance failed." });
      } else {
        setFeedback({
          type: "ok",
          text: isId
            ? `Simulasi dimajukan ke Hari ${data.toDay} (Max Drift: ${(data.maxAbsDrift ?? 0).toFixed(4)}).`
            : `Simulation advanced to Day ${data.toDay} (Max Drift: ${(data.maxAbsDrift ?? 0).toFixed(4)}).`,
        });
        router.refresh();
      }
    } catch {
      setFeedback({ type: "err", text: "Network error advancing simulation." });
    } finally {
      setAdvancing(false);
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
        router.refresh();
      }
    } catch {
      setFeedback({ type: "err", text: "Network error executing action." });
    } finally {
      setSubmitting(false);
    }
  }

  const tabs: Array<{ key: OpsTab; label: string; icon: React.ReactNode }> = [
    {
      key: "maintenance",
      label: isId ? "Operasional & Perawatan" : "Operations & Maintenance",
      icon: <Wrench className="w-3.5 h-3.5" />,
    },
    {
      key: "acquisitions",
      label: isId ? "Akuisisi & Kredit CRE" : "Acquisitions & CRE Debt",
      icon: <Landmark className="w-3.5 h-3.5" />,
    },
    {
      key: "leasing",
      label: isId ? "Tenant & Kontrak Sewa" : "Tenants & Leasing",
      icon: <Users className="w-3.5 h-3.5" />,
    },
    {
      key: "development",
      label: isId ? "Konstruksi & Proyek" : "Construction & Projects",
      icon: <Hammer className="w-3.5 h-3.5" />,
    },
    {
      key: "sales",
      label: isId ? "Penjualan Unit Properti" : "Property Unit Sales",
      icon: <Tag className="w-3.5 h-3.5" />,
    },
  ];

  const currentCash = balanceSheet?.cash_balance ?? brand.cash_balance;
  const totalArrears = leases.reduce((s, l) => s + l.arrears_balance, 0);
  const totalDebt = balanceSheet?.total_debt ?? 0;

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
                {isId ? "Hari" : "Day"} {clock?.current_sim_day ?? brand.current_sim_day} ({fmtDate(clock?.sim_date ?? "2027-01-02")})
              </span>
            </div>
            <h1 className="font-serif text-3xl tracking-tight">
              {brand.brand_name} — {isId ? "Pusat Operasional" : "Operations Dashboard"}
            </h1>
            <p className="text-sm" style={{ color: theme.muted }}>
              {isId
                ? "Kelola perawatan gedung, akuisisi properti baru, sewa tenant & Cairn Courier, progres proyek CIP, penjualan unit, serta kredit CRE Sterling & Vale."
                : "Execute asset maintenance, market acquisitions, tenant & Cairn Courier leases, CIP construction draws, unit sales, and Sterling & Vale CRE facilities."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <AdvanceDaysControl
              disabled={!canManage}
              advancing={advancing}
              onAdvance={handleAdvance}
              inkColor={theme.ink}
              borderColor={theme.border}
              mutedColor={theme.muted}
            />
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
              {isId ? "Sewa Aktif" : "Active Leases"}
            </div>
            <div className="mt-1 font-serif text-xl tabular-nums">
              {leases.filter((l) => l.status === "active" || l.status === "expiring_soon").length}
            </div>
          </div>
          <div className="bg-white border p-3.5" style={{ borderColor: theme.border }}>
            <div className="text-[10px] font-mono uppercase" style={{ color: theme.muted }}>
              {isId ? "Tunggakan Sewa (AR)" : "Rental Arrears (AR)"}
            </div>
            <div className="mt-1 font-serif text-xl tabular-nums text-amber-800">{fmtUsd(totalArrears, 2)}</div>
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
            <div className={`mt-1 font-mono text-sm font-semibold ${isReconciled ? "text-emerald-700" : "text-red-700"}`}>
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

        {/* TAB 1: MAINTENANCE & FACILITY OPERATIONS */}
        {activeTab === "maintenance" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
              <h2 className="font-serif text-lg">
                {isId ? "Catat Aktivitas Perawatan Aset" : "Record Asset Maintenance"}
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
                      <option value="capital_improvement">CapEx Improvement (Asset)</option>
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
              <h2 className="font-serif text-lg">
                {isId ? "Log Perawatan & Biaya Fasilitas" : "Property Maintenance & Facility Log"}
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                      <th className="py-2 pr-2">Day</th>
                      <th className="py-2 px-2">Property</th>
                      <th className="py-2 px-2">Activity & Vendor</th>
                      <th className="py-2 px-2">Category</th>
                      <th className="py-2 pl-2 text-right">Cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {maintenanceLogs.slice(0, 20).map((m) => (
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
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ACQUISITIONS & STERLING & VALE CRE FINANCING */}
        {activeTab === "acquisitions" && (
          <div className="space-y-5">
            <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-lg">
                  {isId ? "Akuisisi Properti dari Pasar (Tunai atau Kredit Sterling & Vale)" : "Market Property Acquisitions (Cash or Sterling & Vale CRE Financing)"}
                </h2>
                <span className="text-[11px] font-mono" style={{ color: theme.muted }}>
                  {isId ? "Maks LTV 75% · Min DSCR 1.20×" : "Max LTV 75% · Min DSCR 1.20×"}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                      <th className="py-2 pr-2">Listing</th>
                      <th className="py-2 px-2">Div / Units</th>
                      <th className="py-2 px-2 text-right">Asking Price</th>
                      <th className="py-2 px-2 text-right">Est. Cap Rate</th>
                      <th className="py-2 px-2 text-right">Sterling & Vale Loan %</th>
                      <th className="py-2 pl-2 text-right">Execute</th>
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
                              <span className="text-[11px] font-mono text-emerald-700">ACQUIRED</span>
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
                      Facility Type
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
                      Collateral Property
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
                      Requested Principal ($)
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
                            Pay $25k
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
                          <th className="py-1.5 px-2">Day</th>
                          <th className="py-1.5 px-2 text-right">Amount</th>
                          <th className="py-1.5 px-2 text-right">LTV / DSCR</th>
                          <th className="py-1.5 pl-2">Decision</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bankApps.map((a) => (
                          <tr key={a.id} className="border-b" style={{ borderColor: theme.border }}>
                            <td className="py-1.5 pr-2 font-mono">{a.application_code}</td>
                            <td className="py-1.5 px-2 font-mono">D{a.sim_day}</td>
                            <td className="py-1.5 px-2 text-right font-mono">{fmtUsd(a.requested_amount, 0)}</td>
                            <td className="py-1.5 px-2 text-right font-mono">{a.collateral_ltv_pct.toFixed(1)}% / {a.dscr.toFixed(2)}×</td>
                            <td className={`py-1.5 pl-2 font-mono uppercase ${a.decision === "approved" ? "text-emerald-700" : "text-red-700"}`}>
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

        {/* TAB 3: TENANTS & LEASING */}
        {activeTab === "leasing" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
              <h2 className="font-serif text-lg">
                {isId ? "Buat Kontrak Sewa Baru" : "Create New Lease Contract"}
              </h2>
              <div className="space-y-2 text-xs">
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                    Property (with Vacant Units)
                  </label>
                  <select
                    value={leasePropId}
                    onChange={(e) => setLeasePropId(Number(e.target.value))}
                    className="w-full px-2.5 py-2 border bg-white"
                    style={{ borderColor: theme.border }}
                  >
                    {properties.map((p) => (
                      <option key={p.property_id} value={p.property_id}>
                        {p.property_code} — {p.property_name} ({p.vacant_units} {isId ? "kosong" : "vacant"})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                    Tenant (External or Cairn Courier IC)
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
                    <option value="new">+ New External Tenant...</option>
                  </select>
                </div>
                {leaseTenantId === "new" && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="New Tenant Name"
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
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>Units</label>
                    <input type="number" min="1" value={leaseUnits} onChange={(e) => setLeaseUnits(e.target.value)} className="w-full px-2 py-1.5 border bg-white font-mono" style={{ borderColor: theme.border }} />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>Duration (Mo)</label>
                    <input type="number" min="3" value={leaseMonths} onChange={(e) => setLeaseMonths(e.target.value)} className="w-full px-2 py-1.5 border bg-white font-mono" style={{ borderColor: theme.border }} />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>Rent/Mo</label>
                    <input type="number" min="100" value={leaseMonthlyRent} onChange={(e) => setLeaseMonthlyRent(e.target.value)} className="w-full px-2 py-1.5 border bg-white font-mono" style={{ borderColor: theme.border }} />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>Service</label>
                    <input type="number" min="0" value={leaseSvcCharge} onChange={(e) => setLeaseSvcCharge(e.target.value)} className="w-full px-2 py-1.5 border bg-white font-mono" style={{ borderColor: theme.border }} />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>Deposit</label>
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
                      "Lease contract created & property occupancy updated."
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
              <h2 className="font-serif text-lg">
                {isId ? "Daftar Kontrak Sewa, Penagihan & Perpanjangan" : "Lease Register, Collections & Renewals"}
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b font-mono uppercase text-[10px]" style={{ borderColor: theme.border, color: theme.muted }}>
                      <th className="py-2 pr-2">Lease / Property</th>
                      <th className="py-2 px-2">Tenant</th>
                      <th className="py-2 px-2 text-right">Rent / Mo</th>
                      <th className="py-2 px-2 text-right">Arrears</th>
                      <th className="py-2 px-2 text-center">Status</th>
                      <th className="py-2 pl-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leases.map((l) => (
                      <tr key={l.id} className="border-b" style={{ borderColor: theme.border }}>
                        <td className="py-2 pr-2">
                          <div className="font-mono text-[11px]">{l.lease_code}</div>
                          <div className="text-[11px]" style={{ color: theme.muted }}>
                            {l.property_code} · {l.units_leased}u · End D{l.end_day}
                          </div>
                        </td>
                        <td className="py-2 px-2">
                          <div className="font-medium">
                            {l.tenant_name}
                            {l.is_intercompany && (
                              <span className="ml-1 px-1 py-0.5 text-[9px] font-mono bg-amber-100 text-amber-900">
                                IC
                              </span>
                            )}
                          </div>
                          <div className="text-[10px]" style={{ color: theme.muted }}>{l.credit_rating}</div>
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">{fmtUsd(l.monthly_rent, 0)}</td>
                        <td className={`py-2 px-2 text-right font-mono tabular-nums ${l.arrears_balance > 0 ? "text-amber-800 font-semibold" : ""}`}>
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
                                  `Collected ${fmtUsd(l.arrears_balance, 2)} arrears on ${l.lease_code}.`
                                )
                              }
                              className="px-2 py-1 border bg-emerald-50 border-emerald-300 text-emerald-900 font-mono text-[10px] cursor-pointer"
                            >
                              Collect
                            </button>
                          )}
                          {l.status !== "terminated" && (
                            <button
                              type="button"
                              disabled={!canManage || submitting}
                              onClick={() =>
                                void postAction(
                                  { action: "renew_lease", leaseId: l.id, durationMonths: 12 },
                                  `Renewed ${l.lease_code} for +12 months.`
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
                                  `Terminated lease ${l.lease_code}.`
                                )
                              }
                              className="px-2 py-1 border border-red-200 text-red-800 bg-red-50 font-mono text-[10px] cursor-pointer"
                            >
                              End
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: CONSTRUCTION & DEVELOPMENT */}
        {activeTab === "development" && (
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
                <input type="text" placeholder="Property Type" value={devType} onChange={(e) => setDevType(e.target.value)} className="w-full px-2.5 py-1.5 border bg-white" style={{ borderColor: theme.border }} />
                <input type="text" placeholder="Location" value={devLocation} onChange={(e) => setDevLocation(e.target.value)} className="w-full px-2.5 py-1.5 border bg-white" style={{ borderColor: theme.border }} />
                <input type="text" placeholder="General Contractor" value={devContractor} onChange={(e) => setDevContractor(e.target.value)} className="w-full px-2.5 py-1.5 border bg-white" style={{ borderColor: theme.border }} />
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
                {isId ? "Progres Konstruksi & Alokasi Anggaran CIP" : "Construction Progress & CIP Draws"}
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
                          <div className="text-amber-700">{dp.delay_days}d delay</div>
                        )}
                      </div>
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
                        Fund CIP Draw
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: PROPERTY UNIT SALES */}
        {activeTab === "sales" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border p-4 space-y-3" style={{ borderColor: theme.border }}>
              <h2 className="font-serif text-lg">
                {isId ? "Jual Unit Proyek Selesai" : "Record Completed Unit Sale"}
              </h2>
              <p className="text-[11px]" style={{ color: theme.muted }}>
                {isId
                  ? "Mengakui pendapatan penjualan properti sekaligus menurunkan persediaan CIP (tidak dihitung ganda dengan pendapatan sewa)."
                  : "Recognizes property sales revenue and releases pro-rata CIP cost of sales without double-counting rental income."}
              </p>
              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                    Project Inventory
                  </label>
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
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                    Buyer Name
                  </label>
                  <input
                    type="text"
                    value={saleBuyer}
                    onChange={(e) => setSaleBuyer(e.target.value)}
                    className="w-full px-2.5 py-2 border bg-white"
                    style={{ borderColor: theme.border }}
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase mb-1" style={{ color: theme.muted }}>
                    Sale Price ($) — optional override
                  </label>
                  <input
                    type="number"
                    placeholder="Auto from project price/unit"
                    value={salePriceInput}
                    onChange={(e) => setSalePriceInput(e.target.value)}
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
                        action: "sell_property_unit",
                        projectId: saleProjId,
                        buyerName: saleBuyer,
                        salePrice: salePriceInput ? Number(salePriceInput) : undefined,
                      },
                      "Property unit sale recorded with matching CIP cost-of-sales release."
                    )
                  }
                  className="w-full py-2.5 text-xs font-mono uppercase text-white disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: theme.wallDark }}
                >
                  {isId ? "Selesaikan Penjualan Unit" : "Complete Unit Sale"}
                </button>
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
                      <th className="py-2 px-2">Project & Unit</th>
                      <th className="py-2 px-2">Buyer</th>
                      <th className="py-2 px-2 text-right">Sale Price</th>
                      <th className="py-2 px-2 text-right">CIP Cost</th>
                      <th className="py-2 pl-2 text-right">Dev Profit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sales.map((s) => (
                      <tr key={s.id} className="border-b" style={{ borderColor: theme.border }}>
                        <td className="py-2 pr-2 font-mono text-[11px]">
                          {s.sale_code} · D{s.sim_day}
                        </td>
                        <td className="py-2 px-2">
                          <div className="font-medium">{s.project_name ?? "Project"}</div>
                          <div className="text-[11px]" style={{ color: theme.muted }}>{s.unit_label} ({s.division})</div>
                        </td>
                        <td className="py-2 px-2">{s.buyer_name}</td>
                        <td className="py-2 px-2 text-right font-mono">{fmtUsd(s.sale_price, 0)}</td>
                        <td className="py-2 px-2 text-right font-mono" style={{ color: theme.muted }}>{fmtUsd(s.cost_of_sales, 0)}</td>
                        <td className="py-2 pl-2 text-right font-mono font-semibold text-emerald-700">
                          {fmtUsd(s.development_profit, 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
