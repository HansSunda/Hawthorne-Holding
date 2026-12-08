"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShoppingBag, Plus, Minus, CheckCircle2, AlertCircle, LogIn } from "lucide-react";
import {
  SectorDigitalTwin,
  type ManualOrderVisual,
} from "@/components/SectorDigitalTwin";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type { BrandTheme } from "@/lib/brandThemes";
import type { LiveEventRow, StockHealthItem } from "@/lib/brandQueries";
import type { AuthUser, BusinessSummary, DailyPnlRow, HoldingClock } from "@/lib/types";

interface BrandStorefrontViewProps {
  user: AuthUser | null;
  brand: BusinessSummary;
  clock: HoldingClock | null;
  theme: BrandTheme;
  isReconciled: boolean;
  latestDayPnl: DailyPnlRow | null;
  products: Array<{
    id: number;
    sku: string;
    name: string;
    category: string;
    base_price: number;
    effective_price: number;
  }>;
  clothingVariants: Array<{
    variant_id: number;
    product_id: number;
    product_sku: string;
    product_name: string;
    size_label: "S" | "M" | "L" | "XL";
    color_name: string;
    qty_on_hand: number;
    days_on_hand: number;
    effective_price: number;
    units_sold: number;
    return_count: number;
    return_rate_pct: number;
  }>;
  stockItems: StockHealthItem[];
  liveEvents: LiveEventRow[];
  activePatronsCount: number;
}

