"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShoppingBag, Truck, Landmark, Coffee } from "lucide-react";
import type { AuthUser, BusinessSummary, DailyPnlRow } from "@/lib/types";

interface MenuProduct {
  id: number;
  sku: string;
  name: string;
  category: string;
  base_price: number;
  effective_price: number;
}

interface ClothingVariantItem {
  variant_id: number;
  product_id: number;
  product_sku: string;
  product_name: string;
  category: string;
  size_label: "S" | "M" | "L" | "XL";
  color_name: string;
  qty_on_hand: number;
  days_on_hand: number;
  effective_price: number;
  units_sold: number;
  return_count: number;
  return_rate_pct: number;
}

interface IngredientStockRow {
  code: string;
  name: string;
  unit: string;
  shelf_life_days: number;
  reorder_point: number;
  qty_on_hand: number;
}

interface HourlyQueueRow {
  sim_day: number;
  hour_of_day: number;
  arrivals: number;
  served: number;
  abandoned: number;
  avg_wait_min: number;
  seat_utilization_pct: number;
}

interface ShipmentRow {
  id: number;
  sim_day: number;
  dispatch_hour: number;
  is_intercompany: boolean;
  sender_slug: string | null;
  distance_km: number;
  shipping_fee: number;
  sla_target_min: number;
  actual_min: number;
  is_late: boolean;
}

interface SlaImpactRow {
  sim_day: number;
  sender_slug: string | null;
  sender_brand: string | null;
  delivery_shipments: number;
  late_shipments: number;
  on_time_pct: number;
  avg_sender_satisfaction: number | null;
}

interface BankAccountRow {
  account_code: string;
  account_scope: string;
  owner_name: string;
  balance: number;
  interest_rate_apy: number;
}

interface BankLoanRow {
  loan_code: string;
  risk_tier: string;
  borrower_name: string;
  principal: number;
  outstanding_balance: number;
  interest_rate_apy: number;
  status: string;
}

interface CreditCohortRow {
  loan_scope: string;
  risk_tier: string;
  loan_count: number;
  total_outstanding: number;
  avg_apy_pct: number;
  npl_count: number;
  npl_ratio_pct: number;
}

interface BrandPortalClientProps {
  user: AuthUser | null;
  brand: BusinessSummary;
  allBrands: BusinessSummary[];
  pnlHistory: DailyPnlRow[];
  products: MenuProduct[];
  ingredients: IngredientStockRow[];
  hourlyQueue: HourlyQueueRow[];
  clothingVariants: ClothingVariantItem[];
  shipments: ShipmentRow[];
  slaImpacts: SlaImpactRow[];
  bankAccounts: BankAccountRow[];
  bankLoans: BankLoanRow[];
  creditCohorts: CreditCohortRow[];
  bankLatestRatio: {
    nim_pct: number;
    ldr_pct: number;
    npl_ratio_pct: number;
    fee_income_share_pct: number;
  } | null;
  fleetLatest: {
    active_drivers: number;
    max_deliveries_per_day: number;
    total_dispatched: number;
    on_time_rate_pct: number;
  } | null;
}

