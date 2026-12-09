import { z } from "zod";

/** Citas que se ven al abrir la ficha y las que se añaden cada vez que se pulsa «Ver más». */
export const HISTORY_FIRST = 5;
export const HISTORY_PAGE = 20;
/** Próximas citas visibles antes de «Ver todas». */
export const UPCOMING_FIRST = 3;
export const UPCOMING_ALL = 100;

/**
 * Cursor de la paginación del historial (RF-24): la hora y el id de la última cita vista. El
 * historial va de la más reciente a la más antigua y la siguiente página empieza justo después,
 * así que no se salta ni se repite ninguna aunque lleguen citas nuevas mientras se mira.
 */
const cursorSchema = z.object({ at: z.iso.datetime(), id: z.uuid() });

export interface HistoryCursor {
  startsAt: string;
  id: string;
}

export function encodeCursor(cursor: HistoryCursor): string {
  return `${cursor.startsAt}|${cursor.id}`;
}

/** Lee un cursor que viene del navegador: si no tiene el formato exacto, null. */
export function decodeCursor(raw: string): HistoryCursor | null {
  const [at, id, ...rest] = raw.split("|");
  if (rest.length > 0) return null;
  const parsed = cursorSchema.safeParse({ at, id });
  return parsed.success ? { startsAt: parsed.data.at, id: parsed.data.id } : null;
}
