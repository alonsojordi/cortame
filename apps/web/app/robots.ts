import type { MetadataRoute } from "next";
import { isTestModeFromProcess } from "@/server/env/test-mode";
import { siteUrlOrNull } from "@/server/seo/site-url";
import { buildRobots } from "@/server/seo/robots";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  return buildRobots({ testMode: isTestModeFromProcess(), siteUrl: siteUrlOrNull() });
}
