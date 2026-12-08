/**
 * Aviso de «cita recién reservada» (ADR 0044). Antes viajaba en la dirección (?nueva=1&sinemail=1),
 * que revelaba si la persona dejó email. Ahora va en una cookie de un solo uso:
 * - La acción de reservar la pone, solo para la página de esa cita y con 60 s de vida.
 * - El proxy la lee en la primera petición de esa página, se la pasa a la página en una cabecera
 *   interna y la borra. Una recarga ya no la ve.
 * Cookie técnica y de duración mínima: no identifica a nadie ni se usa para nada más.
 */
export const NEW_APPOINTMENT_COOKIE = "cortame_cita_nueva";
export const NEW_APPOINTMENT_HEADER = "x-cita-nueva";
export const NEW_APPOINTMENT_MAX_AGE = 60;

export type NewAppointmentFlag = "con-email" | "sin-email";

export function parseNewAppointmentFlag(
  value: string | null | undefined,
): NewAppointmentFlag | null {
  return value === "con-email" || value === "sin-email" ? value : null;
}

const MANAGE_PAGE = /^(?:\/[a-z]{2})?\/cita\/[A-Za-z0-9_-]{43}\/?$/;

/** Solo la página principal de una cita (con o sin idioma), no «cambiar» ni lo demás. */
export function isManagePagePath(pathname: string): boolean {
  return MANAGE_PAGE.test(pathname);
}
