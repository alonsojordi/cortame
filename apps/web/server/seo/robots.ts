import { DEFAULT_LOCALE, LOCALES } from "@cortame/i18n";
import type { MetadataRoute } from "next";

/** Zonas privadas: nunca deben salir en un buscador (panel, administración, citas y acceso). */
const PRIVATE_PATHS = ["/panel", "/admin", "/cita", "/auth", "/entrar", "/baja", "/mis-citas"];

/**
 * robots.txt (Protocolo de exclusión de robots, RFC 9309). En la web de pruebas bloquea todo:
 * es una versión de prueba y no debe aparecer en ningún buscador (ADR 0010). Fuera de ella,
 * solo bloquea las zonas privadas, también con el prefijo de cada idioma (/ca/panel…).
 * Ojo: robots.txt no es un control de acceso; la protección real es la sesión y las RLS.
 */
export function buildRobots(options: {
  testMode: boolean;
  siteUrl: string | null;
}): MetadataRoute.Robots {
  if (options.testMode) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  const prefixes = [
    "",
    ...LOCALES.filter((locale) => locale !== DEFAULT_LOCALE).map((locale) => `/${locale}`),
  ];
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: prefixes.flatMap((prefix) => PRIVATE_PATHS.map((path) => `${prefix}${path}`)),
    },
    ...(options.siteUrl ? { sitemap: new URL("/sitemap.xml", options.siteUrl).toString() } : {}),
  };
}
