import { getCurrentUser } from "@/lib/auth";
import { loadBrandBaseContext, loadSqlTablesMeta } from "@/lib/brandQueries";
import { AppShell } from "@/components/AppShell";
import { SqlLabPanel } from "@/components/SqlLabPanel";

export const dynamic = "force-dynamic";

export default async function BrandSqlLabPage(context: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await context.params;
  const [user, ctx, tables] = await Promise.all([
    getCurrentUser(),
    loadBrandBaseContext(slug),
    loadSqlTablesMeta(),
  ]);

  const scopedQuery =
    ctx.brand.slug === "hawthorne-properties"
      ? `-- Read-only SQL Lab scoped to ${ctx.brand.brand_name} (${ctx.brand.slug})
-- Real Estate Star Schema views: dim_property, dim_property_tenant, dim_development_project,
--   fact_property_daily_performance, fact_property_rental_ledger, v_property_portfolio_summary,
--   v_property_division_pnl, v_property_investment_valuation, v_property_development_scorecard,
--   v_property_tenant_scorecard, v_property_diagnostics
SELECT
  property_code,
  property_name,
  division,
  occupancy_rate_pct,
  monthly_rental_income,
  monthly_operating_expenses,
  monthly_noi,
  cap_rate_pct,
  current_book_value,
  estimated_market_value
FROM public.v_property_portfolio_summary
ORDER BY estimated_market_value DESC;`
      : `-- Read-only SQL Lab scoped to ${ctx.brand.brand_name} (${ctx.brand.slug})
SELECT
  sim_day,
  sim_date,
  orders_count,
  net_revenue,
  cogs,
  waste_and_returns_cost,
  net_profit,
  ending_cash
FROM public.fact_holding_daily_pnl
WHERE slug = '${ctx.brand.slug}'
ORDER BY sim_day DESC
LIMIT 30;`;

  return (
    <AppShell
      user={user}
      clock={ctx.clock}
      consolidatedCash={ctx.consolidatedCash}
      activeBrandSlug={ctx.brand.slug}
    >
      <SqlLabPanel
        initialTables={tables}
        defaultQuery={scopedQuery}
        brandTitle={ctx.brand.brand_name}
      />
    </AppShell>
  );
}
