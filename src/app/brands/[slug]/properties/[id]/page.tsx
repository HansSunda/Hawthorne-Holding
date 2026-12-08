import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getBrandTheme } from "@/lib/brandThemes";
import { loadBrandBaseContext } from "@/lib/brandQueries";
import { loadPropertyDetail } from "@/lib/propertiesQueries";
import { AppShell } from "@/components/AppShell";
import { PropertyDetailView } from "@/components/PropertyDetailView";

export const dynamic = "force-dynamic";

export default async function PropertyDetailPage(context: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await context.params;
  const propertyId = Number(id);
  if (!Number.isInteger(propertyId) || propertyId <= 0) {
    notFound();
  }

  const [user, ctx] = await Promise.all([
    getCurrentUser(),
    loadBrandBaseContext(slug),
  ]);

  if (ctx.brand.slug !== "hawthorne-properties") {
    notFound();
  }

  const detail = await loadPropertyDetail(ctx, propertyId);
  if (!detail) {
    notFound();
  }

  const theme = getBrandTheme(ctx.brand.slug);

  return (
    <AppShell
      user={user}
      clock={ctx.clock}
      consolidatedCash={ctx.consolidatedCash}
      activeBrandSlug={ctx.brand.slug}
    >
      <PropertyDetailView brand={ctx.brand} theme={theme} detail={detail} />
    </AppShell>
  );
}
