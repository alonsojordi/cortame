import type { MetadataRoute } from "next";
import { listSalons } from "@/server/directory/queries";
import { isTestModeFromProcess } from "@/server/env/test-mode";
import { siteUrlOrNull } from "@/server/seo/site-url";
import { buildSitemap } from "@/server/seo/sitemap";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const testMode = isTestModeFromProcess();
  const salons = testMode ? [] : await listSalons(null);
  return buildSitemap({
    testMode,
    siteUrl: siteUrlOrNull(),
    salonSlugs: salons.map((salon) => salon.slug),
  });
}
