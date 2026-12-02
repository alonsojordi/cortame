import { z } from "zod";
import { Temporal } from "../time";

/**
 * Citas recurrentes (RF-29): «cada N semanas, hasta una fecha o un número de veces».
 * Las fechas se calculan en la zona del salón, a la misma hora local: con el cambio de hora
 * (marzo y octubre) la cita de las 10:00 sigue siendo a las 10:00, aunque en UTC se mueva.
 */

/** Intervalos que ofrece la pantalla: cada 1, 2, 3, 4, 6 u 8 semanas. */
export const SERIES_INTERVALS = [1, 2, 3, 4, 6, 8] as const;
export type SeriesInterval = (typeof SERIES_INTERVALS)[number];

export const MIN_SERIES_APPOINTMENTS = 2;
export const MAX_SERIES_APPOINTMENTS = 52;

const intervalSchema = z
  .string()
  .regex(/^\d{1,2}$/)
  .transform(Number)
  .pipe(
    z.custom<SeriesInterval>((value) => SERIES_INTERVALS.some((n) => n === value), {
      message: "interval",
    }),
  );

const optionalString = <T extends z.ZodType<string, string>>(schema: T) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? undefined : value))
    .pipe(schema.optional());

/** Lo que escribe el salón en el formulario. Hace falta un número de veces o una fecha. */
export const seriesRuleSchema = z
  .object({
    everyWeeks: intervalSchema,
    count: optionalString(z.string().regex(/^\d{1,2}$/)).transform((v) =>
      v === undefined ? undefined : Number(v),
    ),
    until: optionalString(z.iso.date()),
  })
  .superRefine((rule, ctx) => {
    if (rule.count === undefined && rule.until === undefined) {
      ctx.addIssue({ code: "custom", path: ["count"], message: "ends" });
    }
    if (
      rule.count !== undefined &&
      (rule.count < MIN_SERIES_APPOINTMENTS || rule.count > MAX_SERIES_APPOINTMENTS)
    ) {
      ctx.addIssue({ code: "custom", path: ["count"], message: "count" });
    }
  });
export type SeriesRule = z.output<typeof seriesRuleSchema>;

/**
 * Los instantes de la serie, empezando por el primero. Termina cuando se llega al número de
 * veces o pasa la fecha límite (la que llegue antes). Nunca más de 52.
 */
export function seriesOccurrences(options: {
  first: Temporal.Instant;
  timeZone: string;
  everyWeeks: number;
  count?: number | undefined;
  until?: string | undefined;
}): Temporal.Instant[] {
  const { first, timeZone, everyWeeks } = options;
  if (!Number.isInteger(everyWeeks) || everyWeeks < 1) throw new RangeError("everyWeeks");
  const max = Math.min(options.count ?? MAX_SERIES_APPOINTMENTS, MAX_SERIES_APPOINTMENTS);
  const until = options.until ? Temporal.PlainDate.from(options.until) : undefined;

  const start = first.toZonedDateTimeISO(timeZone);
  const result: Temporal.Instant[] = [];
  for (let i = 0; i < max; i++) {
    const next = start.add({ weeks: everyWeeks * i });
    if (until && Temporal.PlainDate.compare(next.toPlainDate(), until) > 0) break;
    result.push(next.toInstant());
  }
  return result;
}
