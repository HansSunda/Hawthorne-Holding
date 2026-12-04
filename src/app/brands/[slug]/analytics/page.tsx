import { getCurrentUser } from "@/lib/auth";
import { getBrandTheme } from "@/lib/brandThemes";
import {
  loadBrandAnalyticsExtras,
  loadBrandBaseContext,
} from "@/lib/brandQueries";
import { AppShell } from "@/components/AppShell";
import { BrandAnalyticsView } from "@/components/BrandAnalyticsView";

export const dynamic = "force-dynamic";

export default async function BrandAnalyticsPage(context: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await context.params;
  const [user, ctx] = await Promise.all([
    getCurrentUser(),
    loadBrandBaseContext(slug),
  ]);
  const extras = await loadBrandAnalyticsExtras(ctx);
  const theme = getBrandTheme(ctx.brand.slug);

  return (
    <AppShell
      user={user}
      clock={ctx.clock}
      consolidatedCash={ctx.consolidatedCash}
      activeBrandSlug={ctx.brand.slug}
    >
      <BrandAnalyticsView
        brand={ctx.brand}
        theme={theme}
        pnlHistory={ctx.pnlHistory}
        latestSectorSharePct={extras.latestSectorSharePct}
        productBreakdown={extras.productBreakdown}
        channelBreakdown={extras.channelBreakdown}
        bankCohorts={extras.bankCohorts}
        logisticsBreakdown={extras.logisticsBreakdown}
      />
    </AppShell>
  );
}
