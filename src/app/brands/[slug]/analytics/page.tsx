import { getCurrentUser } from "@/lib/auth";
import { getBrandTheme } from "@/lib/brandThemes";
import {
  loadBrandAnalyticsExtras,
  loadBrandBaseContext,
} from "@/lib/brandQueries";
import { loadCairnLogisticsDataset } from "@/lib/cairnLogisticsQueries";
import { AppShell } from "@/components/AppShell";
import { BrandAnalyticsView } from "@/components/BrandAnalyticsView";
import { CairnLogisticsAnalyticsView } from "@/components/CairnLogisticsAnalyticsView";

export const dynamic = "force-dynamic";

export default async function BrandAnalyticsPage(context: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await context.params;
  const [user, ctx] = await Promise.all([
    getCurrentUser(),
    loadBrandBaseContext(slug),
  ]);
  const theme = getBrandTheme(ctx.brand.slug);

  if (ctx.brand.slug === "cairn-courier") {
    const dataset = await loadCairnLogisticsDataset(ctx);
    return (
      <AppShell
        user={user}
        clock={ctx.clock}
        consolidatedCash={ctx.consolidatedCash}
        activeBrandSlug={ctx.brand.slug}
      >
        <CairnLogisticsAnalyticsView
          brand={ctx.brand}
          theme={theme}
          params={ctx.params}
          isReconciled={ctx.isReconciled}
          pnlHistory={ctx.pnlHistory}
          dataset={dataset}
        />
      </AppShell>
    );
  }

  const extras = await loadBrandAnalyticsExtras(ctx);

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
        params={ctx.params}
        isReconciled={ctx.isReconciled}
        pnlHistory={ctx.pnlHistory}
        extras={extras}
      />
    </AppShell>
  );
}
