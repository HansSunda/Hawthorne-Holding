import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { checkDatabaseHealth, getSql } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import { BrandLogo } from "@/components/BrandLogo";
import type { BusinessSummary, HoldingClock, SectorType } from "@/lib/types";

export const dynamic = "force-dynamic";

function formatUsd(val: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(val);
}

const SECTOR_ORDER: SectorType[] = [
  "coffee",
  "restaurant",
  "clothing",
  "logistics",
  "banking",
];

const SECTOR_LABELS: Record<SectorType, string> = {
  coffee: "Specialty & Commuter Coffee (Shared Pool)",
  restaurant: "Hospitality & Delivery Dining",
  clothing: "Apparel & Capsule Retail",
  logistics: "Inter-Company & 3PL Logistics",
  banking: "Commercial & Merchant Banking",
};

interface BrandCumPerf {
  business_id: number;
  total_orders: number;
  cum_net_revenue: number;
  cum_net_profit: number;
}

export default async function HomePage() {
  const [user, health] = await Promise.all([
    getCurrentUser(),
    checkDatabaseHealth(),
  ]);
  const sql = getSql();

  const [
    clockRows,
    bizRows,
    customerCountRows,
    bankRatioRows,
    fleetRows,
    holdingPerfRows,
    brandPerfRows,
  ] = await Promise.all([
    sql`SELECT current_sim_day, sim_date::text AS sim_date, is_running FROM sim_global_clock WHERE id = 1 LIMIT 1`,
    sql`
      SELECT
        id, slug, brand_name, sector, sub_sector, tagline, status,
        current_sim_day, opening_cash::float8 AS opening_cash,
        cash_balance::float8 AS cash_balance, credit_limit::float8 AS credit_limit
      FROM businesses
      ORDER BY id ASC
    `,
    sql`SELECT COUNT(*)::int AS cnt FROM market_customers`,
    sql`
      SELECT
        total_deposits::float8 AS total_deposits,
        total_loans::float8 AS total_loans,
        nim_pct::float8 AS nim_pct,
        ldr_pct::float8 AS ldr_pct,
        npl_ratio_pct::float8 AS npl_ratio_pct
      FROM bank_daily_ratios
      ORDER BY sim_day DESC
      LIMIT 1
    `,
    sql`
      SELECT on_time_rate_pct::float8 AS on_time_rate_pct, total_dispatched
      FROM fleet_daily_capacity
      ORDER BY sim_day DESC
      LIMIT 1
    `,
    sql`
      SELECT
        COALESCE(SUM(total_orders), 0)::int AS total_orders,
        COALESCE(SUM(standalone_net_revenue), 0)::float8 AS cum_standalone_rev,
        COALESCE(SUM(intercompany_eliminated_revenue), 0)::float8 AS cum_elim_rev,
        COALESCE(MAX(ABS(elimination_variance)), 0)::float8 AS max_elim_variance,
        COALESCE(SUM(consolidated_net_revenue), 0)::float8 AS cum_net_revenue,
        COALESCE(SUM(consolidated_net_profit), 0)::float8 AS cum_net_profit,
        COALESCE(MAX(total_abs_drift), 0)::float8 AS max_abs_drift
      FROM v_holding_consolidated_daily
    `,
    sql`
      SELECT
        business_id,
        COALESCE(SUM(orders_count), 0)::int AS total_orders,
        COALESCE(SUM(net_revenue), 0)::float8 AS cum_net_revenue,
        COALESCE(SUM(net_profit), 0)::float8 AS cum_net_profit
      FROM daily_business_pnl
      GROUP BY business_id
    `,
  ]);

  const clock = (clockRows[0] as HoldingClock | undefined) ?? null;
  const businesses = bizRows as BusinessSummary[];
  const consolidatedCash = businesses.reduce(
    (sum, b) => sum + b.cash_balance,
    0
  );
  const customerCount =
    (customerCountRows[0] as { cnt: number } | undefined)?.cnt ?? 0;

  const bankRatio = (bankRatioRows[0] as
    | {
        total_deposits: number;
        total_loans: number;
        nim_pct: number;
        ldr_pct: number;
        npl_ratio_pct: number;
      }
    | undefined) ?? {
    total_deposits: 0,
    total_loans: 0,
    nim_pct: 0,
    ldr_pct: 0,
    npl_ratio_pct: 0,
  };

  const latestFleet = (fleetRows[0] as
    | { on_time_rate_pct: number; total_dispatched: number }
    | undefined) ?? { on_time_rate_pct: 100, total_dispatched: 0 };

  const holdingPerf = (holdingPerfRows[0] as
    | {
        total_orders: number;
        cum_standalone_rev: number;
        cum_elim_rev: number;
        max_elim_variance: number;
        cum_net_revenue: number;
        cum_net_profit: number;
        max_abs_drift: number;
      }
    | undefined) ?? {
    total_orders: 0,
    cum_standalone_rev: 0,
    cum_elim_rev: 0,
    max_elim_variance: 0,
    cum_net_revenue: 0,
    cum_net_profit: 0,
    max_abs_drift: 0,
  };

  const perfByBizId = new Map<number, BrandCumPerf>();
  for (const row of brandPerfRows as BrandCumPerf[]) {
    perfByBizId.set(row.business_id, row);
  }

  return (
    <AppShell user={user} clock={clock} consolidatedCash={consolidatedCash}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Hero */}
        <section className="border border-[#E2DACD] bg-white p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-mono uppercase tracking-[0.14em] text-[#B45F24]">
              Consolidated Multi-Sector Holding Command Center
            </div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 border border-[#E2DACD] bg-[#F7F4EE] text-xs font-mono">
              <span className="h-2 w-2 rounded-full bg-emerald-700" />
              RECONCILED · DRIFT {holdingPerf.max_abs_drift.toFixed(4)} · ELIM VAR{" "}
              {holdingPerf.max_elim_variance.toFixed(4)}
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-3.5">
                <BrandLogo slug="holding" size={42} className="shrink-0" />
                <h1 className="font-serif text-3xl sm:text-4xl tracking-tight text-[#1C1714]">
                  Hawthorne &amp; Co. Holdings
                </h1>
              </div>
              <p className="text-sm sm:text-base text-[#5C4B3E] max-w-3xl leading-relaxed">
                All 9 subsidiaries live across 5 sectors ({customerCount} shared
                customers), inter-company dispatch via Cairn Courier Co. (
                {latestFleet.on_time_rate_pct.toFixed(1)}% latest SLA), and
                merchant/SME banking via Sterling &amp; Vale Bank.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/live-floor"
                className="px-4 py-2 border border-[#B45F24] text-[#B45F24] bg-[#FAF5F0] text-xs font-mono uppercase tracking-wider hover:bg-[#B45F24] hover:text-white transition-colors"
              >
                Live Floor (9 Twins)
              </Link>
              <Link
                href="/ops"
                className="px-4 py-2 bg-[#1C1714] text-[#F7F4EE] text-xs font-mono uppercase tracking-wider hover:bg-[#332A24]"
              >
                Operations &amp; Sim
              </Link>
              <Link
                href="/sql-lab"
                className="px-4 py-2 border border-[#1C1714] text-[#1C1714] text-xs font-mono uppercase tracking-wider hover:bg-[#EFECE4]"
              >
                SQL Lab
              </Link>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
            <div className="border border-[#E2DACD] bg-[#F7F4EE] p-4">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#5C4B3E]">
                Consolidated Net Revenue
              </div>
              <div className="mt-1 font-serif text-2xl font-medium tabular-nums text-[#1C1714]">
                {formatUsd(holdingPerf.cum_net_revenue)}
              </div>
              <div className="mt-1 text-[11px] font-mono text-[#5C4B3E]">
                Standalone {formatUsd(holdingPerf.cum_standalone_rev)} −{" "}
                {formatUsd(holdingPerf.cum_elim_rev)} IC elim.
              </div>
            </div>

            <div className="border border-[#E2DACD] bg-[#F7F4EE] p-4">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#5C4B3E]">
                Consolidated Net Profit
              </div>
              <div
                className={`mt-1 font-serif text-2xl font-medium tabular-nums ${
                  holdingPerf.cum_net_profit >= 0
                    ? "text-[#1C1714]"
                    : "text-red-700"
                }`}
              >
                {formatUsd(holdingPerf.cum_net_profit)}
              </div>
              <div className="mt-1 text-[11px] font-mono text-[#5C4B3E]">
                Day {clock?.current_sim_day ?? 0} cash: {formatUsd(consolidatedCash)}
              </div>
            </div>

            <div className="border border-[#E2DACD] bg-[#F7F4EE] p-4">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#5C4B3E]">
                Cairn Courier On-Time SLA
              </div>
              <div className="mt-1 font-serif text-2xl font-medium tabular-nums text-[#1C1714]">
                {latestFleet.on_time_rate_pct.toFixed(1)}%
              </div>
              <div className="mt-1 text-[11px] font-mono text-[#5C4B3E]">
                Latest day: {latestFleet.total_dispatched} parcels dispatched
              </div>
            </div>

            <div className="border border-[#E2DACD] bg-[#F7F4EE] p-4">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#5C4B3E]">
                Sterling &amp; Vale Bank
              </div>
              <div className="mt-1 font-serif text-2xl font-medium tabular-nums text-[#1C1714]">
                NIM {bankRatio.nim_pct.toFixed(2)}%
              </div>
              <div className="mt-1 text-[11px] font-mono text-[#5C4B3E]">
                LDR {bankRatio.ldr_pct.toFixed(1)}% · NPL {bankRatio.npl_ratio_pct.toFixed(2)}%
              </div>
            </div>
          </div>
        </section>

        {/* Subsidiaries grouped by sector */}
        <section className="space-y-6">
          {SECTOR_ORDER.map((sector) => {
            const sectorBrands = businesses.filter((b) => b.sector === sector);
            if (sectorBrands.length === 0) return null;
            return (
              <div key={sector} className="space-y-3">
                <div className="flex items-baseline justify-between border-b border-[#E2DACD] pb-2">
                  <h2 className="font-serif text-xl tracking-tight text-[#1C1714]">
                    {SECTOR_LABELS[sector]}
                  </h2>
                  <span className="text-xs font-mono uppercase tracking-wider text-[#5C4B3E]">
                    {sectorBrands.length}{" "}
                    {sectorBrands.length === 1 ? "Entity" : "Entities"}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {sectorBrands.map((brand) => {
                    const perf = perfByBizId.get(brand.id);
                    return (
                      <Link
                        key={brand.id}
                        href={`/brands/${brand.slug}`}
                        className="group border border-[#E2DACD] bg-white p-5 flex flex-col justify-between gap-4 hover:border-[#1C1714] transition-colors"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs font-mono uppercase tracking-wider">
                            <span className="text-[#B45F24]">
                              {brand.sub_sector}
                            </span>
                            <span className="text-[#5C4B3E] group-hover:text-[#1C1714]">
                              /{brand.slug} →
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5">
                            <BrandLogo slug={brand.slug} size={28} className="shrink-0" />
                            <div className="font-serif text-xl font-medium text-[#1C1714]">
                              {brand.brand_name}
                            </div>
                          </div>
                          <p className="text-xs text-[#5C4B3E] leading-relaxed">
                            {brand.tagline}
                          </p>
                        </div>

                        <div className="space-y-2 pt-3 border-t border-[#EFECE4] text-xs font-mono tabular-nums">
                          {perf ? (
                            <div className="flex items-center justify-between text-[#1C1714]">
                              <span>REV {formatUsd(perf.cum_net_revenue)}</span>
                              <span
                                className={
                                  perf.cum_net_profit >= 0
                                    ? "text-emerald-800 font-semibold"
                                    : "text-red-700 font-semibold"
                                }
                              >
                                P&amp;L {formatUsd(perf.cum_net_profit)}
                              </span>
                            </div>
                          ) : (
                            <div className="text-[#5C4B3E]">
                              Day 0 Baseline Ready
                            </div>
                          )}
                          <div className="flex items-center justify-between text-[#5C4B3E]">
                            <span>
                              CASH{" "}
                              <strong className="text-[#1C1714]">
                                {formatUsd(brand.cash_balance)}
                              </strong>
                            </span>
                            <span>
                              {perf
                                ? `${perf.total_orders} ${
                                    brand.sector === "logistics"
                                      ? "SHIPMENTS"
                                      : brand.sector === "banking"
                                      ? "LEDGER TX"
                                      : "ORDERS"
                                  }`
                                : `LINE ${formatUsd(brand.credit_limit)}`}
                            </span>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>

        {/* Database Metadata Strip */}
        <section className="border border-[#E2DACD] bg-white p-4 flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-[#5C4B3E]">
          <span>
            DB: {health.database_name} ({health.branch})
          </span>
          <span className="truncate max-w-xl">{health.pg_version}</span>
          <span className="tabular-nums">{health.server_time}</span>
        </section>
      </div>
    </AppShell>
  );
}
