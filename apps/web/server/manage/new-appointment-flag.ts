/**
 * Aviso de «cita recién reservada» (ADR 0044). Antes viajaba en la dirección (?nueva=1&sinemail=1),
 * que revelaba si la persona dejó email. Ahora va en una cookie de un solo uso:
 * - La acción de reservar la pone, solo para la página de esa cita y con 60 s de vida.
 * - La página la lee y un trocito de cliente la borra al cargarse (no puede ser httpOnly), así que
 *   una recarga ya no la ve. Solo dice «con-email» o «sin-email»: no identifica a nadie.
 */
export const NEW_APPOINTMENT_COOKIE = "cortame_cita_nueva";
export const NEW_APPOINTMENT_MAX_AGE = 60;

export type NewAppointmentFlag = "con-email" | "sin-email";

export function parseNewAppointmentFlag(
  value: string | null | undefined,
): NewAppointmentFlag | null {
  return value === "con-email" || value === "sin-email" ? value : null;
}
