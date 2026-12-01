/**
 * Duración de las cookies de sesión de Supabase (ADR 0018).
 *
 * @supabase/ssr las crea con 400 días de vida. La guía de la AEPD sobre cookies (2024, §1)
 * solo exime del consentimiento a las de autenticación "únicamente de sesión". Por eso:
 * - por defecto se les quita la caducidad y se borran al cerrar el navegador;
 * - si la persona marca «Recordarme en este dispositivo» al entrar (su consentimiento), se
 *   guarda la cookie REMEMBER_COOKIE y las de Supabase conservan sus 400 días.
 * Así no hace falta banner (LSSI-CE art. 22.2, RNF-54).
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

/** Cookie que guarda que la persona pidió que se la recuerde en este navegador. */
export const REMEMBER_COOKIE = "cortame_recordar";

/** Igual que la sesión persistente de @supabase/ssr: 400 días, el máximo de los navegadores. */
export const REMEMBER_MAX_AGE = 400 * 24 * 60 * 60;

/**
 * Valor mientras espera el enlace mágico: la casilla se marcó en este navegador y solo aquí
 * vale. Así nadie puede pedir un enlace para el correo de otra persona y dejarle, sin que
 * ella lo haya elegido, una sesión de 400 días donde abra el enlace.
 */
export const REMEMBER_PENDING = "pedido";

/** El enlace caduca a los 10 minutos (supabase/config.jsonc); se deja un margen. */
export const REMEMBER_PENDING_MAX_AGE = 15 * 60;

export function rememberCookieOptions(secure: boolean, maxAge: number = REMEMBER_MAX_AGE) {
  return {
    path: "/",
    sameSite: "lax" as const,
    httpOnly: true,
    secure,
    maxAge,
  };
}

/** ¿Pidió esta persona que se la recuerde? Solo con el valor exacto. */
export function wantsRemember(value: string | undefined): boolean {
  return value === "1";
}

/** ¿Marcó la casilla en este navegador al pedir el enlace que está abriendo? */
export function rememberPending(value: string | undefined): boolean {
  return value === REMEMBER_PENDING;
}

/** Las opciones de una cookie de Supabase según si hay que recordar a la persona. */
export function authCookieOptions<T extends { maxAge?: number; expires?: unknown }>(
  options: T | undefined,
  remember: boolean,
): T | undefined {
  return remember ? options : asSessionCookie(options);
}
