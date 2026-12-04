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

  const scopedQuery = `-- Read-only SQL Lab scoped to ${ctx.brand.brand_name} (${ctx.brand.slug})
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
