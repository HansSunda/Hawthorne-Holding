import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { checkDatabaseHealth, getSql } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import { BrandLogo } from "@/components/BrandLogo";
import { formatCurrency, formatNumber, formatPercent } from "@/lib/i18n/formatters";
import { getDictionary, getServerLocale } from "@/lib/i18n/server";
import type { BusinessSummary, HoldingClock, SectorType } from "@/lib/types";

export const dynamic = "force-dynamic";

const SECTOR_ORDER: SectorType[] = [
  "coffee",
  "restaurant",
  "clothing",
  "logistics",
  "banking",
  "real_estate",
];

const SECTOR_LABELS: Record<SectorType, string> = {
  coffee: "Specialty & Commuter Coffee (Shared Pool)",
  restaurant: "Hospitality & Delivery Dining",
  clothing: "Apparel & Capsule Retail",
  logistics: "Inter-Company & 3PL Logistics",
  banking: "Commercial & Merchant Banking",
  real_estate: "Real Estate, Development & Property Management",
};

interface BrandCumPerf {
  business_id: number;
  total_orders: number;
  cum_net_revenue: number;
  cum_net_profit: number;
}

export default async function HomePage() {
  const [user, health, locale] = await Promise.all([
    getCurrentUser(),
    checkDatabaseHealth(),
    getServerLocale(),
  ]);
  const t = getDictionary(locale);
  const formatUsd = (val: number) => formatCurrency(val, locale, 0);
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
        <section className="border border-[#262D3B] bg-[#141820] p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-mono uppercase tracking-[0.14em] text-[#C8A252]">
              {t.home.eyebrow}
            </div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 border border-[#262D3B] bg-[#191F29] text-xs font-mono text-[#F2ECE1]">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              {t.home.reconciledLabel.toUpperCase()} · {t.home.driftLabel.toUpperCase()} {holdingPerf.max_abs_drift.toFixed(4)} · ELIM VAR{" "}
              {holdingPerf.max_elim_variance.toFixed(4)}
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-3.5">
                <BrandLogo slug="holding" size={42} className="shrink-0" />
                <h1 className="font-serif text-3xl sm:text-4xl tracking-tight text-[#F2ECE1]">
                  {t.home.title}
                </h1>
              </div>
              <p className="text-sm sm:text-base text-[#9AA4B2] max-w-3xl leading-relaxed">
                {t.home.subtitle} ({formatNumber(customerCount, locale)} {t.home.sharedCustomers.toLowerCase()} · {formatPercent(latestFleet.on_time_rate_pct, locale, 1)} SLA)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/live-floor"
                className="px-4 py-2 border border-[#C8A252]/60 text-[#E5C57B] bg-[#C8A252]/10 text-xs font-mono uppercase tracking-wider hover:bg-[#C8A252] hover:text-[#0B0D11] transition-colors"
              >
                {t.home.openLiveFloor}
              </Link>
              <Link
                href="/ops"
                className="px-4 py-2 bg-[#C8A252] text-[#0B0D11] font-semibold text-xs font-mono uppercase tracking-wider hover:bg-[#D8B464] transition-colors"
              >
                {t.home.openOperations}
              </Link>
              <Link
                href="/sql-lab"
                className="px-4 py-2 border border-[#3A4354] bg-[#191F29] text-[#F2ECE1] text-xs font-mono uppercase tracking-wider hover:border-[#C8A252] transition-colors"
              >
                {t.nav.sqlLab}
              </Link>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
            <div className="border border-[#262D3B] bg-[#191F29] p-4">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#9AA4B2]">
                {t.home.consolidatedRev}
              </div>
              <div className="mt-1 font-serif text-2xl font-medium tabular-nums text-[#F2ECE1]">
                {formatUsd(holdingPerf.cum_net_revenue)}
              </div>
              <div className="mt-1 text-[11px] font-mono text-[#9AA4B2]">
                {formatUsd(holdingPerf.cum_standalone_rev)} −{" "}
                {formatUsd(holdingPerf.cum_elim_rev)} {t.home.intercompanyElim.toLowerCase()}
              </div>
            </div>

            <div className="border border-[#262D3B] bg-[#191F29] p-4">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#9AA4B2]">
                {t.home.consolidatedNetProfit}
              </div>
              <div
                className={`mt-1 font-serif text-2xl font-medium tabular-nums ${
                  holdingPerf.cum_net_profit >= 0
                    ? "text-[#F2ECE1]"
                    : "text-rose-400"
                }`}
              >
                {formatUsd(holdingPerf.cum_net_profit)}
              </div>
              <div className="mt-1 text-[11px] font-mono text-[#9AA4B2]">
                {t.common.day} {clock?.current_sim_day ?? 0} {t.home.cash.toLowerCase()}: {formatUsd(consolidatedCash)}
              </div>
            </div>

            <div className="border border-[#262D3B] bg-[#191F29] p-4">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#9AA4B2]">
                {t.home.courierSla}
              </div>
              <div className="mt-1 font-serif text-2xl font-medium tabular-nums text-[#F2ECE1]">
                {formatPercent(latestFleet.on_time_rate_pct, locale, 1)}
              </div>
              <div className="mt-1 text-[11px] font-mono text-[#9AA4B2]">
                {formatNumber(latestFleet.total_dispatched, locale)} {t.common.shipments}
              </div>
            </div>

            <div className="border border-[#262D3B] bg-[#191F29] p-4">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#9AA4B2]">
                {t.home.bankHealth}
              </div>
              <div className="mt-1 font-serif text-2xl font-medium tabular-nums text-[#F2ECE1]">
                NIM {formatPercent(bankRatio.nim_pct, locale, 2)}
              </div>
              <div className="mt-1 text-[11px] font-mono text-[#9AA4B2]">
                LDR {formatPercent(bankRatio.ldr_pct, locale, 1)} · NPL {formatPercent(bankRatio.npl_ratio_pct, locale, 2)}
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
                <div className="flex items-baseline justify-between border-b border-[#262D3B] pb-2">
                  <h2 className="font-serif text-xl tracking-tight text-[#F2ECE1]">
                    {t.sectors.full[sector] ?? SECTOR_LABELS[sector]}
                  </h2>
                  <span className="text-xs font-mono uppercase tracking-wider text-[#9AA4B2]">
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
                        className="group border border-[#262D3B] bg-[#141820] p-5 flex flex-col justify-between gap-4 hover:border-[#C8A252] transition-colors"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs font-mono uppercase tracking-wider">
                            <span className="text-[#C8A252]">
                              {brand.sub_sector}
                            </span>
                            <span className="text-[#9AA4B2] group-hover:text-[#E5C57B] transition-colors">
                              /{brand.slug} →
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5">
                            <BrandLogo slug={brand.slug} size={28} className="shrink-0" />
                            <div className="font-serif text-xl font-medium text-[#F2ECE1]">
                              {brand.brand_name}
                            </div>
                          </div>
                          <p className="text-xs text-[#9AA4B2] leading-relaxed">
                            {brand.tagline}
                          </p>
                        </div>

                        <div className="space-y-2 pt-3 border-t border-[#1E2430] text-xs font-mono tabular-nums">
                          {perf ? (
                            <div className="flex items-center justify-between text-[#F2ECE1]">
                              <span>REV {formatUsd(perf.cum_net_revenue)}</span>
                              <span
                                className={
                                  perf.cum_net_profit >= 0
                                    ? "text-emerald-400 font-semibold"
                                    : "text-rose-400 font-semibold"
                                }
                              >
                                P&amp;L {formatUsd(perf.cum_net_profit)}
                              </span>
                            </div>
                          ) : (
                            <div className="text-[#9AA4B2]">
                              Day 0 Baseline Ready
                            </div>
                          )}
                          <div className="flex items-center justify-between text-[#9AA4B2]">
                            <span>
                              {t.home.cash.toUpperCase()}{" "}
                              <strong className="text-[#F2ECE1]">
                                {formatUsd(brand.cash_balance)}
                              </strong>
                            </span>
                            <span>
                              {perf
                                ? `${formatNumber(perf.total_orders, locale)} ${
                                    brand.sector === "logistics"
                                      ? t.common.shipments.toUpperCase()
                                      : brand.sector === "banking"
                                      ? t.common.ledgerTx.toUpperCase()
                                      : t.common.orders.toUpperCase()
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
        <section className="border border-[#262D3B] bg-[#141820] p-4 flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-[#9AA4B2]">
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
