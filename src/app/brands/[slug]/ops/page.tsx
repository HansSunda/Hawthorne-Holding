import { getCurrentUser } from "@/lib/auth";
import { getBrandTheme } from "@/lib/brandThemes";
import { loadBrandBaseContext, loadBrandOpsExtras } from "@/lib/brandQueries";
import { loadPropertyOpsDataset } from "@/lib/propertiesQueries";
import { AppShell } from "@/components/AppShell";
import { BrandOpsView } from "@/components/BrandOpsView";
import { PropertiesOpsView } from "@/components/PropertiesOpsView";

export const dynamic = "force-dynamic";

export default async function BrandOpsPage(context: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await context.params;
  const [user, ctx] = await Promise.all([
    getCurrentUser(),
    loadBrandBaseContext(slug),
  ]);
  const theme = getBrandTheme(ctx.brand.slug);

  if (ctx.brand.slug === "hawthorne-properties") {
    const dataset = await loadPropertyOpsDataset(ctx);
    return (
      <AppShell
        user={user}
        clock={ctx.clock}
        consolidatedCash={ctx.consolidatedCash}
        activeBrandSlug={ctx.brand.slug}
      >
        <PropertiesOpsView
          user={user}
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

  const extras = await loadBrandOpsExtras(ctx);

  return (
    <AppShell
      user={user}
      clock={ctx.clock}
      consolidatedCash={ctx.consolidatedCash}
      activeBrandSlug={ctx.brand.slug}
    >
      <BrandOpsView
        user={user}
        brand={ctx.brand}
        params={ctx.params}
        clock={ctx.clock}
        theme={theme}
        pnlHistory={ctx.pnlHistory}
        isReconciled={ctx.isReconciled}
        extras={{
          ...extras,
          teamUsers: user?.role === "admin" ? extras.teamUsers : [],
        }}
      />
    </AppShell>
  );
}