function fmtUsd(val: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

export function BrandPortalClient({
  user,
  brand,
  allBrands,
  pnlHistory,
  products,
  ingredients,
  hourlyQueue,
  clothingVariants,
  shipments,
  slaImpacts,
  bankAccounts,
  bankLoans,
  creditCohorts,
  bankLatestRatio,
  fleetLatest,
}: BrandPortalClientProps) {
  const router = useRouter();
  const [selectedProductId, setSelectedProductId] = useState<number>(
    products[0]?.id ?? 0
  );
  const [selectedVariantId, setSelectedVariantId] = useState<number>(
    clothingVariants[0]?.variant_id ?? 0
  );
  const [qty, setQty] = useState(1);
  const [channel, setChannel] = useState<
    "in_store" | "dine_in" | "pickup" | "delivery"
  >(
    brand.sector === "clothing"
      ? "delivery"
      : brand.sector === "restaurant"
      ? "dine_in"
      : "in_store"
  );
  const [paymentMethod, setPaymentMethod] = useState<
    "card" | "digital_wallet" | "cash"
  >("card");
  const [submitting, setSubmitting] = useState(false);
  const [orderMsg, setOrderMsg] = useState<string | null>(null);
  const [orderErr, setOrderErr] = useState<string | null>(null);

  const cumRevenue = pnlHistory.reduce((a, r) => a + r.net_revenue, 0);
  const cumProfit = pnlHistory.reduce((a, r) => a + r.net_profit, 0);
  const cumOrders = pnlHistory.reduce((a, r) => a + r.orders_count, 0);

  async function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setOrderMsg(null);
    setOrderErr(null);

    try {
      const targetProdId =
        brand.sector === "clothing"
          ? clothingVariants.find((v) => v.variant_id === selectedVariantId)
              ?.product_id ?? selectedProductId
          : selectedProductId;

      const res = await fetch(`/api/brands/${brand.slug}/order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: targetProdId,
          variantId: brand.sector === "clothing" ? selectedVariantId : null,
          quantity: qty,
          channel,
          paymentMethod,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        orderId?: number;
        totalPaid?: number;
      };
      if (!res.ok) {
        setOrderErr(data.error ?? "Failed to place order.");
        return;
      }
      setOrderMsg(
        `Order #${data.orderId} confirmed (${fmtUsd(data.totalPaid ?? 0)}).`
      );
      router.refresh();
    } catch {
      setOrderErr("Network error while placing order.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Quick 9-Entity Switcher */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-[#E2DACD]">
        {allBrands.map((b) => {
          const active = b.slug === brand.slug;
          return (
            <Link
              key={b.slug}
              href={`/brands/${b.slug}`}
              className={`px-3 py-1.5 text-xs font-mono whitespace-nowrap border transition-colors ${
                active
                  ? "bg-[#1C1714] text-[#F7F4EE] border-[#1C1714]"
                  : "bg-white text-[#5C4B3E] border-[#E2DACD] hover:text-[#1C1714]"
              }`}
            >
              {b.brand_name}
            </Link>
          );
        })}
      </div>

      {/* Entity Hero */}
      <section className="border border-[#E2DACD] bg-white p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-mono uppercase tracking-[0.14em] text-[#B45F24]">
            {brand.sector} · {brand.sub_sector}
          </div>
          <div className="text-xs font-mono text-[#5C4B3E]">
            ENTITY #{brand.id} · /{brand.slug}
          </div>
        </div>

        <div className="space-y-2">
          <h1 className="font-serif text-3xl sm:text-4xl tracking-tight text-[#1C1714]">
            {brand.brand_name}
          </h1>
          <p className="text-sm sm:text-base text-[#5C4B3E] max-w-3xl">
            {brand.tagline}
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
          <div className="border border-[#E2DACD] bg-[#F7F4EE] p-4">
            <div className="text-[11px] font-mono uppercase text-[#5C4B3E]">
              Cash Balance
            </div>
            <div className="mt-1 font-serif text-2xl tabular-nums text-[#1C1714]">
              {fmtUsd(brand.cash_balance)}
            </div>
          </div>
          <div className="border border-[#E2DACD] bg-[#F7F4EE] p-4">
            <div className="text-[11px] font-mono uppercase text-[#5C4B3E]">
              Cumulative Net Revenue
            </div>
            <div className="mt-1 font-serif text-2xl tabular-nums text-[#1C1714]">
              {fmtUsd(cumRevenue)}
            </div>
          </div>
          <div className="border border-[#E2DACD] bg-[#F7F4EE] p-4">
            <div className="text-[11px] font-mono uppercase text-[#5C4B3E]">
              Cumulative Net Profit
            </div>
            <div
              className={`mt-1 font-serif text-2xl tabular-nums ${
                cumProfit >= 0 ? "text-emerald-800" : "text-red-700"
              }`}
            >
              {fmtUsd(cumProfit)}
            </div>
          </div>
          <div className="border border-[#E2DACD] bg-[#F7F4EE] p-4">
            <div className="text-[11px] font-mono uppercase text-[#5C4B3E]">
              {brand.sector === "logistics"
                ? "Latest On-Time SLA"
                : brand.sector === "banking"
                ? "Net Interest Margin"
                : "Total Orders"}
            </div>
            <div className="mt-1 font-serif text-2xl tabular-nums text-[#1C1714]">
              {brand.sector === "logistics"
                ? `${(fleetLatest?.on_time_rate_pct ?? 100).toFixed(1)}%`
                : brand.sector === "banking"
                ? `${(bankLatestRatio?.nim_pct ?? 0).toFixed(2)}%`
                : cumOrders}
            </div>
          </div>
        </div>
      </section>

      {/* F&B Portal: Menu Order Form + Hourly Queue + Ingredients */}
      {(brand.sector === "coffee" || brand.sector === "restaurant") && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 border border-[#E2DACD] bg-white p-5 space-y-4">
            <div className="flex items-center gap-2 font-serif text-xl text-[#1C1714]">
              <Coffee className="w-5 h-5 text-[#B45F24]" />
              <span>Place Storefront Order</span>
            </div>

            {!user && (
              <div className="p-3 border border-[#E2DACD] bg-[#FAF5F0] text-xs text-[#5C4B3E]">
                <Link href="/login" className="underline font-medium text-[#1C1714]">
                  Sign in
                </Link>{" "}
                as a customer to submit live orders into this subsidiary&apos;s POS.
              </div>
            )}

            <form onSubmit={handlePlaceOrder} className="space-y-3 text-xs">
              <div>
                <label className="block font-mono uppercase text-[#5C4B3E] mb-1">
                  Menu Item
                </label>
                <select
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(Number(e.target.value))}
                  className="w-full px-2.5 py-2 border border-[#E2DACD] bg-[#F7F4EE]"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({fmtUsd(p.effective_price)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-mono uppercase text-[#5C4B3E] mb-1">
                    Qty
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={qty}
                    onChange={(e) => setQty(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 border border-[#E2DACD] bg-[#F7F4EE] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-mono uppercase text-[#5C4B3E] mb-1">
                    Channel
                  </label>
                  <select
                    value={channel}
                    onChange={(e) =>
                      setChannel(
                        e.target.value as "in_store" | "dine_in" | "pickup" | "delivery"
                      )
                    }
                    className="w-full px-2 py-1.5 border border-[#E2DACD] bg-[#F7F4EE]"
                  >
                    <option value={brand.sector === "restaurant" ? "dine_in" : "in_store"}>
                      {brand.sector === "restaurant" ? "Dine-In" : "In-Store"}
                    </option>
                    <option value="pickup">Pickup</option>
                    <option value="delivery">Delivery (Cairn)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-mono uppercase text-[#5C4B3E] mb-1">
                    Payment
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(
                        e.target.value as "card" | "digital_wallet" | "cash"
                      )
                    }
                    className="w-full px-2 py-1.5 border border-[#E2DACD] bg-[#F7F4EE]"
                  >
                    <option value="card">Card (MDR)</option>
                    <option value="digital_wallet">Wallet</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>
              </div>

              {orderMsg && (
                <div className="p-2.5 border border-emerald-300 bg-emerald-50 font-mono text-emerald-900">
                  {orderMsg}
                </div>
              )}
              {orderErr && (
                <div className="p-2.5 border border-red-300 bg-red-50 font-mono text-red-800">
                  {orderErr}
                </div>
              )}

              <button
                type="submit"
                disabled={!user || submitting}
                className="w-full py-2 bg-[#1C1714] text-[#F7F4EE] font-mono uppercase tracking-wider disabled:opacity-50 cursor-pointer"
              >
                {submitting ? "Submitting..." : "Submit Order"}
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div className="border border-[#E2DACD] bg-white p-5 space-y-3">
              <h2 className="font-serif text-xl text-[#1C1714]">
                Perishable Inventory &amp; FIFO Stock
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2DACD] font-mono uppercase text-[#5C4B3E]">
                      <th className="py-2 pr-3">Ingredient</th>
                      <th className="py-2 pr-3 text-right">On Hand</th>
                      <th className="py-2 pr-3 text-right">Reorder Pt</th>
                      <th className="py-2 text-right">Shelf Life</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ingredients.map((ing) => (
                      <tr key={ing.code} className="border-b border-[#EFECE4]">
                        <td className="py-2 pr-3 font-medium">{ing.name}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">
                          {ing.qty_on_hand.toFixed(1)} {ing.unit}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums text-[#5C4B3E]">
                          {ing.reorder_point} {ing.unit}
                        </td>
                        <td className="py-2 text-right font-mono">
                          {ing.shelf_life_days}d
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="border border-[#E2DACD] bg-white p-5 space-y-3">
              <h2 className="font-serif text-xl text-[#1C1714]">
                Latest Day Hourly Queue &amp; Abandonment
              </h2>
              <div className="overflow-x-auto max-h-[260px]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 bg-[#EFECE4] border-b border-[#E2DACD]">
                    <tr className="font-mono uppercase text-[#5C4B3E]">
                      <th className="p-2">Hour</th>
                      <th className="p-2 text-right">Arrivals</th>
                      <th className="p-2 text-right">Served</th>
                      <th className="p-2 text-right">Abandoned</th>
                      <th className="p-2 text-right">Avg Wait</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hourlyQueue.map((q) => (
                      <tr
                        key={`${q.sim_day}-${q.hour_of_day}`}
                        className="border-b border-[#EFECE4]"
                      >
                        <td className="p-2 font-mono">
                          {String(q.hour_of_day).padStart(2, "0")}:00
                        </td>
                        <td className="p-2 text-right font-mono tabular-nums">
                          {q.arrivals}
                        </td>
                        <td className="p-2 text-right font-mono tabular-nums">
                          {q.served}
                        </td>
                        <td className="p-2 text-right font-mono tabular-nums text-[#8A4314]">
                          {q.abandoned}
                        </td>
                        <td className="p-2 text-right font-mono tabular-nums">
                          {q.avg_wait_min.toFixed(1)}m
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Clothing Portal */}
      {brand.sector === "clothing" && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 border border-[#E2DACD] bg-white p-5 space-y-4">
            <div className="flex items-center gap-2 font-serif text-xl text-[#1C1714]">
              <ShoppingBag className="w-5 h-5 text-[#B45F24]" />
              <span>Lookbook Order (Size S/M/L/XL)</span>
            </div>

            {!user && (
              <div className="p-3 border border-[#E2DACD] bg-[#FAF5F0] text-xs text-[#5C4B3E]">
                <Link href="/login" className="underline font-medium text-[#1C1714]">
                  Sign in
                </Link>{" "}
                as a customer to purchase specific size variants.
              </div>
            )}

            <form onSubmit={handlePlaceOrder} className="space-y-3 text-xs">
              <div>
                <label className="block font-mono uppercase text-[#5C4B3E] mb-1">
                  Product &amp; Size Variant
                </label>
                <select
                  value={selectedVariantId}
                  onChange={(e) => setSelectedVariantId(Number(e.target.value))}
                  className="w-full px-2.5 py-2 border border-[#E2DACD] bg-[#F7F4EE]"
                >
                  {clothingVariants.map((v) => (
                    <option key={v.variant_id} value={v.variant_id}>
                      {v.product_name} · Size {v.size_label} ({v.color_name}) —{" "}
                      {fmtUsd(v.effective_price)} · {v.qty_on_hand} left
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-mono uppercase text-[#5C4B3E] mb-1">
                    Channel
                  </label>
                  <select
                    value={channel}
                    onChange={(e) =>
                      setChannel(e.target.value as "delivery" | "in_store")
                    }
                    className="w-full px-2 py-1.5 border border-[#E2DACD] bg-[#F7F4EE]"
                  >
                    <option value="delivery">Delivery (Cairn Courier)</option>
                    <option value="in_store">Flagship In-Store</option>
                  </select>
                </div>
                <div>
                  <label className="block font-mono uppercase text-[#5C4B3E] mb-1">
                    Qty
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={qty}
                    onChange={(e) => setQty(Number(e.target.value))}
                    className="w-full px-2 py-1.5 border border-[#E2DACD] bg-[#F7F4EE] font-mono"
                  />
                </div>
              </div>

              {orderMsg && (
                <div className="p-2.5 border border-emerald-300 bg-emerald-50 font-mono text-emerald-900">
                  {orderMsg}
                </div>
              )}
              {orderErr && (
                <div className="p-2.5 border border-red-300 bg-red-50 font-mono text-red-800">
                  {orderErr}
                </div>
              )}

              <button
                type="submit"
                disabled={!user || submitting}
                className="w-full py-2 bg-[#1C1714] text-[#F7F4EE] font-mono uppercase tracking-wider disabled:opacity-50 cursor-pointer"
              >
                {submitting ? "Processing..." : "Purchase Garment"}
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 border border-[#E2DACD] bg-white p-5 space-y-3">
            <h2 className="font-serif text-xl text-[#1C1714]">
              Size Inventory &amp; Return Rate Performance
            </h2>
            <div className="overflow-x-auto max-h-[360px]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-[#EFECE4] border-b border-[#E2DACD]">
                  <tr className="font-mono uppercase text-[#5C4B3E]">
                    <th className="p-2">Product</th>
                    <th className="p-2">Size</th>
                    <th className="p-2 text-right">Stock</th>
                    <th className="p-2 text-right">Sold</th>
                    <th className="p-2 text-right">Returns</th>
                    <th className="p-2 text-right">Ret %</th>
                  </tr>
                </thead>
                <tbody>
                  {clothingVariants.map((v) => (
                    <tr key={v.variant_id} className="border-b border-[#EFECE4]">
                      <td className="p-2 font-medium">{v.product_name}</td>
                      <td className="p-2 font-mono">{v.size_label}</td>
                      <td className="p-2 text-right font-mono tabular-nums">
                        {v.qty_on_hand}
                      </td>
                      <td className="p-2 text-right font-mono tabular-nums">
                        {v.units_sold}
                      </td>
                      <td className="p-2 text-right font-mono tabular-nums text-[#8A4314]">
                        {v.return_count}
                      </td>
                      <td className="p-2 text-right font-mono tabular-nums">
                        {v.return_rate_pct.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Logistics Portal */}
      {brand.sector === "logistics" && (
        <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="border border-[#E2DACD] bg-white p-5 space-y-3">
            <div className="flex items-center gap-2 font-serif text-xl text-[#1C1714]">
              <Truck className="w-5 h-5 text-[#B45F24]" />
              <span>Inter-Company SLA Impact by Subsidiary</span>
            </div>
            <div className="overflow-x-auto max-h-[340px]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-[#EFECE4] border-b border-[#E2DACD]">
                  <tr className="font-mono uppercase text-[#5C4B3E]">
                    <th className="p-2">Day</th>
                    <th className="p-2">Sender</th>
                    <th className="p-2 text-right">Parcels</th>
                    <th className="p-2 text-right">On-Time %</th>
                    <th className="p-2 text-right">Avg CSAT</th>
                  </tr>
                </thead>
                <tbody>
                  {slaImpacts.map((s, idx) => (
                    <tr
                      key={`${s.sim_day}-${s.sender_slug ?? "ext"}-${idx}`}
                      className="border-b border-[#EFECE4]"
                    >
                      <td className="p-2 font-mono">
                        D{String(s.sim_day).padStart(3, "0")}
                      </td>
                      <td className="p-2 font-medium">
                        {s.sender_slug ?? "External 3PL"}
                      </td>
                      <td className="p-2 text-right font-mono tabular-nums">
                        {s.delivery_shipments}
                      </td>
                      <td className="p-2 text-right font-mono tabular-nums">
                        {s.on_time_pct.toFixed(1)}%
                      </td>
                      <td className="p-2 text-right font-mono tabular-nums">
                        {s.avg_sender_satisfaction
                          ? s.avg_sender_satisfaction.toFixed(2)
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="border border-[#E2DACD] bg-white p-5 space-y-3">
            <h2 className="font-serif text-xl text-[#1C1714]">
              Recent Dispatch Log
            </h2>
            <div className="overflow-x-auto max-h-[340px]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-[#EFECE4] border-b border-[#E2DACD]">
                  <tr className="font-mono uppercase text-[#5C4B3E]">
                    <th className="p-2">Scope</th>
                    <th className="p-2">Sender</th>
                    <th className="p-2 text-right">Fee</th>
                    <th className="p-2 text-right">Time / SLA</th>
                    <th className="p-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {shipments.map((sh) => (
                    <tr key={sh.id} className="border-b border-[#EFECE4]">
                      <td className="p-2 font-mono uppercase">
                        {sh.is_intercompany ? "Internal" : "Ext 3PL"}
                      </td>
                      <td className="p-2">{sh.sender_slug ?? "3PL Client"}</td>
                      <td className="p-2 text-right font-mono tabular-nums">
                        {fmtUsd(sh.shipping_fee)}
                      </td>
                      <td className="p-2 text-right font-mono tabular-nums">
                        {sh.actual_min}m / {sh.sla_target_min}m
                      </td>
                      <td className="p-2 text-right font-mono">
                        <span
                          className={
                            sh.is_late ? "text-red-700" : "text-emerald-800"
                          }
                        >
                          {sh.is_late ? "LATE" : "ON TIME"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Commercial Bank Portal */}
      {brand.sector === "banking" && (
        <section className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="border border-[#E2DACD] bg-white p-5 space-y-3">
              <div className="flex items-center gap-2 font-serif text-xl text-[#1C1714]">
                <Landmark className="w-5 h-5 text-[#B45F24]" />
                <span>Credit Risk Cohorts (Prime · Standard · Subprime)</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2DACD] font-mono uppercase text-[#5C4B3E]">
                      <th className="py-2 pr-3">Tier</th>
                      <th className="py-2 pr-3 text-right">Loans</th>
                      <th className="py-2 pr-3 text-right">Outstanding</th>
                      <th className="py-2 pr-3 text-right">Avg APY</th>
                      <th className="py-2 text-right">NPL %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {creditCohorts.map((c) => (
                      <tr
                        key={`${c.loan_scope}-${c.risk_tier}`}
                        className="border-b border-[#EFECE4]"
                      >
                        <td className="py-2 pr-3 font-medium">{c.risk_tier}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">
                          {c.loan_count}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">
                          {fmtUsd(c.total_outstanding)}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">
                          {c.avg_apy_pct.toFixed(2)}%
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums text-[#8A4314]">
                          {c.npl_ratio_pct.toFixed(2)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="border border-[#E2DACD] bg-white p-5 space-y-3">
              <h2 className="font-serif text-xl text-[#1C1714]">
                Treasury &amp; External Deposit Accounts
              </h2>
              <div className="overflow-x-auto max-h-[280px]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 bg-[#EFECE4] border-b border-[#E2DACD]">
                    <tr className="font-mono uppercase text-[#5C4B3E]">
                      <th className="p-2">Owner</th>
                      <th className="p-2">Scope</th>
                      <th className="p-2 text-right">APY</th>
                      <th className="p-2 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bankAccounts.map((a) => (
                      <tr key={a.account_code} className="border-b border-[#EFECE4]">
                        <td className="p-2 font-medium">{a.owner_name}</td>
                        <td className="p-2 font-mono text-[#5C4B3E]">
                          {a.account_scope}
                        </td>
                        <td className="p-2 text-right font-mono tabular-nums">
                          {(a.interest_rate_apy * 100).toFixed(2)}%
                        </td>
                        <td className="p-2 text-right font-mono tabular-nums">
                          {fmtUsd(a.balance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="border border-[#E2DACD] bg-white p-5 space-y-3">
            <h2 className="font-serif text-xl text-[#1C1714]">
              Commercial &amp; SME Loan Book
            </h2>
            <div className="overflow-x-auto max-h-[280px]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-[#EFECE4] border-b border-[#E2DACD]">
                  <tr className="font-mono uppercase text-[#5C4B3E]">
                    <th className="p-2">Code</th>
                    <th className="p-2">Borrower</th>
                    <th className="p-2">Risk Tier</th>
                    <th className="p-2 text-right">APY</th>
                    <th className="p-2 text-right">Outstanding</th>
                    <th className="p-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {bankLoans.map((ln) => (
                    <tr key={ln.loan_code} className="border-b border-[#EFECE4]">
                      <td className="p-2 font-mono">{ln.loan_code}</td>
                      <td className="p-2 font-medium">{ln.borrower_name}</td>
                      <td className="p-2 font-mono">{ln.risk_tier}</td>
                      <td className="p-2 text-right font-mono tabular-nums">
                        {(ln.interest_rate_apy * 100).toFixed(2)}%
                      </td>
                      <td className="p-2 text-right font-mono tabular-nums">
                        {fmtUsd(ln.outstanding_balance)}
                      </td>
                      <td className="p-2 text-right font-mono uppercase">
                        {ln.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Recent P&L History */}
      <section className="border border-[#E2DACD] bg-white p-5 space-y-3">
        <h2 className="font-serif text-xl text-[#1C1714]">
          Daily P&amp;L Ledger Summary — {brand.brand_name}
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E2DACD] font-mono uppercase text-[#5C4B3E]">
                <th className="py-2 pr-3">Day</th>
                <th className="py-2 pr-3 text-right">Volume</th>
                <th className="py-2 pr-3 text-right">Net Rev</th>
                <th className="py-2 pr-3 text-right">COGS</th>
                <th className="py-2 pr-3 text-right">Labor</th>
                <th className="py-2 pr-3 text-right">Net Profit</th>
                <th className="py-2 text-right">Ending Cash</th>
              </tr>
            </thead>
            <tbody>
              {pnlHistory.map((row) => (
                <tr key={row.sim_day} className="border-b border-[#EFECE4]">
                  <td className="py-2 pr-3 font-mono">
                    D{String(row.sim_day).padStart(3, "0")}
                  </td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">
                    {row.orders_count}
                  </td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">
                    {fmtUsd(row.net_revenue)}
                  </td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">
                    {fmtUsd(row.cogs)}
                  </td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">
                    {fmtUsd(row.labor_cost)}
                  </td>
                  <td
                    className={`py-2 pr-3 text-right font-mono font-semibold tabular-nums ${
                      row.net_profit >= 0 ? "text-emerald-800" : "text-red-700"
                    }`}
                  >
                    {fmtUsd(row.net_profit)}
                  </td>
                  <td className="py-2 text-right font-mono tabular-nums">
                    {fmtUsd(row.ending_cash)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
