/**
 * Las cookies de sesión de Supabase, sin caducidad: se borran al cerrar el navegador.
 *
 * @supabase/ssr las crea con 400 días de vida. La guía de la AEPD sobre cookies (2024, §1)
 * solo exime del consentimiento a las de autenticación "únicamente de sesión". Así Cortame
 * usa solo cookies exentas y no necesita banner (LSSI-CE art. 22.2, RNF-54, ADR 0018).
 *
 * Las órdenes de borrado (maxAge 0) se dejan como están: sin ellas no se cerraría la sesión.
 */
export function asSessionCookie<T extends { maxAge?: number; expires?: unknown }>(
  options: T | undefined,
): T | undefined {
  if (!options || options.maxAge === 0) return options;
  const rest = { ...options };
  delete rest.maxAge;
  delete rest.expires;
  return rest;
}
