import { getCurrentUser } from "@/lib/auth";
import { getBrandTheme } from "@/lib/brandThemes";
import {
  loadBrandBaseContext,
  loadBrandDecisionsData,
  loadBrandDecisionsExtras,
} from "@/lib/brandQueries";
import { loadPropertyPortfolioOverview } from "@/lib/propertiesQueries";
import { AppShell } from "@/components/AppShell";
import { BrandDecisionsView } from "@/components/BrandDecisionsView";
import { PropertiesDecisionsView } from "@/components/PropertiesDecisionsView";

export const dynamic = "force-dynamic";

export default async function BrandDecisionsPage(context: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await context.params;
  const [user, ctx] = await Promise.all([
    getCurrentUser(),
    loadBrandBaseContext(slug),
  ]);
  const theme = getBrandTheme(ctx.brand.slug);

  if (ctx.brand.slug === "hawthorne-properties") {
    const [decisions, dataset] = await Promise.all([
      loadBrandDecisionsData(ctx),
      loadPropertyPortfolioOverview(ctx),
    ]);
    return (
      <AppShell
        user={user}
        clock={ctx.clock}
        consolidatedCash={ctx.consolidatedCash}
        activeBrandSlug={ctx.brand.slug}
      >
        <PropertiesDecisionsView
          user={user}
          brand={ctx.brand}
          clock={ctx.clock}
          theme={theme}
          params={ctx.params}
          decisions={decisions}
          dataset={dataset}
        />
      </AppShell>
    );
  }

  const [decisions, extras] = await Promise.all([
    loadBrandDecisionsData(ctx),
    loadBrandDecisionsExtras(ctx),
  ]);

  return (
    <AppShell
      user={user}
      clock={ctx.clock}
      consolidatedCash={ctx.consolidatedCash}
      activeBrandSlug={ctx.brand.slug}
    >
      <BrandDecisionsView
        user={user}
        brand={ctx.brand}
        clock={ctx.clock}
        theme={theme}
        params={ctx.params}
        decisions={decisions}
        extras={extras}
      />
    </AppShell>
  );
}