function fmtUsd(val: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

export function BrandStorefrontView({
  user,
  brand,
  clock,
  theme,
  isReconciled,
  latestDayPnl,
  products,
  clothingVariants,
  stockItems,
  liveEvents,
  activePatronsCount,
}: BrandStorefrontViewProps) {
  const router = useRouter();
  const { locale, t, fmtUsd: localeUsd, fmtNum: localeNum, fmtDate } = useI18n();
  const [catFilter, setCatFilter] = useState<string>("all");
  const [cart, setCart] = useState<Record<number, number>>({});
  const [variantCart, setVariantCart] = useState<Record<number, number>>({});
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
  const [receipt, setReceipt] = useState<{
    orderId: number;
    totalPaid: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [manualSignal, setManualSignal] = useState<ManualOrderVisual | null>(
    null
  );

  const isCommerce =
    brand.sector === "coffee" ||
    brand.sector === "restaurant" ||
    brand.sector === "clothing";

  const categories = Array.from(new Set(products.map((p) => p.category)));
  const filteredProducts = products.filter((p) =>
    catFilter === "all" ? true : p.category === catFilter
  );

  const selectedEntries =
    brand.sector === "clothing"
      ? Object.entries(variantCart)
          .map(([vid, q]) => {
            const v = clothingVariants.find((x) => x.variant_id === Number(vid));
            return v && q > 0 ? { v, q } : null;
          })
          .filter(Boolean)
      : Object.entries(cart)
          .map(([pid, q]) => {
            const p = products.find((x) => x.id === Number(pid));
            return p && q > 0 ? { p, q } : null;
          })
          .filter(Boolean);

  const cartTotal =
    brand.sector === "clothing"
      ? Object.entries(variantCart).reduce((s, [vid, q]) => {
          const v = clothingVariants.find((x) => x.variant_id === Number(vid));
          return s + (v ? v.effective_price * q : 0);
        }, 0)
      : Object.entries(cart).reduce((s, [pid, q]) => {
          const p = products.find((x) => x.id === Number(pid));
          return s + (p ? p.effective_price * q : 0);
        }, 0);

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (selectedEntries.length === 0) return;
    setSubmitting(true);
    setErrorMsg(null);
    setReceipt(null);

    try {
      const firstEntry =
        brand.sector === "clothing"
          ? (() => {
              const firstVid = Number(Object.keys(variantCart)[0]);
              const v = clothingVariants.find((x) => x.variant_id === firstVid)!;
              return {
                productId: v.product_id,
                variantId: v.variant_id,
                quantity: variantCart[firstVid],
                label: `${v.product_name} (${v.size_label})`,
              };
            })()
          : (() => {
              const firstPid = Number(Object.keys(cart)[0]);
              const p = products.find((x) => x.id === firstPid)!;
              return {
                productId: p.id,
                variantId: null,
                quantity: cart[firstPid],
                label: p.name,
              };
            })();

      const res = await fetch(`/api/brands/${brand.slug}/order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: firstEntry.productId,
          variantId: firstEntry.variantId,
          quantity: firstEntry.quantity,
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
        setErrorMsg(data.error ?? "Unable to complete order.");
        return;
      }

      setReceipt({
        orderId: data.orderId ?? 0,
        totalPaid: data.totalPaid ?? cartTotal,
      });
      setManualSignal({
        id: data.orderId ?? Date.now(),
        label: `LIVE-${data.orderId ?? "WEB"}`,
        actor: user?.display_name ?? "Guest",
        detail: `${firstEntry.quantity}× ${firstEntry.label}`,
        amount: data.totalPaid ?? cartTotal,
      });
      setCart({});
      setVariantCart({});
      router.refresh();
    } catch {
      setErrorMsg("Network error submitting order.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      {/* Editorial Band (Matches Screenshot #1) */}
      <section
        className="border-b"
        style={{ backgroundColor: theme.headerBg, borderColor: theme.border }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <div
                className="flex flex-wrap items-center gap-2.5 text-xs font-mono uppercase tracking-[0.14em] mb-2"
                style={{ color: theme.muted }}
              >
                <span>{theme.eyebrow}</span>
                <span>·</span>
                <span>{clock?.sim_date ? fmtDate(clock.sim_date) : "2026-03-02"}</span>
                <span>·</span>
                <span
                  className={
                    isReconciled
                      ? "text-[#235E45] font-semibold"
                      : "text-[#B5382A] font-semibold"
                  }
                >
                  {isReconciled ? `${t.home.reconciledLabel} ✓` : t.common.status}
                </span>
              </div>
              <h1 className="font-serif text-3xl sm:text-4xl tracking-tight leading-[1.1]">
                {theme.headline}
              </h1>
              <p
                className="mt-2.5 text-sm leading-relaxed"
                style={{ color: theme.muted }}
              >
                {theme.subtitle}
              </p>
            </div>

            <div
              className="grid grid-cols-2 sm:grid-cols-4 gap-5 border-t lg:border-t-0 lg:border-l pt-4 lg:pt-0 lg:pl-7 shrink-0"
              style={{ borderColor: theme.border }}
            >
              <div>
                <div
                  className="text-[11px] font-mono uppercase tracking-wider"
                  style={{ color: theme.muted }}
                >
                  {locale === "id" ? "Pend. Hari Terakhir" : "Latest Day Rev"}
                </div>
                <div className="mt-1 font-mono text-xl font-semibold tabular-nums">
                  {localeUsd(latestDayPnl?.net_revenue ?? 0)}
                </div>
              </div>
              <div>
                <div
                  className="text-[11px] font-mono uppercase tracking-wider"
                  style={{ color: theme.muted }}
                >
                  {brand.sector === "clothing"
                    ? (locale === "id" ? "SKU Ukuran" : "Size SKUs")
                    : isCommerce
                    ? (locale === "id" ? "Menu Tersedia" : "Menu In Stock")
                    : (locale === "id" ? "Metrik Terpantau" : "Tracked Metrics")}
                </div>
                <div className="mt-1 font-mono text-xl font-semibold tabular-nums">
                  {brand.sector === "clothing"
                    ? `${clothingVariants.filter((v) => v.qty_on_hand > 0).length}/${clothingVariants.length}`
                    : isCommerce
                    ? `${products.length}/${products.length}`
                    : stockItems.length}
                </div>
              </div>
              <div>
                <div
                  className="text-[11px] font-mono uppercase tracking-wider"
                  style={{ color: theme.muted }}
                >
                  {t.home.ordersOrVolume}
                </div>
                <div className="mt-1 font-mono text-xl font-semibold tabular-nums">
                  {localeNum(latestDayPnl?.orders_count ?? 0)}
                </div>
              </div>
              <div>
                <div
                  className="text-[11px] font-mono uppercase tracking-wider"
                  style={{ color: theme.muted }}
                >
                  {brand.sector === "logistics"
                    ? (locale === "id" ? "Pengemudi Aktif" : "Active Drivers")
                    : brand.sector === "banking"
                    ? (locale === "id" ? "Kohort Kredit" : "Loan Cohorts")
                    : t.home.sharedCustomers}
                </div>
                <div className="mt-1 font-mono text-xl font-semibold tabular-nums">
                  {activePatronsCount}
                </div>
              </div>
            </div>
          </div>

          <SectorDigitalTwin
            slug={brand.slug}
            brandName={brand.brand_name}
            subSector={brand.sub_sector}
            sector={brand.sector}
            simDay={clock?.current_sim_day ?? brand.current_sim_day}
            simDate={clock?.sim_date ?? "2026-03-02"}
            isRunning={Boolean(clock?.is_running)}
            theme={theme}
            events={liveEvents}
            stockItems={stockItems}
            manualOrderSignal={manualSignal}
          />
        </div>
      </section>

      {/* Main Content Below Canvas: Menu / Lookbook / Dispatch / Banking Ledger */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {isCommerce ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            <div className="lg:col-span-8">
              <div
                className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b"
                style={{ borderColor: theme.border }}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  {brand.sector === "clothing" ? (
                    <span className="text-xs font-mono uppercase tracking-wider">
                      Available Size SKUs (S / M / L / XL)
                    </span>
                  ) : (
                    ["all", ...categories].map((cat) => {
                      const active = catFilter === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCatFilter(cat)}
                          className="px-3.5 py-1.5 text-xs font-mono uppercase tracking-wider border transition-colors cursor-pointer"
                          style={
                            active
                              ? {
                                  backgroundColor: theme.ink,
                                  color: theme.bg,
                                  borderColor: theme.ink,
                                }
                              : {
                                  backgroundColor: "transparent",
                                  color: theme.muted,
                                  borderColor: theme.border,
                                }
                          }
                        >
                          {cat === "all" ? "All Items" : cat}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {brand.sector === "clothing" ? (
                <div className="divide-y" style={{ borderColor: theme.border }}>
                  {clothingVariants.map((v) => {
                    const count = variantCart[v.variant_id] ?? 0;
                    return (
                      <div
                        key={v.variant_id}
                        className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div>
                          <div className="flex flex-wrap items-baseline gap-2.5">
                            <h3 className="font-serif text-lg">
                              {v.product_name}
                            </h3>
                            <span
                              className="text-xs font-mono uppercase"
                              style={{ color: theme.accent }}
                            >
                              Size {v.size_label} · {v.color_name}
                            </span>
                            <span className="text-[11px] font-mono text-[#235E45]">
                              {v.qty_on_hand} in stock
                            </span>
                          </div>
                          <div
                            className="text-xs font-mono mt-0.5"
                            style={{ color: theme.muted }}
                          >
                            {v.units_sold} sold · {v.return_rate_pct.toFixed(1)}% return rate
                          </div>
                        </div>

                        <div className="flex items-center gap-4">
                          <span className="font-mono text-base font-semibold tabular-nums">
                            {fmtUsd(v.effective_price)}
                          </span>
                          <div className="flex items-center border bg-white" style={{ borderColor: theme.border }}>
                            <button
                              type="button"
                              onClick={() =>
                                setVariantCart((prev) => ({
                                  ...prev,
                                  [v.variant_id]: Math.max(0, (prev[v.variant_id] ?? 0) - 1),
                                }))
                              }
                              className="p-2 hover:bg-black/5 cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-8 text-center font-mono text-xs">
                              {count}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setVariantCart((prev) => ({
                                  [v.variant_id]: Math.min(v.qty_on_hand, (prev[v.variant_id] ?? 0) + 1),
                                }))
                              }
                              className="p-2 hover:bg-black/5 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="divide-y" style={{ borderColor: theme.border }}>
                  {filteredProducts.map((item) => {
                    const count = cart[item.id] ?? 0;
                    return (
                      <div
                        key={item.id}
                        className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div>
                          <div className="flex flex-wrap items-baseline gap-2.5">
                            <h3 className="font-serif text-xl">{item.name}</h3>
                            <span
                              className="text-[11px] font-mono uppercase tracking-wider"
                              style={{ color: theme.muted }}
                            >
                              {item.category}
                            </span>
                            <span className="text-[11px] font-mono text-[#235E45]">
                              Available
                            </span>
                          </div>
                          <div
                            className="mt-1 text-xs font-mono"
                            style={{ color: theme.muted }}
                          >
                            SKU {item.sku} · Base {fmtUsd(item.base_price)}
                          </div>
                        </div>

                        <div className="flex items-center gap-4">
                          <span className="font-mono text-lg font-semibold tabular-nums">
                            {fmtUsd(item.effective_price)}
                          </span>
                          <div className="flex items-center border bg-white" style={{ borderColor: theme.border }}>
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) => ({
                                  ...prev,
                                  [item.id]: Math.max(0, (prev[item.id] ?? 0) - 1),
                                }))
                              }
                              className="p-2 hover:bg-black/5 cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-8 text-center font-mono text-xs">
                              {count}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) => ({
                                  ...prev,
                                  [item.id]: Math.min(10, (prev[item.id] ?? 0) + 1),
                                }))
                              }
                              className="p-2 hover:bg-black/5 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right: Counter Order Ticket */}
            <aside
              className="lg:col-span-4 border bg-white p-6 space-y-5 lg:sticky lg:top-24"
              style={{ borderColor: theme.border }}
            >
              <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: theme.border }}>
                <div className="flex items-center gap-2 font-serif text-xl">
                  <ShoppingBag className="w-5 h-5" style={{ color: theme.accent }} />
                  <span>Counter Ticket</span>
                </div>
                <span className="text-xs font-mono" style={{ color: theme.muted }}>
                  DAY {clock?.current_sim_day ?? 0}
                </span>
              </div>

              {!user && (
                <div
                  className="p-3 border text-xs flex items-center justify-between gap-2"
                  style={{ backgroundColor: theme.surfaceMuted, borderColor: theme.border }}
                >
                  <span style={{ color: theme.muted }}>Sign in to place live POS orders.</span>
                  <Link
                    href="/login"
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-white font-mono uppercase text-[11px]"
                    style={{ backgroundColor: theme.ink }}
                  >
                    <LogIn className="w-3 h-3" />
                    Sign In
                  </Link>
                </div>
              )}

              <form onSubmit={handleCheckout} className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-mono uppercase mb-1" style={{ color: theme.muted }}>
                      Channel
                    </label>
                    <select
                      value={channel}
                      onChange={(e) =>
                        setChannel(
                          e.target.value as "in_store" | "dine_in" | "pickup" | "delivery"
                        )
                      }
                      className="w-full px-2.5 py-1.5 border bg-[#F7F4EE]"
                      style={{ borderColor: theme.border }}
                    >
                      <option value={brand.sector === "restaurant" ? "dine_in" : "in_store"}>
                        {brand.sector === "restaurant" ? "Dine-In" : "In-Store"}
                      </option>
                      <option value="pickup">Pickup</option>
                      <option value="delivery">Delivery (Cairn)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono uppercase mb-1" style={{ color: theme.muted }}>
                      Payment
                    </label>
                    <select
                      value={paymentMethod}
                      onChange={(e) =>
                        setPaymentMethod(
                          e.target.value as "card" | "digital_wallet" | "cash"
                        )
                      }
                      className="w-full px-2.5 py-1.5 border bg-[#F7F4EE]"
                      style={{ borderColor: theme.border }}
                    >
                      <option value="card">Card (MDR)</option>
                      <option value="digital_wallet">Wallet</option>
                      <option value="cash">Cash</option>
                    </select>
                  </div>
                </div>

                <div className="border-t pt-3 flex items-center justify-between font-mono text-sm" style={{ borderColor: theme.border }}>
                  <span>Subtotal</span>
                  <span className="font-semibold tabular-nums">{fmtUsd(cartTotal)}</span>
                </div>

                {receipt && (
                  <div className="p-3 border border-emerald-300 bg-emerald-50 text-emerald-900 font-mono flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Order #{receipt.orderId} posted ({fmtUsd(receipt.totalPaid)})</span>
                  </div>
                )}

                {errorMsg && (
                  <div className="p-3 border border-red-300 bg-red-50 text-red-800 font-mono flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!user || selectedEntries.length === 0 || submitting}
                  className="w-full py-2.5 text-white font-mono uppercase tracking-wider disabled:opacity-40 cursor-pointer"
                  style={{ backgroundColor: theme.ink }}
                >
                  {submitting ? t.common.saving : t.storefront.checkoutBtn}
                </button>
              </form>
            </aside>
          </div>
        ) : (
          /* Logistics & Commercial Banking Live Operational Schedule */
          <div className="border bg-white p-6 space-y-4" style={{ borderColor: theme.border }}>
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-2xl">
                {t.storefront.recentActivity}
              </h2>
              <Link
                href={`/brands/${brand.slug}/ops`}
                className="text-xs font-mono uppercase underline"
                style={{ color: theme.accent }}
              >
                {t.nav.operations} →
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b font-mono uppercase" style={{ borderColor: theme.border, color: theme.muted }}>
                    <th className="py-2 pr-3">Ref</th>
                    <th className="py-2 pr-3">Day</th>
                    <th className="py-2 pr-3">Counterparty</th>
                    <th className="py-2 pr-3">Detail</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {liveEvents.slice(0, 15).map((ev) => (
                    <tr key={ev.id} className="border-b" style={{ borderColor: theme.headerBg }}>
                      <td className="py-2 pr-3 font-mono">{ev.label}</td>
                      <td className="py-2 pr-3 font-mono">D{String(ev.sim_day).padStart(3, "0")}</td>
                      <td className="py-2 pr-3 font-medium">{ev.actor}</td>
                      <td className="py-2 pr-3">{ev.detail}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{fmtUsd(ev.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
