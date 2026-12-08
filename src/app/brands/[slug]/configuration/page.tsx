import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getBrandTheme } from "@/lib/brandThemes";
import { loadBrandBaseContext } from "@/lib/brandQueries";
import { loadPropertyConfigurationDiagnostics } from "@/lib/propertyDiagnostics";
import { AppShell } from "@/components/AppShell";
import { PropertiesConfigurationView } from "@/components/PropertiesConfigurationView";

export const dynamic = "force-dynamic";

export default async function BrandConfigurationPage(context: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await context.params;
  const [user, ctx] = await Promise.all([
    getCurrentUser(),
    loadBrandBaseContext(slug),
  ]);

  if (ctx.brand.slug !== "hawthorne-properties") {
    notFound();
  }

  const [diagnostics, theme] = await Promise.all([
    loadPropertyConfigurationDiagnostics(ctx.brand.id),
    Promise.resolve(getBrandTheme(ctx.brand.slug)),
  ]);

  return (
    <AppShell
      user={user}
      clock={ctx.clock}
      consolidatedCash={ctx.consolidatedCash}
      activeBrandSlug={ctx.brand.slug}
    >
      <PropertiesConfigurationView
        user={user}
        brand={ctx.brand}
        theme={theme}
        diagnostics={diagnostics}
      />
    </AppShell>
  );
}
