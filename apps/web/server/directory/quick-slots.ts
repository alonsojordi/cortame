import "server-only";
import { getBookingSalon } from "../booking/queries";
import { getQuickSlots, type QuickSlots } from "../booking/highlights";
import type { DirectorySalon } from "./queries";

/** Salones con vista rápida por página: cada uno cuesta unas consultas, así que hay tope. */
export const QUICK_SLOTS_LIMIT = 30;

export interface SalonWithSlots extends DirectorySalon {
  quick: QuickSlots | null;
}

/**
 * Añade a cada resultado sus próximas horas libres (vista rápida). Si algo falla en un salón,
 * ese salón sale sin horas y el resto sigue: el listado nunca se rompe por esto.
 */
export async function withQuickSlots<T extends DirectorySalon>(
  salons: readonly T[],
): Promise<(T & { quick: QuickSlots | null })[]> {
  return Promise.all(
    salons.map(async (salon, index) => {
      if (index >= QUICK_SLOTS_LIMIT) return { ...salon, quick: null };
      try {
        const booking = await getBookingSalon(salon.slug);
        return { ...salon, quick: booking ? await getQuickSlots(booking) : null };
      } catch {
        return { ...salon, quick: null };
      }
    }),
  );
}
