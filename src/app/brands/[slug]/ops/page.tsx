import { getCurrentUser } from "@/lib/auth";
import { getBrandTheme } from "@/lib/brandThemes";
import { loadBrandBaseContext, loadBrandOpsExtras } from "@/lib/brandQueries";
import { AppShell } from "@/components/AppShell";
import { BrandOpsView } from "@/components/BrandOpsView";

export const dynamic = "force-dynamic";

export default async function BrandOpsPage(context: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await context.params;
  const [user, ctx] = await Promise.all([
    getCurrentUser(),
    loadBrandBaseContext(slug),
  ]);
  const extras = await loadBrandOpsExtras(ctx);
  const theme = getBrandTheme(ctx.brand.slug);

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
        clock={ctx.clock}
        theme={theme}
        pnlHistory={ctx.pnlHistory}
        isReconciled={ctx.isReconciled}
        ledgerEntries={extras.ledgerEntries}
        secondaryRows={extras.secondaryRows}
        teamUsers={user?.role === "admin" ? extras.teamUsers : []}
      />
    </AppShell>
  );
}
