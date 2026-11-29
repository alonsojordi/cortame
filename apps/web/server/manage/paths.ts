/**
 * Dirección de la página para gestionar una cita. El castellano va sin prefijo
 * (next-intl "as-needed", ADR 0002).
 */
export const MANAGE_BASE = "/cita";

export function managePath(
  locale: string,
  token: string,
  rest = "",
  query: Record<string, string | undefined> = {},
): string {
  const prefix = locale === "es" ? "" : `/${locale}`;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, value);
  }
  const search = params.toString();
  return `${prefix}${MANAGE_BASE}/${token}${rest}${search ? `?${search}` : ""}`;
}
