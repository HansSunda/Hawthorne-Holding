import { getCurrentUser } from "@/lib/auth";
import { getBrandTheme } from "@/lib/brandThemes";
import {
  loadBrandBaseContext,
  loadBrandDecisionsData,
} from "@/lib/brandQueries";
import { AppShell } from "@/components/AppShell";
import { BrandDecisionsView } from "@/components/BrandDecisionsView";

export const dynamic = "force-dynamic";

export default async function BrandDecisionsPage(context: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await context.params;
  const [user, ctx] = await Promise.all([
    getCurrentUser(),
    loadBrandBaseContext(slug),
  ]);
  const decisions = await loadBrandDecisionsData(ctx);
  const theme = getBrandTheme(ctx.brand.slug);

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
      />
    </AppShell>
  );
}
