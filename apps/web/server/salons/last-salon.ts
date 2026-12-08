/**
 * Último salón abierto en el panel (ADR 0036). Cookie técnica de preferencia: guarda solo el
 * identificador del salón y solo sirve para ordenar «Mis salones»; no identifica a nadie fuera
 * del navegador y la lista siempre se filtra por los salones a los que la persona tiene acceso.
 */
export const LAST_SALON_COOKIE = "cortame_ultimo_salon";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const SALON_PATH = new RegExp(`^(?:/[a-z]{2})?/panel/salones/(${UUID})(?:/|$)`, "i");

/** El salón de una ruta como /panel/salones/<id>/agenda (con o sin idioma), o null. */
export function lastSalonFromPath(pathname: string): string | null {
  return SALON_PATH.exec(pathname)?.[1]?.toLowerCase() ?? null;
}

/** Pone primero el salón guardado, si está en la lista; el resto conserva su orden. */
export function salonsLastUsedFirst<T extends { id: string }>(
  salons: readonly T[],
  lastId: string | undefined,
): T[] {
  const last = salons.find((s) => s.id === lastId);
  return last ? [last, ...salons.filter((s) => s !== last)] : [...salons];
}
