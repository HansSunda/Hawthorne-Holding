"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FastForward,
  GitCompare,
  Layers,
  Megaphone,
  Package,
  Plus,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Tag,
  Users,
} from "lucide-react";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type { BrandTheme } from "@/lib/brandThemes";
import type {
  AuthUser,
  BusinessOperatingParams,
  BusinessSummary,
  HoldingClock,
  SectorType,
} from "@/lib/types";
import type { DecisionEvaluation } from "@/app/api/decisions/route";
import type { BrandDecisionsExtras } from "@/lib/brandQueries";

interface BrandDecisionsViewProps {
  user: AuthUser | null;
  brand: BusinessSummary;
  clock: HoldingClock | null;
  theme: BrandTheme;
  params: BusinessOperatingParams | null;
  decisions: DecisionEvaluation[];
  extras: BrandDecisionsExtras;
}

type ControlTab = "pricing" | "inventory" | "marketing" | "operations";

interface SectorCopy {
  tabs: Record<ControlTab, string>;
  subtitle: string;
  itemNoun: string;
  itemsPlural: string;
  categories: string[];
  defaultSkuPrefix: string;
  defaultItemName: string;
  staffLabel: string;
  overheadLabel: string;
  deliveryLabel: string;
  inventoryHeading: string;
}

const SECTOR_COPY: Record<SectorType, SectorCopy> = {
  coffee: {
    tabs: {
      pricing: "PRICING & MENU",
      inventory: "INVENTORY & SUPPLIERS",
      marketing: "MARKETING & BUDGET",
      operations: "STAFFING & HOURS",
    },
    subtitle:
      "Change beverage prices, reorder policies, promotions, menu items, or barista shifts — then advance days to observe 7-day Before vs. After consequences.",
    itemNoun: "Drink / Pastry",
    itemsPlural: "Menu Items",
    categories: ["Coffee", "Signature Beverage", "Tea & Matcha", "Bakery", "Whole Bean"],
    defaultSkuPrefix: "BEV",
    defaultItemName: "Reserve Cold Brew",
    staffLabel: "BARISTAS PER SHIFT",
    overheadLabel: "DAILY ROASTERY / CAFE OVERHEAD ($)",
    deliveryLabel: "DELIVERY APP FEE ($)",
    inventoryHeading: "Coffee & Dairy Reorder Policies",
  },
  restaurant: {
    tabs: {
      pricing: "PRICING & MENU",
      inventory: "PANTRY & SUPPLIERS",
      marketing: "MARKETING & BUDGET",
      operations: "KITCHEN & FLOOR OPS",
    },
    subtitle:
      "Adjust dish pricing, seasonal plates, ingredient par levels, table campaigns, or kitchen staffing — and measure 7-day causal lift & waste reduction.",
    itemNoun: "Menu Dish",
    itemsPlural: "Dishes & Plates",
    categories: ["Mains", "Appetizers", "Wood-Fired", "Desserts", "Beverages"],
    defaultSkuPrefix: "DISH",
    defaultItemName: "Charred Herb Flatbread",
    staffLabel: "KITCHEN & FLOOR STAFF / SHIFT",
    overheadLabel: "DAILY DINING & UTILITY OVERHEAD ($)",
    deliveryLabel: "COURIER DELIVERY FEE ($)",
    inventoryHeading: "Perishable Kitchen Par & Reorder Controls",
  },
  clothing: {
    tabs: {
      pricing: "PRICING & CATALOG",
      inventory: "SIZES & STOCK",
      marketing: "MARKDOWNS & PROMOS",
      operations: "ATELIER & OVERHEAD",
    },
    subtitle:
      "Reprice apparel SKUs, launch sized capsule drops, replenish low S–XL stock, or schedule clearance markdowns and evaluate 7-day margin & return effects.",
    itemNoun: "Garment SKU",
    itemsPlural: "Apparel Catalog",
    categories: ["Outerwear", "Knitwear", "Tailoring", "Shirts & Tops", "Accessories"],
    defaultSkuPrefix: "APP",
    defaultItemName: "Merino Chore Jacket",
    staffLabel: "ATELIER STYLISTS / SHIFT",
    overheadLabel: "DAILY SHOWROOM & STUDIO RENT ($)",
    deliveryLabel: "PARCEL SHIPPING FEE ($)",
    inventoryHeading: "Size-Level Stock Replenishment (S / M / L / XL)",
  },
  logistics: {
    tabs: {
      pricing: "RATES & SERVICE TIERS",
      inventory: "HUBS & CAPACITY",
      marketing: "CONTRACTS & PROMOS",
      operations: "FLEET & OVERHEAD",
    },
    subtitle:
      "Tune freight tariffs, introduce express service tiers, adjust dispatch staffing, or rebalance hub charges — and track 7-day SLA, volume, and profit impact.",
    itemNoun: "Service Tier",
    itemsPlural: "Freight & SLA Tiers",
    categories: ["Same-Day Express", "Inter-Company SLA", "3PL Linehaul", "Cold-Chain", "Last-Mile"],
    defaultSkuPrefix: "LOG",
    defaultItemName: "Priority Dawn Dispatch",
    staffLabel: "DRIVERS & DISPATCHERS / SHIFT",
    overheadLabel: "DAILY DEPOT & FLEET LEASE ($)",
    deliveryLabel: "BASE SURCHARGE PER STOP ($)",
    inventoryHeading: "Depot Throughput & Surcharge Configuration",
  },
  banking: {
    tabs: {
      pricing: "PRODUCTS & FEE RATES",
      inventory: "INTERCHANGE & BUFFERS",
      marketing: "ACQUISITION & OFFERS",
      operations: "BRANCH & RISK OPS",
    },
    subtitle:
      "Adjust merchant processing fees, introduce treasury & SME credit offerings, calibrate risk/branch staffing, and monitor 7-day net profit & credit loss outcomes.",
    itemNoun: "Banking Product",
    itemsPlural: "Treasury & Credit Products",
    categories: ["SME Credit", "Merchant Acquiring", "Treasury Cash", "Trade Finance", "Advisory"],
    defaultSkuPrefix: "BNK",
    defaultItemName: "Working Capital Sweep",
    staffLabel: "RELATIONSHIP & RISK OFFICERS",
    overheadLabel: "DAILY COMPLIANCE & BRANCH OVERHEAD ($)",
    deliveryLabel: "WIRE / SETTLEMENT FEE ($)",
    inventoryHeading: "Settlement Fee & Risk Buffer Calibration",
  },
  real_estate: {
    tabs: {
      pricing: "PRICING & LEASING",
      inventory: "DEVELOPMENT & CAPEX",
      marketing: "OCCUPANCY & OFFERS",
      operations: "MAINTENANCE & FACILITY",
    },
    subtitle:
      "Adjust rental rates, lease incentives, development budgets, maintenance allocations, and financing parameters — and track 7-day NOI, occupancy, and cash flow.",
    itemNoun: "Lease / Service Tier",
    itemsPlural: "Leasing & Property Services",
    categories: ["Commercial Leasing", "Retail Leasing", "Industrial Leasing", "Residential Leasing", "Property Management"],
    defaultSkuPrefix: "PRP",
    defaultItemName: "Flex Co-Working Floor",
    staffLabel: "PROPERTY & ASSET MANAGERS",
    overheadLabel: "DAILY HQ & ASSET MGMT OVERHEAD ($)",
    deliveryLabel: "FACILITY SERVICE FEE ($)",
    inventoryHeading: "Development CapEx & Asset Reserve Calibration",
  },
};

