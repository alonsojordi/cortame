import type { MetadataRoute } from "next";

/**
 * sitemap.xml (protocolo sitemaps.org): la portada, el listado y las páginas de reserva de los
 * salones que han elegido aparecer en el buscador (listed = true; los trae list_salons).
 * Solo lleva direcciones públicas: ni nombres de personas ni datos de citas.
 * En la web de pruebas va vacío, porque robots.txt la bloquea entera.
 */
export function buildSitemap(options: {
  testMode: boolean;
  siteUrl: string | null;
  salonSlugs: string[];
}): MetadataRoute.Sitemap {
  // Sin la dirección del sitio no se pueden dar direcciones completas: mejor vacío que roto.
  if (options.testMode || !options.siteUrl) return [];
  const siteUrl = options.siteUrl;
  const url = (path: string) => new URL(path, siteUrl).toString();
  return [
    { url: url("/") },
    { url: url("/peluquerias") },
    ...options.salonSlugs.map((slug) => ({ url: url(`/s/${encodeURIComponent(slug)}`) })),
  ];
}
