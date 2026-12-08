import { getCurrentUser } from "@/lib/auth";
import { getBrandTheme } from "@/lib/brandThemes";
import {
  loadBrandBaseContext,
  loadBrandStorefrontExtras,
} from "@/lib/brandQueries";
import { loadPropertyPortfolioOverview } from "@/lib/propertiesQueries";
import { AppShell } from "@/components/AppShell";
import { BrandStorefrontView } from "@/components/BrandStorefrontView";
import { PropertiesPortfolioView } from "@/components/PropertiesPortfolioView";

export const dynamic = "force-dynamic";

export default async function BrandStorefrontPage(context: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await context.params;
  const [user, ctx] = await Promise.all([
    getCurrentUser(),
    loadBrandBaseContext(slug),
  ]);
  const theme = getBrandTheme(ctx.brand.slug);

  if (ctx.brand.slug === "hawthorne-properties") {
    const dataset = await loadPropertyPortfolioOverview(ctx);
    return (
      <AppShell
        user={user}
        clock={ctx.clock}
        consolidatedCash={ctx.consolidatedCash}
        activeBrandSlug={ctx.brand.slug}
      >
        <PropertiesPortfolioView
          brand={ctx.brand}
          clock={ctx.clock}
          theme={theme}
          isReconciled={ctx.isReconciled}
          pnlHistory={ctx.pnlHistory}
          dataset={dataset}
        />
      </AppShell>
    );
  }

  const extras = await loadBrandStorefrontExtras(ctx);
  const latestDayPnl =
    ctx.pnlHistory.length > 0
      ? ctx.pnlHistory[ctx.pnlHistory.length - 1]
      : null;

  return (
    <AppShell
      user={user}
      clock={ctx.clock}
      consolidatedCash={ctx.consolidatedCash}
      activeBrandSlug={ctx.brand.slug}
    >
      <BrandStorefrontView
        user={user}
        brand={ctx.brand}
        clock={ctx.clock}
        theme={theme}
        isReconciled={ctx.isReconciled}
        latestDayPnl={latestDayPnl}
        products={extras.products}
        clothingVariants={extras.clothingVariants}
        stockItems={extras.stockItems}
        liveEvents={extras.liveEvents}
        activePatronsCount={extras.activePatronsCount}
      />
    </AppShell>
  );
}