function fmtUsd(val: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

function fmtSignedUsd(val: number): string {
  const prefix = val > 0 ? "+" : "";
  return `${prefix}${fmtUsd(val)}`;
}

export function BrandDecisionsView({
  user,
  brand,
  clock,
  theme,
  params,
  decisions,
  extras,
}: BrandDecisionsViewProps) {
  const router = useRouter();
  const { locale, t, fmtUsd: localeUsd, fmtDate } = useI18n();
  const copy = SECTOR_COPY[brand.sector] ?? SECTOR_COPY.coffee;
  const localizedSubtitle =
    brand.sector === "coffee"
      ? t.decisions.brandSubtitleCoffee
      : brand.sector === "restaurant"
        ? t.decisions.brandSubtitleRestaurant
        : brand.sector === "clothing"
          ? t.decisions.brandSubtitleClothing
          : brand.sector === "logistics"
            ? t.decisions.brandSubtitleLogistics
            : brand.sector === "banking"
              ? t.decisions.brandSubtitleBanking
              : t.decisions.brandSubtitleRealEstate;
  const tabLabelFor = (tab: ControlTab): string => {
    if (locale !== "id") return copy.tabs[tab];
    const idMap: Record<SectorType, Record<ControlTab, string>> = {
      coffee: {
        pricing: "HARGA & MENU",
        inventory: "STOK & PEMASOK",
        marketing: "PEMASARAN & ANGGARAN",
        operations: "STAF & JAM BUKA",
      },
      restaurant: {
        pricing: "HARGA & MENU",
        inventory: "DAPUR & PEMASOK",
        marketing: "PEMASARAN & ANGGARAN",
        operations: "OPERASIONAL DAPUR",
      },
      clothing: {
        pricing: "HARGA & KATALOG",
        inventory: "UKURAN & STOK",
        marketing: "MARKDOWN & PROMO",
        operations: "BUTIK & OVERHEAD",
      },
      logistics: {
        pricing: "TARIF & TIER LAYANAN",
        inventory: "HUB & KAPASITAS",
        marketing: "KONTRAK & PROMO",
        operations: "ARMADA & OVERHEAD",
      },
      banking: {
        pricing: "PRODUK & TARIF FEE",
        inventory: "RISIKO & TREASURY",
        marketing: "AKUISISI & PENAWARAN",
        operations: "CABANG & OPS RISIKO",
      },
      real_estate: {
        pricing: "HARGA & SEWA ASET",
        inventory: "PENGEMBANGAN & CAPEX",
        marketing: "OKUPANSI & INSENTIF",
        operations: "PERAWATAN & FASILITAS",
      },
    };
    return idMap[brand.sector][tab];
  };
  const canManage = user?.role === "manager" || user?.role === "admin";
  const isFnb = brand.sector === "coffee" || brand.sector === "restaurant";
  const isClothing = brand.sector === "clothing";
  const isLogistics = brand.sector === "logistics";
  const isBanking = brand.sector === "banking";

  const [activeTab, setActiveTab] = useState<ControlTab>("pricing");
  const [showPeers, setShowPeers] = useState(false);

  // Catalog / Pricing states
  const [selectedProductId, setSelectedProductId] = useState<number>(
    extras.products[0]?.id ?? 0
  );
  const selectedProduct = useMemo(
    () => extras.products.find((p) => p.id === selectedProductId) ?? extras.products[0],
    [extras.products, selectedProductId]
  );
  const [newPrice, setNewPrice] = useState<string>(
    selectedProduct ? selectedProduct.base_price.toFixed(2) : "4.50"
  );
  const [priceRationale, setPriceRationale] = useState("");

  useEffect(() => {
    if (selectedProduct) {
      setNewPrice(selectedProduct.base_price.toFixed(2));
    }
  }, [selectedProduct?.id, selectedProduct?.base_price]);

  // Introduce New Item states
  const [newSku, setNewSku] = useState(`${copy.defaultSkuPrefix}-NEW1`);
  const [newName, setNewName] = useState(copy.defaultItemName);
  const [newCategory, setNewCategory] = useState(copy.categories[0]);
  const [newItemPrice, setNewItemPrice] = useState("5.50");
  const [newItemCost, setNewItemCost] = useState("1.85");
  const [ing1Id, setIng1Id] = useState<number>(extras.ingredients[0]?.id ?? 0);
  const [ing1Qty, setIng1Qty] = useState("18");
  const [ing2Id, setIng2Id] = useState<number>(extras.ingredients[1]?.id ?? 0);
  const [ing2Qty, setIng2Qty] = useState("1");
  const [newColor, setNewColor] = useState("House Olive");
  const [newVariantQty, setNewVariantQty] = useState("16");

  // Inventory & Supply states
  const [selectedIngId, setSelectedIngId] = useState<number>(
    extras.ingredients[0]?.id ?? 0
  );
  const selectedIng = useMemo(
    () => extras.ingredients.find((i) => i.id === selectedIngId) ?? extras.ingredients[0],
    [extras.ingredients, selectedIngId]
  );
  const [reorderPoint, setReorderPoint] = useState<string>(
    selectedIng ? String(selectedIng.reorder_point) : "50"
  );
  const [parLevel, setParLevel] = useState<string>(
    selectedIng ? String(selectedIng.par_level) : "150"
  );
  const [invRationale, setInvRationale] = useState("");

  useEffect(() => {
    if (selectedIng) {
      setReorderPoint(String(selectedIng.reorder_point));
      setParLevel(String(selectedIng.par_level));
    }
  }, [selectedIng?.id, selectedIng?.reorder_point, selectedIng?.par_level]);

  // Clothing Variant Restock states
  const [selectedVariantId, setSelectedVariantId] = useState<number>(
    extras.clothingVariants[0]?.id ?? 0
  );
  const [restockQty, setRestockQty] = useState("12");
  const [restockRationale, setRestockRationale] = useState("");

  // Marketing & Markdown states
  const [priceMult, setPriceMult] = useState(params?.price_multiplier ?? 1);
  const [promoPct, setPromoPct] = useState(params?.promo_discount_pct ?? 0);
  const [mktBudget, setMktBudget] = useState(params?.daily_marketing_budget ?? 40);
  const [mktTitle, setMktTitle] = useState("");
  const [mktRationale, setMktRationale] = useState("");

  // Clothing Markdown Campaign states
  const [mdProductId, setMdProductId] = useState<number>(extras.products[0]?.id ?? 0);
  const [mdTitle, setMdTitle] = useState("End-of-Season Capsule Markdown");
  const [mdDiscount, setMdDiscount] = useState("20");
  const [mdDuration, setMdDuration] = useState("7");

  // Staffing, Overhead, Hours & Sector Risk/Fleet Ops states
  const [staffCount, setStaffCount] = useState(params?.staff_per_shift ?? 3);
  const [hourlyWage, setHourlyWage] = useState(params?.hourly_wage ?? 18);
  const [dailyRent, setDailyRent] = useState(params?.daily_rent_overhead ?? 150);
  const [deliveryFee, setDeliveryFee] = useState(params?.delivery_fee_charged ?? 2.5);
  const [mdrPct, setMdrPct] = useState(
    Math.round(((params?.mdr_rate ?? 0.025) * 100) * 100) / 100
  );
  const [openHour, setOpenHour] = useState(params?.open_hour ?? (isClothing ? 10 : 7));
  const [closeHour, setCloseHour] = useState(params?.close_hour ?? 20);
  const [minCreditScore, setMinCreditScore] = useState(params?.min_credit_score ?? 585);
  const [origFeePct, setOrigFeePct] = useState(
    Math.round(((params?.origination_fee_rate ?? 0.015) * 100) * 100) / 100
  );
  const [depositSpreadPct, setDepositSpreadPct] = useState(
    Math.round(((params?.deposit_apy_spread ?? 0) * 100) * 100) / 100
  );
  const [slaMult, setSlaMult] = useState(params?.sla_target_multiplier ?? 1.0);
  const [fuelSurcharge, setFuelSurcharge] = useState(params?.fuel_surcharge_per_km ?? 0.48);
  const [maxStopsPerDriver, setMaxStopsPerDriver] = useState(params?.max_stops_per_driver ?? 24);
  const [opsRationale, setOpsRationale] = useState("");

  // Async action status
  const [saving, setSaving] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const visibleDecisions = useMemo(() => {
    return decisions.filter((d) =>
      showPeers ? d.sector === brand.sector : d.business_id === brand.id
    );
  }, [decisions, showPeers, brand.sector, brand.id]);

  async function postDecision(payload: Record<string, unknown>, successText: string) {
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch("/api/decisions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessId: brand.id, ...payload }),
      });
      const data = (await res.json()) as { error?: string; decisionId?: number };
      if (!res.ok) {
        setErr(data.error ?? "Failed to execute management decision.");
        return false;
      }
      setMsg(`${successText} (Decision #${data.decisionId}). Advance days to measure 7-day causal impact.`);
      router.refresh();
      return true;
    } catch {
      setErr("Network error while saving decision.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleAdvance(requestedDays: number) {
    if (!canManage || advancing) return;
    const totalDays = Math.max(1, Math.min(365, Math.floor(Number(requestedDays) || 1)));
    const CHUNK_SIZE = 3;
    setAdvancing(true);
    setMsg(null);
    setErr(null);

    let remaining = totalDays;
    let completed = 0;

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
          setErr(
            data?.error ??
              `HTTP ${res.status}: ${raw.replace(/<[^>]+>/g, " ").trim().slice(0, 120) || "Failed to advance simulation."}`
          );
          if (completed > 0) router.refresh();
          return;
        }
        completed += chunk;
        remaining -= chunk;
      }
      setMsg(`Advanced +${totalDays} simulation day${totalDays > 1 ? "s" : ""}. Audit metrics updated below.`);
      router.refresh();
    } catch {
      setErr("Network error while advancing days.");
      if (completed > 0) router.refresh();
    } finally {
      setAdvancing(false);
    }
  }

  const dailyFixedCostPreview =
    staffCount * hourlyWage * 8 + dailyRent + mktBudget;

  return (
    <div style={{ color: theme.ink }}>
      {/* Full-Width Top Executive Band (Matches Alder & Roast) */}
      <section
        className="border-b"
        style={{ backgroundColor: theme.headerBg, borderColor: theme.border }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1.5">
              <div className="text-[11px] font-mono uppercase tracking-[0.14em]" style={{ color: theme.muted }}>
                {t.decisions.eyebrow} · {brand.brand_name.toUpperCase()} ·{" "}
                {clock?.sim_date ? fmtDate(clock.sim_date) : `${t.nav.dayPrefix} ${clock?.current_sim_day ?? 0}`}
              </div>
              <h1 className="text-3xl font-serif tracking-tight" style={{ color: theme.ink }}>
                {t.decisions.title}
              </h1>
              <p className="text-sm max-w-3xl leading-relaxed" style={{ color: theme.muted }}>
                {localizedSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => handleAdvance(1)}
                disabled={!canManage || advancing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm border text-[11px] font-mono uppercase tracking-wider transition disabled:opacity-50"
                style={{
                  background: theme.surface,
                  borderColor: theme.ink,
                  color: theme.ink,
                }}
              >
                <FastForward className="w-3.5 h-3.5" />
                {t.decisions.plus1Day}
              </button>
              <button
                type="button"
                onClick={() => handleAdvance(7)}
                disabled={!canManage || advancing}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm text-[11px] font-mono uppercase tracking-wider text-white transition disabled:opacity-50"
                style={{ background: theme.ink }}
              >
                {t.decisions.plus7Days}
              </button>
              <Link
                href={`/brands/${brand.slug}/analytics`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm border text-[11px] font-mono uppercase tracking-wider transition"
                style={{
                  background: theme.surface,
                  borderColor: theme.border,
                  color: theme.muted,
                }}
              >
                {t.decisions.analyticsLink}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Feedback Banners */}
        {!canManage && (
          <div
            className="rounded-sm border p-3.5 flex items-center gap-2.5 text-xs"
            style={{
              background: theme.surfaceMuted,
              borderColor: theme.border,
              color: theme.muted,
            }}
          >
            <ShieldAlert className="w-4 h-4 shrink-0" style={{ color: theme.accent }} />
            <span>
              {t.common.signedInAs} <strong>{user?.role ?? t.common.guest}</strong>. {t.decisions.readOnlyHint}
            </span>
          </div>
        )}

        {err && (
          <div className="rounded-sm border border-red-300 bg-red-50 text-red-800 px-4 py-3 text-xs font-mono">
            {err}
          </div>
        )}
        {msg && (
          <div className="rounded-sm border border-emerald-300 bg-emerald-50 text-emerald-900 px-4 py-3 text-xs font-mono">
            {msg}
          </div>
        )}

        {/* Executive Controls Card (4 Alder-Style Tabs) */}
        <section
          className="rounded-sm border overflow-hidden"
          style={{ background: theme.surface, borderColor: theme.border }}
        >
          <div
            className="px-5 py-3.5 border-b flex flex-col md:flex-row md:items-center md:justify-between gap-3"
            style={{ backgroundColor: theme.surfaceMuted, borderColor: theme.border }}
          >
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4" style={{ color: theme.accent }} />
              <h2 className="text-lg font-serif tracking-tight" style={{ color: theme.ink }}>
                {t.decisions.executiveControls}
              </h2>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(["pricing", "inventory", "marketing", "operations"] as ControlTab[]).map((tab) => {
                const active = activeTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    className="px-3 py-1.5 rounded-sm border text-[11px] font-mono uppercase tracking-wider transition"
                    style={{
                      background: active ? theme.ink : theme.surface,
                      borderColor: active ? theme.ink : theme.border,
                      color: active ? "#FFFFFF" : theme.muted,
                    }}
                  >
                    {tabLabelFor(tab)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-6">
        {/* TAB 1: PRICING & CATALOG */}
        {activeTab === "pricing" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Left: Adjust Price & Product Status */}
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: theme.border }}>
                <h3 className="text-lg font-serif" style={{ color: theme.ink }}>
                  {t.decisions.adjustPriceTitle}
                </h3>
                <span className="text-[11px] font-mono uppercase tracking-wider" style={{ color: theme.muted }}>
                  {extras.products.length} {copy.itemsPlural}
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>
                  {copy.itemNoun.toUpperCase()}
                </label>
                <select
                  value={selectedProduct?.id ?? ""}
                  onChange={(e) => setSelectedProductId(Number(e.target.value))}
                  className="w-full rounded-sm border px-3 py-2.5 text-sm font-sans"
                  style={{
                    background: theme.surfaceMuted,
                    borderColor: theme.border,
                    color: theme.ink,
                  }}
                >
                  {extras.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({fmtUsd(p.base_price)} · Cost {fmtUsd(p.unit_cost)})
                      {!p.is_active ? " · [PAUSED]" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>
                    NEW PRICE / RATE ($)
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min="0.10"
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    disabled={!canManage}
                    className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                    style={{
                      background: theme.surfaceMuted,
                      borderColor: theme.border,
                      color: theme.ink,
                    }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>
                    RATIONALE
                  </label>
                  <input
                    type="text"
                    value={priceRationale}
                    onChange={(e) => setPriceRationale(e.target.value)}
                    placeholder="e.g. margin optimization"
                    disabled={!canManage}
                    className="w-full rounded-sm border px-3 py-2 text-sm"
                    style={{
                      background: theme.surfaceMuted,
                      borderColor: theme.border,
                      color: theme.ink,
                    }}
                  />
                </div>
              </div>

              {selectedProduct && (
                <div className="text-[11px] font-mono flex flex-wrap items-center gap-4" style={{ color: theme.muted }}>
                  <span>SKU: <strong style={{ color: theme.ink }}>{selectedProduct.sku}</strong></span>
                  <span>Unit Cost: <strong style={{ color: theme.ink }}>{fmtUsd(selectedProduct.unit_cost)}</strong></span>
                  <span>
                    Gross Margin:{" "}
                    <strong style={{ color: theme.ink }}>
                      {Number(newPrice) > 0
                        ? `${(((Number(newPrice) - selectedProduct.unit_cost) / Number(newPrice)) * 100).toFixed(1)}%`
                        : "—"}
                    </strong>
                  </span>
                </div>
              )}

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={!canManage || saving || !selectedProduct}
                  onClick={() =>
                    selectedProduct &&
                    postDecision(
                      {
                        decisionType: "change_price",
                        productId: selectedProduct.id,
                        newPrice: Number(newPrice),
                        rationale: priceRationale,
                      },
                      `Updated ${selectedProduct.name} to ${fmtUsd(Number(newPrice))}`
                    )
                  }
                  className="px-4 py-2.5 rounded-sm text-[11px] font-mono uppercase tracking-wider text-white transition disabled:opacity-50"
                  style={{ background: theme.ink }}
                >
                  {saving ? t.common.saving : t.decisions.applyPriceBtn}
                </button>

                {selectedProduct && (
                  <button
                    type="button"
                    disabled={!canManage || saving}
                    onClick={() =>
                      postDecision(
                        {
                          decisionType: "toggle_product",
                          productId: selectedProduct.id,
                          isActive: !selectedProduct.is_active,
                          rationale: priceRationale,
                        },
                        `${selectedProduct.is_active ? "Discontinued" : "Reactivated"} ${selectedProduct.name}`
                      )
                    }
                    className={`px-4 py-2.5 rounded-sm border text-[11px] font-mono uppercase tracking-wider transition disabled:opacity-50 ${
                      selectedProduct.is_active
                        ? "border-red-300 text-red-700 hover:bg-red-50"
                        : "border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                    }`}
                  >
                    {selectedProduct.is_active ? t.decisions.discontinueBtn : t.decisions.reactivateBtn}
                  </button>
                )}
              </div>
            </div>

            {/* Right: Introduce New Catalog Product / Service */}
            <div className="space-y-4">
              <h3 className="text-lg font-serif flex items-center gap-2 border-b pb-2" style={{ color: theme.ink, borderColor: theme.border }}>
                <Plus className="w-4 h-4" style={{ color: theme.accent }} />
                {t.decisions.introduceItemTitle}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                    SKU (UNIQUE)
                  </label>
                  <input
                    type="text"
                    value={newSku}
                    onChange={(e) => setNewSku(e.target.value)}
                    disabled={!canManage}
                    className="w-full rounded-sm border px-3 py-2 text-sm font-mono uppercase"
                    style={{
                      background: theme.surfaceMuted,
                      borderColor: theme.border,
                      color: theme.ink,
                    }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                    NAME
                  </label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    disabled={!canManage}
                    className="w-full rounded-sm border px-3 py-2 text-sm"
                    style={{
                      background: theme.surfaceMuted,
                      borderColor: theme.border,
                      color: theme.ink,
                    }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                    CATEGORY
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    disabled={!canManage}
                    className="w-full rounded-sm border px-3 py-2 text-sm"
                    style={{
                      background: theme.surfaceMuted,
                      borderColor: theme.border,
                      color: theme.ink,
                    }}
                  >
                    {copy.categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                    PRICE ($)
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    min="0.50"
                    value={newItemPrice}
                    onChange={(e) => setNewItemPrice(e.target.value)}
                    disabled={!canManage}
                    className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                    style={{
                      background: theme.surfaceMuted,
                      borderColor: theme.border,
                      color: theme.ink,
                    }}
                  />
                </div>
              </div>

              {isFnb && extras.ingredients.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                      INGREDIENT 1
                    </label>
                    <select
                      value={ing1Id}
                      onChange={(e) => setIng1Id(Number(e.target.value))}
                      disabled={!canManage}
                      className="w-full rounded-sm border px-3 py-2 text-sm"
                      style={{
                        background: theme.surfaceMuted,
                        borderColor: theme.border,
                        color: theme.ink,
                      }}
                    >
                      {extras.ingredients.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name} ({i.unit})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                      QTY 1
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={ing1Qty}
                      onChange={(e) => setIng1Qty(e.target.value)}
                      disabled={!canManage}
                      className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                      style={{
                        background: theme.surfaceMuted,
                        borderColor: theme.border,
                        color: theme.ink,
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                      INGREDIENT 2
                    </label>
                    <select
                      value={ing2Id}
                      onChange={(e) => setIng2Id(Number(e.target.value))}
                      disabled={!canManage}
                      className="w-full rounded-sm border px-3 py-2 text-sm"
                      style={{
                        background: theme.surfaceMuted,
                        borderColor: theme.border,
                        color: theme.ink,
                      }}
                    >
                      <option value={0}>— None —</option>
                      {extras.ingredients.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name} ({i.unit})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                      QTY 2
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={ing2Qty}
                      onChange={(e) => setIng2Qty(e.target.value)}
                      disabled={!canManage}
                      className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                      style={{
                        background: theme.surfaceMuted,
                        borderColor: theme.border,
                        color: theme.ink,
                      }}
                    />
                  </div>
                </div>
              ) : isClothing ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                      UNIT COST ($)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      value={newItemCost}
                      onChange={(e) => setNewItemCost(e.target.value)}
                      disabled={!canManage}
                      className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                      style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                      COLORWAY
                    </label>
                    <input
                      type="text"
                      value={newColor}
                      onChange={(e) => setNewColor(e.target.value)}
                      disabled={!canManage}
                      className="w-full rounded-sm border px-3 py-2 text-sm"
                      style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                      QTY / SIZE (S-XL)
                    </label>
                    <input
                      type="number"
                      min="2"
                      max="200"
                      value={newVariantQty}
                      onChange={(e) => setNewVariantQty(e.target.value)}
                      disabled={!canManage}
                      className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                      style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                    ESTIMATED UNIT DELIVERY / PROVISION COST ($)
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    min="0.10"
                    value={newItemCost}
                    onChange={(e) => setNewItemCost(e.target.value)}
                    disabled={!canManage}
                    className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                    style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                  />
                </div>
              )}

              <button
                type="button"
                disabled={!canManage || saving}
                onClick={async () => {
                  const recipes: Array<{ ingredientId: number; qtyPerUnit: number }> = [];
                  if (isFnb) {
                    if (ing1Id > 0 && Number(ing1Qty) > 0) {
                      recipes.push({ ingredientId: ing1Id, qtyPerUnit: Number(ing1Qty) });
                    }
                    if (ing2Id > 0 && Number(ing2Qty) > 0) {
                      recipes.push({ ingredientId: ing2Id, qtyPerUnit: Number(ing2Qty) });
                    }
                  }
                  const ok = await postDecision(
                    {
                      decisionType: "introduce_product",
                      sku: newSku,
                      name: newName,
                      category: newCategory,
                      basePrice: Number(newItemPrice),
                      unitCost: isFnb ? undefined : Number(newItemCost),
                      recipes,
                      colorName: isClothing ? newColor : undefined,
                      initialVariantQty: isClothing ? Number(newVariantQty) : undefined,
                    },
                    `Launched ${newName} (${newSku.toUpperCase()})`
                  );
                  if (ok) {
                    setNewSku(`${copy.defaultSkuPrefix}-${Math.floor(100 + Math.random() * 899)}`);
                  }
                }}
                className="px-5 py-2.5 rounded-sm text-[11px] font-mono uppercase tracking-wider text-white transition disabled:opacity-50"
                style={{ background: theme.ink }}
              >
                {saving ? "LAUNCHING..." : `LAUNCH NEW ${copy.itemNoun.toUpperCase()}`}
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: INVENTORY & SUPPLIERS (OR CLOTHING SIZES / LOGISTICS / BANKING CAPACITY) */}
        {activeTab === "inventory" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-serif flex items-center gap-2" style={{ color: theme.ink }}>
                <Package className="w-4 h-4" style={{ color: theme.accent }} />
                {copy.inventoryHeading}
              </h3>
            </div>

            {extras.ingredients.length > 0 ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 overflow-x-auto border rounded-sm" style={{ borderColor: theme.border }}>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b font-mono text-[10px] uppercase tracking-wider" style={{ borderColor: theme.border, background: theme.surfaceMuted, color: theme.muted }}>
                        <th className="py-2.5 px-3">Material</th>
                        <th className="py-2.5 px-3 text-right">On Hand</th>
                        <th className="py-2.5 px-3 text-right">ROP</th>
                        <th className="py-2.5 px-3 text-right">Par Level</th>
                        <th className="py-2.5 px-3 text-right">Shelf Life</th>
                        <th className="py-2.5 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {extras.ingredients.map((ing) => {
                        const isLow = ing.qty_on_hand <= ing.reorder_point;
                        const isSelected = selectedIng?.id === ing.id;
                        return (
                          <tr
                            key={ing.id}
                            onClick={() => setSelectedIngId(ing.id)}
                            className="border-b cursor-pointer transition"
                            style={{
                              borderColor: theme.border,
                              background: isSelected ? theme.accentSoft : "transparent",
                            }}
                          >
                            <td className="py-2.5 px-3 font-medium" style={{ color: theme.ink }}>
                              {ing.name} <span className="font-mono text-[10px]" style={{ color: theme.muted }}>({ing.unit})</span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono">{ing.qty_on_hand.toFixed(1)}</td>
                            <td className="py-2.5 px-3 text-right font-mono">{ing.reorder_point.toFixed(1)}</td>
                            <td className="py-2.5 px-3 text-right font-mono">{ing.par_level.toFixed(1)}</td>
                            <td className="py-2.5 px-3 text-right font-mono">{ing.shelf_life_days}d</td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`inline-block px-1.5 py-0.5 rounded-sm font-mono text-[10px] uppercase ${
                                  isLow ? "bg-red-100 text-red-800" : "bg-emerald-100 text-emerald-800"
                                }`}
                              >
                                {isLow ? "BELOW ROP" : "HEALTHY"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="lg:col-span-5 space-y-4">
                  <div>
                    <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                      TARGET MATERIAL
                    </label>
                    <select
                      value={selectedIng?.id ?? ""}
                      onChange={(e) => setSelectedIngId(Number(e.target.value))}
                      className="w-full rounded-sm border px-3 py-2 text-sm"
                      style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                    >
                      {extras.ingredients.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name} (On hand: {i.qty_on_hand.toFixed(1)} {i.unit})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                        REORDER POINT
                      </label>
                      <input
                        type="number"
                        step="5"
                        min="0"
                        value={reorderPoint}
                        onChange={(e) => setReorderPoint(e.target.value)}
                        disabled={!canManage}
                        className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                        style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                        PAR LEVEL TARGET
                      </label>
                      <input
                        type="number"
                        step="5"
                        min="0"
                        value={parLevel}
                        onChange={(e) => setParLevel(e.target.value)}
                        disabled={!canManage}
                        className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                        style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                      RATIONALE
                    </label>
                    <input
                      type="text"
                      value={invRationale}
                      onChange={(e) => setInvRationale(e.target.value)}
                      placeholder="e.g. reduce spoilage vs. prevent stockouts"
                      disabled={!canManage}
                      className="w-full rounded-sm border px-3 py-2 text-sm"
                      style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                    />
                  </div>

                  <button
                    type="button"
                    disabled={!canManage || saving || !selectedIng}
                    onClick={() =>
                      selectedIng &&
                      postDecision(
                        {
                          decisionType: "update_inventory_policy",
                          ingredientId: selectedIng.id,
                          reorderPoint: Number(reorderPoint),
                          parLevel: Number(parLevel),
                          rationale: invRationale,
                        },
                        `Updated ${selectedIng.name} policy (ROP ${reorderPoint}, Par ${parLevel})`
                      )
                    }
                    className="w-full px-4 py-2.5 rounded-sm text-[11px] font-mono uppercase tracking-wider text-white transition disabled:opacity-50"
                    style={{ background: theme.ink }}
                  >
                    {saving ? "UPDATING..." : "UPDATE REORDER POLICY"}
                  </button>
                </div>
              </div>
            ) : extras.clothingVariants.length > 0 ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 overflow-x-auto border rounded-sm max-h-72 overflow-y-auto" style={{ borderColor: theme.border }}>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b font-mono text-[10px] uppercase tracking-wider sticky top-0" style={{ borderColor: theme.border, background: theme.surfaceMuted, color: theme.muted }}>
                        <th className="py-2.5 px-3">Variant SKU</th>
                        <th className="py-2.5 px-3">Garment</th>
                        <th className="py-2.5 px-3">Size / Color</th>
                        <th className="py-2.5 px-3 text-right">On Hand</th>
                        <th className="py-2.5 px-3 text-right">DOH</th>
                      </tr>
                    </thead>
                    <tbody>
                      {extras.clothingVariants.map((v) => {
                        const low = v.qty_on_hand <= 6;
                        const selected = selectedVariantId === v.id;
                        return (
                          <tr
                            key={v.id}
                            onClick={() => setSelectedVariantId(v.id)}
                            className="border-b cursor-pointer transition"
                            style={{
                              borderColor: theme.border,
                              background: selected ? theme.accentSoft : "transparent",
                            }}
                          >
                            <td className="py-2 px-3 font-mono text-[11px]">{v.variant_sku}</td>
                            <td className="py-2 px-3 font-medium">{v.product_name}</td>
                            <td className="py-2 px-3 font-mono">{v.size_label} · {v.color_name}</td>
                            <td className={`py-2 px-3 text-right font-mono font-semibold ${low ? "text-red-700" : ""}`}>
                              {v.qty_on_hand}
                            </td>
                            <td className="py-2 px-3 text-right font-mono">{v.days_on_hand}d</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="lg:col-span-5 space-y-4">
                  <div>
                    <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                      SELECT SIZE VARIANT TO RESTOCK
                    </label>
                    <select
                      value={selectedVariantId}
                      onChange={(e) => setSelectedVariantId(Number(e.target.value))}
                      className="w-full rounded-sm border px-3 py-2 text-sm"
                      style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                    >
                      {extras.clothingVariants.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.product_name} [{v.size_label} · {v.color_name}] — {v.qty_on_hand} left
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                      REPLENISH QUANTITY (UNITS)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="500"
                      value={restockQty}
                      onChange={(e) => setRestockQty(e.target.value)}
                      disabled={!canManage}
                      className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                      style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                      RATIONALE
                    </label>
                    <input
                      type="text"
                      value={restockRationale}
                      onChange={(e) => setRestockRationale(e.target.value)}
                      placeholder="e.g. prevent size M stockout on outerwear"
                      disabled={!canManage}
                      className="w-full rounded-sm border px-3 py-2 text-sm"
                      style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                    />
                  </div>

                  <button
                    type="button"
                    disabled={!canManage || saving || !selectedVariantId}
                    onClick={() =>
                      postDecision(
                        {
                          decisionType: "restock_variant",
                          variantId: selectedVariantId,
                          addQty: Number(restockQty),
                          rationale: restockRationale,
                        },
                        `Replenished +${restockQty} units on variant #${selectedVariantId}`
                      )
                    }
                    className="w-full px-4 py-2.5 rounded-sm text-[11px] font-mono uppercase tracking-wider text-white transition disabled:opacity-50"
                    style={{ background: theme.ink }}
                  >
                    {saving ? "RESTOCKING..." : "REPLENISH SIZE STOCK"}
                  </button>
                </div>
              </div>
            ) : (
              /* Logistics Fleet & SLA Calibration vs. Banking Underwriting & Treasury Buffers */
              isLogistics ? (
                <div className="space-y-4">
                  <div className="text-xs font-mono flex flex-wrap items-center gap-4 px-3 py-2 rounded-sm border" style={{ borderColor: theme.border, background: theme.surfaceMuted, color: theme.muted }}>
                    <span>Fleet Capacity: <strong style={{ color: theme.ink }}>{staffCount * maxStopsPerDriver} stops/day</strong> ({staffCount} drivers × {maxStopsPerDriver})</span>
                    <span>3PL Tariff Formula: <strong style={{ color: theme.ink }}>{fmtUsd(deliveryFee)} + {fmtUsd(fuelSurcharge)}/km</strong></span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>
                        ACTIVE DRIVERS / SHIFT
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="30"
                        value={staffCount}
                        onChange={(e) => setStaffCount(Number(e.target.value))}
                        disabled={!canManage}
                        className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                        style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>
                        MAX STOPS / DRIVER (12–40)
                      </label>
                      <input
                        type="number"
                        min="12"
                        max="40"
                        value={maxStopsPerDriver}
                        onChange={(e) => setMaxStopsPerDriver(Number(e.target.value))}
                        disabled={!canManage}
                        className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                        style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>
                        3PL BASE TARIFF ($)
                      </label>
                      <input
                        type="number"
                        step="0.25"
                        min="1"
                        max="50"
                        value={deliveryFee}
                        onChange={(e) => setDeliveryFee(Number(e.target.value))}
                        disabled={!canManage}
                        className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                        style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>
                        FUEL SURCHARGE ($/KM)
                      </label>
                      <input
                        type="number"
                        step="0.02"
                        min="0.15"
                        max="1.5"
                        value={fuelSurcharge}
                        onChange={(e) => setFuelSurcharge(Number(e.target.value))}
                        disabled={!canManage}
                        className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                        style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>
                        SLA WINDOW MULTIPLIER (0.70–1.40×)
                      </label>
                      <input
                        type="number"
                        step="0.05"
                        min="0.7"
                        max="1.4"
                        value={slaMult}
                        onChange={(e) => setSlaMult(Number(e.target.value))}
                        disabled={!canManage}
                        className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                        style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                      />
                    </div>
                    <div className="sm:col-span-2 flex flex-col justify-end">
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <input
                          type="text"
                          value={opsRationale}
                          onChange={(e) => setOpsRationale(e.target.value)}
                          placeholder="Rationale (e.g. raise stops/driver during holiday surge or adjust fuel surcharge)"
                          disabled={!canManage}
                          className="flex-1 rounded-sm border px-3 py-2 text-sm"
                          style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                        />
                        <button
                          type="button"
                          disabled={!canManage || saving}
                          onClick={() =>
                            postDecision(
                              {
                                decisionType: "update_operating_params",
                                title: `Logistics capacity & tariff (${staffCount} drivers × ${maxStopsPerDriver} stops, SLA ${slaMult.toFixed(2)}×)`,
                                rationale: opsRationale,
                                staff_per_shift: staffCount,
                                max_stops_per_driver: maxStopsPerDriver,
                                delivery_fee_charged: deliveryFee,
                                fuel_surcharge_per_km: fuelSurcharge,
                                sla_target_multiplier: slaMult,
                              },
                              "Updated fleet capacity, SLA window, and fuel tariff"
                            )
                          }
                          className="px-4 py-2.5 rounded-sm text-[11px] font-mono uppercase tracking-wider text-white transition disabled:opacity-50"
                          style={{ background: theme.ink }}
                        >
                          {saving ? "SAVING..." : "APPLY FLEET POLICY"}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="text-xs font-mono flex flex-wrap items-center gap-4 px-3 py-2 rounded-sm border" style={{ borderColor: theme.border, background: theme.surfaceMuted, color: theme.muted }}>
                    <span>Underwriting Cutoff: <strong style={{ color: theme.ink }}>Score ≥ {minCreditScore}</strong></span>
                    <span>Origination Fee: <strong style={{ color: theme.ink }}>{origFeePct.toFixed(2)}%</strong></span>
                    <span>Deposit APY Spread: <strong style={{ color: theme.ink }}>{depositSpreadPct >= 0 ? "+" : ""}{depositSpreadPct.toFixed(2)}%</strong></span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>
                        MIN CREDIT SCORE (500–760)
                      </label>
                      <input
                        type="number"
                        step="5"
                        min="500"
                        max="760"
                        value={minCreditScore}
                        onChange={(e) => setMinCreditScore(Number(e.target.value))}
                        disabled={!canManage}
                        className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                        style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>
                        ORIGINATION FEE (%)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="0.2"
                        max="5.0"
                        value={origFeePct}
                        onChange={(e) => setOrigFeePct(Number(e.target.value))}
                        disabled={!canManage}
                        className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                        style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>
                        DEPOSIT APY SPREAD (%)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="-2.0"
                        max="3.0"
                        value={depositSpreadPct}
                        onChange={(e) => setDepositSpreadPct(Number(e.target.value))}
                        disabled={!canManage}
                        className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                        style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>
                        INTERCHANGE / CARD MDR (%)
                      </label>
                      <input
                        type="number"
                        step="0.05"
                        min="0.5"
                        max="10"
                        value={mdrPct}
                        onChange={(e) => setMdrPct(Number(e.target.value))}
                        disabled={!canManage}
                        className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                        style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                      />
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      value={opsRationale}
                      onChange={(e) => setOpsRationale(e.target.value)}
                      placeholder="Rationale (e.g. tighten credit underwriting cutoff to curb NPLs or raise deposit spread)"
                      disabled={!canManage}
                      className="flex-1 rounded-sm border px-3 py-2 text-sm"
                      style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                    />
                    <button
                      type="button"
                      disabled={!canManage || saving}
                      onClick={() =>
                        postDecision(
                          {
                            decisionType: "update_operating_params",
                            title: `Banking risk & treasury policy (Cutoff ${minCreditScore}, Orig ${origFeePct.toFixed(2)}%, Dep ${depositSpreadPct >= 0 ? "+" : ""}${depositSpreadPct.toFixed(2)}%)`,
                            rationale: opsRationale,
                            min_credit_score: minCreditScore,
                            origination_fee_rate: origFeePct / 100,
                            deposit_apy_spread: depositSpreadPct / 100,
                            mdr_rate: mdrPct / 100,
                          },
                          "Saved underwriting risk & treasury buffer calibration"
                        )
                      }
                      className="px-4 py-2.5 rounded-sm text-[11px] font-mono uppercase tracking-wider text-white transition disabled:opacity-50"
                      style={{ background: theme.ink }}
                    >
                      {saving ? "SAVING..." : "APPLY RISK & TREASURY POLICY"}
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        )}

        {/* TAB 3: MARKETING & BUDGET (+ CLOTHING MARKDOWNS) */}
        {activeTab === "marketing" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-4">
              <h3 className="text-base font-serif flex items-center gap-2" style={{ color: theme.ink }}>
                <Megaphone className="w-4 h-4" style={{ color: theme.accent }} />
                Marketing Spend & Promotional Multiplier
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                    PRICE MULTIPLIER
                  </label>
                  <input
                    type="number"
                    step="0.02"
                    min="0.5"
                    max="2.0"
                    value={priceMult}
                    onChange={(e) => setPriceMult(Number(e.target.value))}
                    disabled={!canManage}
                    className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                    style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                    PROMO DISCOUNT (%)
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    max="50"
                    value={promoPct}
                    onChange={(e) => setPromoPct(Number(e.target.value))}
                    disabled={!canManage}
                    className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                    style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                    DAILY AD BUDGET ($)
                  </label>
                  <input
                    type="number"
                    step="10"
                    min="0"
                    max="2500"
                    value={mktBudget}
                    onChange={(e) => setMktBudget(Number(e.target.value))}
                    disabled={!canManage}
                    className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                    style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                  CAMPAIGN TITLE
                </label>
                <input
                  type="text"
                  value={mktTitle}
                  onChange={(e) => setMktTitle(e.target.value)}
                  placeholder={`e.g. ${brand.brand_name} Demand Boost Campaign`}
                  disabled={!canManage}
                  className="w-full rounded-sm border px-3 py-2 text-sm"
                  style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                  HYPOTHESIS / RATIONALE
                </label>
                <input
                  type="text"
                  value={mktRationale}
                  onChange={(e) => setMktRationale(e.target.value)}
                  placeholder="Expected lift in daily customer orders vs. peer cannibalization"
                  disabled={!canManage}
                  className="w-full rounded-sm border px-3 py-2 text-sm"
                  style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                />
              </div>

              <button
                type="button"
                disabled={!canManage || saving}
                onClick={() =>
                  postDecision(
                    {
                      decisionType: "update_operating_params",
                      title: mktTitle.trim() || `Update promo (${promoPct}%) & marketing (${fmtUsd(mktBudget)}/d)`,
                      rationale: mktRationale,
                      price_multiplier: priceMult,
                      promo_discount_pct: promoPct,
                      daily_marketing_budget: mktBudget,
                    },
                    "Applied marketing & promotional parameters"
                  )
                }
                className="px-5 py-2.5 rounded-sm text-[11px] font-mono uppercase tracking-wider text-white transition disabled:opacity-50"
                style={{ background: theme.ink }}
              >
                {saving ? "SAVING..." : "APPLY MARKETING DECISION"}
              </button>
            </div>

            {/* Right: Markdown Campaigns for Clothing, or Live Yield & Elasticity Card */}
            <div className="space-y-4 border-t lg:border-t-0 lg:border-l pt-6 lg:pt-0 lg:pl-8" style={{ borderColor: theme.border }}>
              {isClothing ? (
                <>
                  <h3 className="text-base font-serif flex items-center gap-2" style={{ color: theme.ink }}>
                    <Tag className="w-4 h-4" style={{ color: theme.accent }} />
                    Scheduled Apparel Markdowns
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                        GARMENT SKU
                      </label>
                      <select
                        value={mdProductId}
                        onChange={(e) => setMdProductId(Number(e.target.value))}
                        className="w-full rounded-sm border px-3 py-2 text-sm"
                        style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                      >
                        {extras.products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({fmtUsd(p.base_price)})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                        CAMPAIGN TITLE
                      </label>
                      <input
                        type="text"
                        value={mdTitle}
                        onChange={(e) => setMdTitle(e.target.value)}
                        className="w-full rounded-sm border px-3 py-2 text-sm"
                        style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                        DISCOUNT (%)
                      </label>
                      <input
                        type="number"
                        min="5"
                        max="60"
                        value={mdDiscount}
                        onChange={(e) => setMdDiscount(e.target.value)}
                        className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                        style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider mb-1" style={{ color: theme.muted }}>
                        DURATION (DAYS)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="30"
                        value={mdDuration}
                        onChange={(e) => setMdDuration(e.target.value)}
                        className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                        style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canManage || saving || !mdProductId}
                    onClick={() =>
                      postDecision(
                        {
                          decisionType: "create_markdown",
                          productId: mdProductId,
                          title: mdTitle,
                          discountPct: Number(mdDiscount),
                          durationDays: Number(mdDuration),
                        },
                        `Scheduled ${mdDiscount}% markdown (${mdDuration}d)`
                      )
                    }
                    className="px-4 py-2 rounded-sm text-[11px] font-mono uppercase tracking-wider text-white transition disabled:opacity-50"
                    style={{ background: theme.ink }}
                  >
                    LAUNCH MARKDOWN CAMPAIGN
                  </button>

                  {extras.markdowns.length > 0 && (
                    <div className="space-y-2 pt-2">
                      {extras.markdowns.slice(0, 4).map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-2 rounded-sm border px-3 py-2 text-xs"
                          style={{ borderColor: theme.border, background: theme.surfaceMuted }}
                        >
                          <div>
                            <span className="font-medium">{m.title}</span>{" "}
                            <span className="font-mono text-[11px]" style={{ color: theme.muted }}>
                              ({m.product_name} · -{m.discount_pct}% · D{m.start_day}–D{m.end_day})
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={!canManage || saving}
                            onClick={() =>
                              postDecision(
                                {
                                  decisionType: "toggle_markdown",
                                  campaignId: m.id,
                                  isActive: !m.is_active,
                                },
                                `${m.is_active ? "Paused" : "Resumed"} markdown ${m.title}`
                              )
                            }
                            className="px-2 py-1 rounded-sm border font-mono text-[10px] uppercase"
                            style={{ borderColor: theme.border, color: theme.ink }}
                          >
                            {m.is_active ? "PAUSE" : "RESUME"}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-3">
                  <h3 className="text-base font-serif flex items-center gap-2" style={{ color: theme.ink }}>
                    <Layers className="w-4 h-4" style={{ color: theme.accent }} />
                    Effective Pricing & Demand Preview
                  </h3>
                  <div className="rounded-sm border p-4 space-y-2.5 text-xs" style={{ borderColor: theme.border, background: theme.surfaceMuted }}>
                    <div className="flex justify-between">
                      <span style={{ color: theme.muted }}>Effective Storefront Realization</span>
                      <span className="font-mono font-semibold" style={{ color: theme.ink }}>
                        {(priceMult * (1 - promoPct / 100) * 100).toFixed(1)}% of catalog rate
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span style={{ color: theme.muted }}>Promo Discount Share</span>
                      <span className="font-mono font-semibold" style={{ color: promoPct > 20 ? "#B91C1C" : theme.ink }}>
                        -{promoPct}% on eligible volume
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span style={{ color: theme.muted }}>7-Day Ad Spend Allocation</span>
                      <span className="font-mono font-semibold" style={{ color: theme.ink }}>
                        {fmtUsd(mktBudget * 7)} / week
                      </span>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: theme.muted }}>
                    In sectors with multiple Hawthorne subsidiaries (Coffee, Restaurant, Clothing), aggressive promos create measurable cross-brand spillover visible in the audit log below.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: STAFFING, OPERATING HOURS & OVERHEAD */}
        {activeTab === "operations" && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <h3 className="text-base font-serif flex items-center gap-2" style={{ color: theme.ink }}>
                <Users className="w-4 h-4" style={{ color: theme.accent }} />
                {isLogistics
                  ? "Fleet Staffing, Depot Lease & Settlement"
                  : isBanking
                    ? "Branch Staffing, Risk Ops & Settlement Overhead"
                    : "Staffing, Operating Hours & Facility Overhead"}
              </h3>
              <span className="text-xs font-mono" style={{ color: theme.muted }}>
                Projected Daily Fixed Burn:{" "}
                <strong style={{ color: theme.ink }}>{fmtUsd(dailyFixedCostPreview)}/day</strong>
                {(isFnb || isClothing) && (
                  <> · Window <strong style={{ color: theme.ink }}>{String(openHour).padStart(2, "0")}:00–{String(closeHour).padStart(2, "0")}:00</strong></>
                )}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>
                  {copy.staffLabel}
                </label>
                <input
                  type="number"
                  min="1"
                  max="30"
                  value={staffCount}
                  onChange={(e) => setStaffCount(Number(e.target.value))}
                  disabled={!canManage}
                  className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                  style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>
                  HOURLY WAGE ($)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="8"
                  max="75"
                  value={hourlyWage}
                  onChange={(e) => setHourlyWage(Number(e.target.value))}
                  disabled={!canManage}
                  className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                  style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>
                  {copy.overheadLabel}
                </label>
                <input
                  type="number"
                  step="10"
                  min="20"
                  max="2500"
                  value={dailyRent}
                  onChange={(e) => setDailyRent(Number(e.target.value))}
                  disabled={!canManage}
                  className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                  style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                />
              </div>
              {(isFnb || isClothing) ? (
                <>
                  <div>
                    <label className="block text-[11px] font-mono uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>
                      OPEN HOUR (05:00–13:00)
                    </label>
                    <input
                      type="number"
                      min="5"
                      max="13"
                      value={openHour}
                      onChange={(e) => setOpenHour(Number(e.target.value))}
                      disabled={!canManage}
                      className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                      style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>
                      CLOSE HOUR (15:00–23:00)
                    </label>
                    <input
                      type="number"
                      min="15"
                      max="23"
                      value={closeHour}
                      onChange={(e) => setCloseHour(Number(e.target.value))}
                      disabled={!canManage}
                      className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                      style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-[11px] font-mono uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>
                      {copy.deliveryLabel}
                    </label>
                    <input
                      type="number"
                      step="0.25"
                      min="0"
                      max="50"
                      value={deliveryFee}
                      onChange={(e) => setDeliveryFee(Number(e.target.value))}
                      disabled={!canManage}
                      className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                      style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>
                      CARD MDR RATE (%)
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      min="0.5"
                      max="10"
                      value={mdrPct}
                      onChange={(e) => setMdrPct(Number(e.target.value))}
                      disabled={!canManage}
                      className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                      style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                    />
                  </div>
                </>
              )}
            </div>

            {(isFnb || isClothing) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>
                    {copy.deliveryLabel}
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    min="0"
                    max="50"
                    value={deliveryFee}
                    onChange={(e) => setDeliveryFee(Number(e.target.value))}
                    disabled={!canManage}
                    className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                    style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider mb-1.5" style={{ color: theme.muted }}>
                    CARD MDR RATE (%)
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min="0.5"
                    max="10"
                    value={mdrPct}
                    onChange={(e) => setMdrPct(Number(e.target.value))}
                    disabled={!canManage}
                    className="w-full rounded-sm border px-3 py-2 text-sm font-mono"
                    style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={opsRationale}
                onChange={(e) => setOpsRationale(e.target.value)}
                placeholder="Rationale (e.g. extend evening hours, adjust staffing, or tune fixed overhead)"
                disabled={!canManage}
                className="flex-1 rounded-sm border px-3 py-2 text-sm"
                style={{ background: theme.surfaceMuted, borderColor: theme.border, color: theme.ink }}
              />
              <button
                type="button"
                disabled={!canManage || saving}
                onClick={() =>
                  postDecision(
                    {
                      decisionType: "update_operating_params",
                      title:
                        isFnb || isClothing
                          ? `Adjust staffing (${staffCount}) & hours (${openHour}:00–${closeHour}:00, overhead ${fmtUsd(dailyRent)}/d)`
                          : `Adjust staffing (${staffCount} @ ${fmtUsd(hourlyWage)}/hr) & overhead (${fmtUsd(dailyRent)}/d)`,
                      rationale: opsRationale,
                      staff_per_shift: staffCount,
                      hourly_wage: hourlyWage,
                      daily_rent_overhead: dailyRent,
                      delivery_fee_charged: deliveryFee,
                      mdr_rate: mdrPct / 100,
                      open_hour: openHour,
                      close_hour: closeHour,
                    },
                    "Updated staffing, hours, and facility operating parameters"
                  )
                }
                className="px-5 py-2.5 rounded-sm text-[11px] font-mono uppercase tracking-wider text-white transition disabled:opacity-50"
                style={{ background: theme.ink }}
              >
                {saving ? "SAVING..." : "APPLY OPERATING PARAMETERS"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStaffCount(params?.staff_per_shift ?? 3);
                  setHourlyWage(params?.hourly_wage ?? 18);
                  setDailyRent(params?.daily_rent_overhead ?? 150);
                  setDeliveryFee(params?.delivery_fee_charged ?? 2.5);
                  setMdrPct(Math.round(((params?.mdr_rate ?? 0.025) * 100) * 100) / 100);
                  setOpenHour(params?.open_hour ?? (isClothing ? 10 : 7));
                  setCloseHour(params?.close_hour ?? 20);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-sm border text-[11px] font-mono uppercase tracking-wider"
                style={{ borderColor: theme.border, color: theme.muted }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                RESET
              </button>
            </div>
          </div>
        )}
          </div>
        </section>

        {/* Decision Audit Log & 7-Day Before / After Impact */}
        <section
          className="rounded-sm border overflow-hidden"
          style={{ background: theme.surface, borderColor: theme.border }}
        >
          <div
            className="px-5 py-3.5 border-b flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
            style={{ backgroundColor: theme.surfaceMuted, borderColor: theme.border }}
          >
            <div>
              <div className="flex items-center gap-2">
                <GitCompare className="w-4 h-4" style={{ color: theme.accent }} />
                <h2 className="text-lg font-serif tracking-tight" style={{ color: theme.ink }}>
                  {t.decisions.auditLogHeading}
                </h2>
              </div>
              <p className="text-xs mt-0.5" style={{ color: theme.muted }}>
                {t.decisions.auditLogSubtitle}
              </p>
            </div>

            <label className="inline-flex items-center gap-2 text-xs cursor-pointer select-none shrink-0" style={{ color: theme.ink }}>
              <input
                type="checkbox"
                checked={showPeers}
                onChange={(e) => setShowPeers(e.target.checked)}
                className="rounded-sm"
              />
              {t.decisions.showPeers} ({t.sectors.short[brand.sector]})
            </label>
          </div>

          <div className="p-6 space-y-4">
            <div
              className="rounded-sm border px-3.5 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2"
              style={{ borderColor: theme.border, background: theme.surfaceMuted, color: theme.muted }}
            >
              <span>
                <strong style={{ color: theme.ink }}>{t.decisions.attributionNoteTitle}</strong> {t.decisions.attributionNoteBody}
              </span>
              <span className="font-mono uppercase text-[10px]" style={{ color: theme.accent }}>
                7D {t.decisions.beforeLabel.toUpperCase()} vs. 7D {t.decisions.afterLabel.toUpperCase()}
              </span>
            </div>

        {visibleDecisions.length === 0 ? (
          <div
            className="rounded-sm border border-dashed p-6 text-center text-xs font-mono"
            style={{ borderColor: theme.border, color: theme.muted }}
          >
            {t.decisions.emptyDecisions}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr
                  className="border-b font-mono text-[10px] uppercase tracking-wider"
                  style={{ borderColor: theme.border, color: theme.muted }}
                >
                  <th className="py-2.5 pr-4">{t.decisions.colDay}</th>
                  <th className="py-2.5 pr-4">{t.decisions.colDecisionRationale}</th>
                  <th className="py-2.5 pr-4">{t.decisions.colWindow}</th>
                  {isBanking ? (
                    <>
                      <th className="py-2.5 pr-4 text-right">{t.decisions.colTxDay}</th>
                      <th className="py-2.5 pr-4 text-right">{t.decisions.colNiiDay}</th>
                      <th className="py-2.5 pr-4 text-right">{t.decisions.colFeeIncDay}</th>
                      <th className="py-2.5 pr-4 text-right">{t.decisions.colProvDay}</th>
                      <th className="py-2.5 pr-4 text-right">{t.decisions.colNplPct}</th>
                      <th className="py-2.5 text-right">{t.decisions.colNetProfitDay}</th>
                    </>
                  ) : isLogistics ? (
                    <>
                      <th className="py-2.5 pr-4 text-right">{t.decisions.colShipmentsDay}</th>
                      <th className="py-2.5 pr-4 text-right">{t.decisions.colRevDay}</th>
                      <th className="py-2.5 pr-4 text-right">{t.decisions.colOnTimeSla}</th>
                      <th className="py-2.5 pr-4 text-right">{t.decisions.colFleetUtil}</th>
                      <th className="py-2.5 pr-4 text-right">{t.decisions.colDeliveryCost}</th>
                      <th className="py-2.5 text-right">{t.decisions.colNetProfitDay}</th>
                    </>
                  ) : (
                    <>
                      <th className="py-2.5 pr-4 text-right">{t.decisions.colOrdersDay}</th>
                      <th className="py-2.5 pr-4 text-right">{t.decisions.colAov}</th>
                      <th className="py-2.5 pr-4 text-right">{t.decisions.colRevDay}</th>
                      <th className="py-2.5 pr-4 text-right">{t.decisions.colWasteRetDay}</th>
                      <th className="py-2.5 pr-4 text-right">{t.decisions.colGrossProfitDay}</th>
                      <th className="py-2.5 pr-4 text-right">{t.decisions.colNetProfitDay}</th>
                      <th className="py-2.5 text-left">{t.decisions.colPeerSpillover}</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {visibleDecisions.map((d) => {
                  const sm = d.sector_metrics;
                  const orderDelta = d.after_avg_orders - d.before_avg_orders;
                  const revDelta = d.after_avg_rev - d.before_avg_rev;
                  const revPct =
                    d.before_avg_rev > 0 ? (revDelta / d.before_avg_rev) * 100 : 0;
                  const wasteDelta = d.after_avg_waste - d.before_avg_waste;
                  const profitDelta = d.after_avg_profit - d.before_avg_profit;
                  const gpDelta = (sm?.after_avg_gross_profit ?? 0) - (sm?.before_avg_gross_profit ?? 0);
                  const aovDelta = (sm?.after_avg_aov ?? 0) - (sm?.before_avg_aov ?? 0);

                  return (
                    <tr
                      key={d.id}
                      className="border-b align-top"
                      style={{ borderColor: theme.border }}
                    >
                      <td className="py-3 pr-4 whitespace-nowrap">
                        <div className="font-mono font-semibold" style={{ color: theme.ink }}>
                          D{d.sim_day}
                        </div>
                        <div className="font-mono text-[10px] uppercase" style={{ color: theme.accent }}>
                          {d.decision_type.replaceAll("_", " ")}
                        </div>
                        <div className="text-[10px]" style={{ color: theme.muted }}>
                          {d.brand_name}
                        </div>
                      </td>

                      <td className="py-3 pr-4 min-w-[220px] max-w-sm">
                        <div className="font-medium" style={{ color: theme.ink }}>
                          {d.title}
                        </div>
                        {d.description && (
                          <div className="text-[11px] mt-0.5" style={{ color: theme.muted }}>
                            {d.description}
                          </div>
                        )}
                        <div className="mt-1.5 flex flex-wrap gap-1.5 font-mono text-[10px]" style={{ color: theme.muted }}>
                          <span className="px-1.5 py-0.5 rounded-sm border" style={{ borderColor: theme.border, background: theme.surfaceMuted }}>
                            By {d.actor_email ?? "manager"}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 pr-4 font-mono whitespace-nowrap text-[11px]" style={{ color: theme.muted }}>
                        <div>Before ({d.before_days}d)</div>
                        <div>After ({d.after_days}d)</div>
                      </td>

                      {isBanking ? (
                        <>
                          <td className="py-3 pr-4 text-right font-mono whitespace-nowrap">
                            <div style={{ color: theme.muted }}>
                              {d.before_avg_orders.toFixed(1)} → <strong style={{ color: theme.ink }}>{d.after_avg_orders.toFixed(1)}</strong>
                            </div>
                          </td>
                          <td className="py-3 pr-4 text-right font-mono whitespace-nowrap">
                            <div style={{ color: theme.muted }}>
                              {fmtUsd(sm?.before_avg_nii ?? 0)} → <strong style={{ color: theme.ink }}>{fmtUsd(sm?.after_avg_nii ?? 0)}</strong>
                            </div>
                            {d.after_days > 0 && (
                              <div className={(sm?.after_avg_nii ?? 0) - (sm?.before_avg_nii ?? 0) >= 0 ? "text-emerald-700" : "text-red-700"}>
                                {fmtSignedUsd((sm?.after_avg_nii ?? 0) - (sm?.before_avg_nii ?? 0))}
                              </div>
                            )}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono whitespace-nowrap">
                            <div style={{ color: theme.muted }}>
                              {fmtUsd(sm?.before_avg_fee_income ?? 0)} → <strong style={{ color: theme.ink }}>{fmtUsd(sm?.after_avg_fee_income ?? 0)}</strong>
                            </div>
                            {d.after_days > 0 && (
                              <div className={(sm?.after_avg_fee_income ?? 0) - (sm?.before_avg_fee_income ?? 0) >= 0 ? "text-emerald-700" : "text-red-700"}>
                                {fmtSignedUsd((sm?.after_avg_fee_income ?? 0) - (sm?.before_avg_fee_income ?? 0))}
                              </div>
                            )}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono whitespace-nowrap">
                            <div style={{ color: theme.muted }}>
                              {fmtUsd(d.before_avg_waste)} → <strong style={{ color: theme.ink }}>{fmtUsd(d.after_avg_waste)}</strong>
                            </div>
                            {d.after_days > 0 && (
                              <div className={wasteDelta <= 0 ? "text-emerald-700" : "text-red-700"}>
                                {fmtSignedUsd(wasteDelta)}
                              </div>
                            )}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono whitespace-nowrap">
                            <div style={{ color: theme.muted }}>
                              {(sm?.before_avg_npl_pct ?? 0).toFixed(2)}% → <strong style={{ color: theme.ink }}>{(sm?.after_avg_npl_pct ?? 0).toFixed(2)}%</strong>
                            </div>
                          </td>
                          <td className="py-3 text-right font-mono whitespace-nowrap">
                            <div style={{ color: theme.muted }}>
                              {fmtUsd(d.before_avg_profit)} → <strong style={{ color: theme.ink }}>{fmtUsd(d.after_avg_profit)}</strong>
                            </div>
                            {d.after_days > 0 && (
                              <div className={profitDelta >= 0 ? "text-emerald-700" : "text-red-700"}>
                                {fmtSignedUsd(profitDelta)}/d
                              </div>
                            )}
                          </td>
                        </>
                      ) : isLogistics ? (
                        <>
                          <td className="py-3 pr-4 text-right font-mono whitespace-nowrap">
                            <div style={{ color: theme.muted }}>
                              {d.before_avg_orders.toFixed(1)} → <strong style={{ color: theme.ink }}>{d.after_avg_orders.toFixed(1)}</strong>
                            </div>
                            {d.after_days > 0 && (
                              <div className={orderDelta >= 0 ? "text-emerald-700" : "text-red-700"}>
                                {orderDelta >= 0 ? "+" : ""}{orderDelta.toFixed(1)}/d
                              </div>
                            )}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono whitespace-nowrap">
                            <div style={{ color: theme.muted }}>
                              {fmtUsd(d.before_avg_rev)} → <strong style={{ color: theme.ink }}>{fmtUsd(d.after_avg_rev)}</strong>
                            </div>
                            {d.after_days > 0 && (
                              <div className={revDelta >= 0 ? "text-emerald-700" : "text-red-700"}>
                                {fmtSignedUsd(revDelta)} ({revPct >= 0 ? "+" : ""}{revPct.toFixed(1)}%)
                              </div>
                            )}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono whitespace-nowrap">
                            <div style={{ color: theme.muted }}>
                              {(sm?.before_avg_on_time_pct ?? 100).toFixed(1)}% → <strong style={{ color: theme.ink }}>{(sm?.after_avg_on_time_pct ?? 100).toFixed(1)}%</strong>
                            </div>
                          </td>
                          <td className="py-3 pr-4 text-right font-mono whitespace-nowrap">
                            <div style={{ color: theme.muted }}>
                              {(sm?.before_avg_util_pct ?? 0).toFixed(1)}% → <strong style={{ color: theme.ink }}>{(sm?.after_avg_util_pct ?? 0).toFixed(1)}%</strong>
                            </div>
                          </td>
                          <td className="py-3 pr-4 text-right font-mono whitespace-nowrap">
                            <div style={{ color: theme.muted }}>
                              {fmtUsd(sm?.before_avg_delivery_cost ?? 0)} → <strong style={{ color: theme.ink }}>{fmtUsd(sm?.after_avg_delivery_cost ?? 0)}</strong>
                            </div>
                          </td>
                          <td className="py-3 text-right font-mono whitespace-nowrap">
                            <div style={{ color: theme.muted }}>
                              {fmtUsd(d.before_avg_profit)} → <strong style={{ color: theme.ink }}>{fmtUsd(d.after_avg_profit)}</strong>
                            </div>
                            {d.after_days > 0 && (
                              <div className={profitDelta >= 0 ? "text-emerald-700" : "text-red-700"}>
                                {fmtSignedUsd(profitDelta)}/d
                              </div>
                            )}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-3 pr-4 text-right font-mono whitespace-nowrap">
                            <div style={{ color: theme.muted }}>
                              {d.before_avg_orders.toFixed(1)} →{" "}
                              <strong style={{ color: theme.ink }}>{d.after_avg_orders.toFixed(1)}</strong>
                            </div>
                            {d.after_days > 0 && (
                              <div className={orderDelta >= 0 ? "text-emerald-700" : "text-red-700"}>
                                {orderDelta >= 0 ? "+" : ""}
                                {orderDelta.toFixed(1)}/d
                              </div>
                            )}
                          </td>

                          <td className="py-3 pr-4 text-right font-mono whitespace-nowrap">
                            <div style={{ color: theme.muted }}>
                              {fmtUsd(sm?.before_avg_aov ?? 0)} → <strong style={{ color: theme.ink }}>{fmtUsd(sm?.after_avg_aov ?? 0)}</strong>
                            </div>
                            {d.after_days > 0 && (
                              <div className={aovDelta >= 0 ? "text-emerald-700" : "text-red-700"}>
                                {fmtSignedUsd(aovDelta)}
                              </div>
                            )}
                          </td>

                          <td className="py-3 pr-4 text-right font-mono whitespace-nowrap">
                            <div style={{ color: theme.muted }}>
                              {fmtUsd(d.before_avg_rev)} →{" "}
                              <strong style={{ color: theme.ink }}>{fmtUsd(d.after_avg_rev)}</strong>
                            </div>
                            {d.after_days > 0 && (
                              <div className={revDelta >= 0 ? "text-emerald-700" : "text-red-700"}>
                                {fmtSignedUsd(revDelta)} ({revPct >= 0 ? "+" : ""}
                                {revPct.toFixed(1)}%)
                              </div>
                            )}
                          </td>

                          <td className="py-3 pr-4 text-right font-mono whitespace-nowrap">
                            <div style={{ color: theme.muted }}>
                              {fmtUsd(d.before_avg_waste)} →{" "}
                              <strong style={{ color: theme.ink }}>{fmtUsd(d.after_avg_waste)}</strong>
                            </div>
                            {d.after_days > 0 && (
                              <div className={wasteDelta <= 0 ? "text-emerald-700" : "text-red-700"}>
                                {fmtSignedUsd(wasteDelta)}
                              </div>
                            )}
                          </td>

                          <td className="py-3 pr-4 text-right font-mono whitespace-nowrap">
                            <div style={{ color: theme.muted }}>
                              {fmtUsd(sm?.before_avg_gross_profit ?? 0)} → <strong style={{ color: theme.ink }}>{fmtUsd(sm?.after_avg_gross_profit ?? 0)}</strong>
                            </div>
                            {d.after_days > 0 && (
                              <div className={gpDelta >= 0 ? "text-emerald-700" : "text-red-700"}>
                                {fmtSignedUsd(gpDelta)}/d
                              </div>
                            )}
                          </td>

                          <td className="py-3 pr-4 text-right font-mono whitespace-nowrap">
                            <div style={{ color: theme.muted }}>
                              {fmtUsd(d.before_avg_profit)} →{" "}
                              <strong style={{ color: theme.ink }}>{fmtUsd(d.after_avg_profit)}</strong>
                            </div>
                            {d.after_days > 0 && (
                              <div className={profitDelta >= 0 ? "text-emerald-700" : "text-red-700"}>
                                {fmtSignedUsd(profitDelta)}/d
                              </div>
                            )}
                          </td>

                          <td className="py-3 min-w-[150px]">
                            {d.spillovers.length === 0 ? (
                              <span className="font-mono text-[10px]" style={{ color: theme.muted }}>
                                Monopoly sector
                              </span>
                            ) : (
                              <div className="space-y-1 font-mono text-[10px]">
                                {d.spillovers.map((s) => (
                                  <div key={s.slug} className="flex items-center justify-between gap-2">
                                    <span className="truncate" style={{ color: theme.muted }}>
                                      {s.brand_name}
                                    </span>
                                    <span
                                      className={
                                        s.delta_pct > 0
                                          ? "text-emerald-700"
                                          : s.delta_pct < 0
                                            ? "text-red-700"
                                            : ""
                                      }
                                    >
                                      {s.delta_pct >= 0 ? "+" : ""}
                                      {s.delta_pct.toFixed(1)}%
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
          </div>
        </section>
      </div>
    </div>
  );
}
