import { manageTokenSchema } from "@cortame/core";

/**
 * Cookie con los enlaces de gestión de las citas que se han reservado desde este dispositivo
 * (ADR 0031). Es lo que hace de «Mis citas» sin cuenta: cada token es la llave de su cita.
 */
export const MY_APPOINTMENTS_COOKIE = "cortame_citas";

/** Las 10 últimas citas bastan: la cookie no crece sin límite (cada token son 43 caracteres). */
export const MY_APPOINTMENTS_MAX = 10;

/** 90 días desde la última reserva. */
export const MY_APPOINTMENTS_MAX_AGE = 90 * 24 * 60 * 60;

/** Lee la cookie: solo tokens bien formados, sin repetidos y como mucho {@link MY_APPOINTMENTS_MAX}. */
export function parseTokens(value: string | undefined): string[] {
  if (!value) return [];
  const seen = new Set<string>();
  for (const part of value.split(",")) {
    if (manageTokenSchema.safeParse(part).success) seen.add(part);
    if (seen.size >= MY_APPOINTMENTS_MAX) break;
  }
  return [...seen];
}

/** Añade el token de la última reserva al principio y recorta la lista. */
export function addToken(current: readonly string[], token: string): string[] {
  return [token, ...current.filter((t) => t !== token)].slice(0, MY_APPOINTMENTS_MAX);
}

export function serializeTokens(tokens: readonly string[]): string {
  return tokens.join(",");
}
