/**
 * Dirección de la página pública de un salón en un idioma. El castellano va sin prefijo
 * (next-intl "as-needed", ADR 0002).
 */
export const BOOKING_BASE = "/s";

export function bookingPath(
  locale: string,
  slug: string,
  query: Record<string, string | undefined> = {},
): string {
  const prefix = locale === "es" ? "" : `/${locale}`;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, value);
  }
  const search = params.toString();
  return `${prefix}${BOOKING_BASE}/${slug}${search ? `?${search}` : ""}`;
}
