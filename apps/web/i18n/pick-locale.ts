import { DEFAULT_LOCALE, isLocale, type Locale } from "@cortame/i18n";

/**
 * Elige el idioma de una cabecera Accept-Language (RFC 9110 §12.5.4): el primero, por orden de
 * prioridad (q), que Cortame tenga; si ninguno, castellano. Solo se usa en la 404 de las rutas
 * sin idioma (ADR 0011: en el resto de páginas manda la dirección, no el navegador).
 */
export function pickLocale(header: string | null | undefined): Locale {
  if (!header) return DEFAULT_LOCALE;
  const candidates = header
    .split(",")
    .map((part, index) => {
      const [tag = "", ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const weight = q ? Number.parseFloat(q.slice(2)) : 1;
      return { language: tag.trim().toLowerCase().split("-")[0] ?? "", weight, index };
    })
    .filter((c) => c.language !== "" && Number.isFinite(c.weight) && c.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.index - b.index);
  for (const { language } of candidates) {
    if (isLocale(language)) return language;
  }
  return DEFAULT_LOCALE;
}
