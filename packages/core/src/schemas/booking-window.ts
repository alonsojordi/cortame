import { z } from "zod";

/**
 * Ventana de reserva de un salón (RF-36): con cuánta antelación mínima se puede reservar,
 * cambiar o cancelar, y hasta cuántos días por delante. Se ofrecen valores cerrados para que
 * el formulario sea sencillo; Postgres solo exige que estén entre 0 y 10080 minutos y entre
 * 1 y 365 días (`salons_min_notice_range`, `salons_max_days_range`).
 */
export const BOOKING_NOTICE_OPTIONS = [0, 30, 60, 120, 240, 720, 1440, 2880] as const;
export const BOOKING_DAYS_OPTIONS = [7, 14, 30, 60, 90, 180, 365] as const;

/** Un número del formulario (texto o número) que sea una de las opciones. "" no vale como 0. */
const oneOf = <T extends readonly number[]>(options: T) =>
  z
    .union([
      z.number(),
      z
        .string()
        .regex(/^\d{1,5}$/)
        .transform(Number),
    ])
    .refine((value): value is T[number] => options.some((o) => o === value));

export const bookingWindowSchema = z.object({
  minNoticeMinutes: oneOf(BOOKING_NOTICE_OPTIONS),
  maxDaysAhead: oneOf(BOOKING_DAYS_OPTIONS),
});
export type BookingWindow = z.output<typeof bookingWindowSchema>;

/** Cómo decir una antelación: sin ella, en minutos, en horas o en días enteros. */
export function describeNotice(
  minutes: number,
): { unit: "none" } | { unit: "minutes" | "hours" | "days"; value: number } {
  if (minutes <= 0) return { unit: "none" };
  if (minutes % 1440 === 0) return { unit: "days", value: minutes / 1440 };
  if (minutes % 60 === 0) return { unit: "hours", value: minutes / 60 };
  return { unit: "minutes", value: minutes };
}
