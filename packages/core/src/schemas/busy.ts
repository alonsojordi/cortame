import { z } from "zod";
import { localToInstant, parseTime, Temporal } from "../time";

/** Máximo de horas que se puede marcar «Ocupado hasta» (igual que en Postgres). */
export const MAX_BUSY_HOURS = 12;

/** Formulario de «Ocupado hasta»: el profesional y la hora (HH:mm) del salón. */
export const busyUntilSchema = z.object({
  salonId: z.string().uuid(),
  staffId: z.string().uuid(),
  until: z.string().refine((v) => parseTime(v) !== null, { message: "time" }),
});

export type BusyUntilError = "time" | "past" | "tooLong";

/**
 * Instante en que acaba la marca. La hora es del reloj del salón y siempre es la próxima vez
 * que el reloj marque esa hora (hoy; pasada la medianoche, la de mañana si cae dentro del máximo).
 */
export function busyUntilInstant(
  until: string,
  now: Temporal.Instant,
  timeZone: string,
): { ok: true; instant: Temporal.Instant } | { ok: false; error: BusyUntilError } {
  if (parseTime(until) === null) return { ok: false, error: "time" };
  const today = now.toZonedDateTimeISO(timeZone).toPlainDate();
  let instant = localToInstant(today.toString(), until, timeZone);
  // Ya pasó hoy: solo se acepta si, por ser de madrugada, la próxima es dentro del máximo
  // (p. ej. a las 23:30 marcar «00:30»).
  if (Temporal.Instant.compare(instant, now.add({ minutes: 1 })) <= 0) {
    instant = localToInstant(today.add({ days: 1 }).toString(), until, timeZone);
  }
  if (Temporal.Instant.compare(instant, now.add({ hours: MAX_BUSY_HOURS })) > 0) {
    return { ok: false, error: "past" };
  }
  return { ok: true, instant };
}
