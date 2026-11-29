/**
 * Fechas y horas de Cortame (ADR 0008). Es el único archivo que importa Temporal:
 * cuando Safari y Hermes lo traigan de serie, se cambia aquí y en ningún otro sitio.
 *
 * Tres tipos de dato, que no se mezclan:
 * - hora del día sin fecha ("09:30"): Temporal.PlainTime;
 * - día del calendario del salón ("2026-12-25"): Temporal.PlainDate;
 * - instante real, en UTC: Temporal.Instant.
 */
import { Temporal } from "temporal-polyfill";

export { Temporal };

/** Día de la semana ISO 8601, como Temporal: 1 = lunes … 7 = domingo. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7];

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** "09:30" → PlainTime, o null si no es una hora HH:MM válida. */
export function parseTime(value: string): Temporal.PlainTime | null {
  if (!TIME_RE.test(value)) return null;
  return Temporal.PlainTime.from(value);
}

/** "2026-12-25" → PlainDate, o null si no es una fecha real. */
export function parseDate(value: string): Temporal.PlainDate | null {
  if (!DATE_RE.test(value)) return null;
  try {
    return Temporal.PlainDate.from(value, { overflow: "reject" });
  } catch {
    return null;
  }
}

/** Compara dos horas HH:MM ya validadas: negativo, 0 o positivo. */
export function compareTimes(a: string, b: string): number {
  return Temporal.PlainTime.compare(Temporal.PlainTime.from(a), Temporal.PlainTime.from(b));
}

/** Compara dos fechas AAAA-MM-DD ya validadas. */
export function compareDates(a: string, b: string): number {
  return Temporal.PlainDate.compare(Temporal.PlainDate.from(a), Temporal.PlainDate.from(b));
}

/** Días entre dos fechas (b - a). */
export function daysBetween(a: string, b: string): number {
  return Temporal.PlainDate.from(a).until(Temporal.PlainDate.from(b), { largestUnit: "days" }).days;
}

/** Día de la semana de una fecha del calendario. */
export function weekdayOf(date: string): Weekday {
  return Temporal.PlainDate.from(date).dayOfWeek as Weekday;
}

/** Fecha de hoy en la zona horaria del salón. */
export function todayIn(timeZone: string): string {
  return Temporal.Now.plainDateISO(timeZone).toString();
}

/**
 * Instante UTC de una hora local del salón.
 * Los días de cambio de hora se resuelven con `compatible` (ADR 0008):
 * - una hora que no existe (2:30 del último domingo de marzo) pasa a la siguiente que sí (3:30);
 * - una hora repetida (2:30 del último domingo de octubre) toma la primera vez que ocurre.
 */
export function localToInstant(date: string, time: string, timeZone: string): Temporal.Instant {
  return Temporal.PlainDate.from(date)
    .toPlainDateTime(Temporal.PlainTime.from(time))
    .toZonedDateTime(timeZone, { disambiguation: "compatible" })
    .toInstant();
}

export interface TimeRange {
  startsAt: string;
  endsAt: string;
}

export interface Interval {
  start: Temporal.Instant;
  end: Temporal.Instant;
}

/** Tramos de un horario semanal para una fecha concreta, como instantes UTC. */
export function intervalsOnDate(
  date: string,
  ranges: readonly TimeRange[],
  timeZone: string,
): Interval[] {
  return ranges.map((r) => ({
    start: localToInstant(date, r.startsAt, timeZone),
    end: localToInstant(date, r.endsAt, timeZone),
  }));
}

/** Minutos que dura un intervalo real (los cambios de hora cuentan). */
export function intervalMinutes(interval: Interval): number {
  return interval.start.until(interval.end, { largestUnit: "minutes" }).minutes;
}

/** Fecha del calendario en el idioma de la persona ("25 dic 2026"). */
export function formatDate(date: string, locale: string): string {
  return Temporal.PlainDate.from(date).toLocaleString(locale, { dateStyle: "medium" });
}

/** Horas de 15 en 15 minutos para los desplegables ("00:00" … "23:45"). */
export const TIME_OPTIONS: readonly string[] = Array.from({ length: 96 }, (_, i) =>
  Temporal.PlainTime.from({ hour: Math.floor(i / 4), minute: (i % 4) * 15 })
    .toString()
    .slice(0, 5),
);

/** Primer instante de un día del calendario en la zona del salón (no siempre son las 0:00). */
export function startOfDay(date: string, timeZone: string): Temporal.Instant {
  return Temporal.PlainDate.from(date).toZonedDateTime({ timeZone }).toInstant();
}

/** Día siguiente a una fecha del calendario. */
export function nextDay(date: string): string {
  return Temporal.PlainDate.from(date).add({ days: 1 }).toString();
}

/** Fecha y hora locales del salón de un instante UTC. */
export function instantToLocal(
  instant: Temporal.Instant | string,
  timeZone: string,
): { date: string; time: string } {
  const zoned = Temporal.Instant.from(instant).toZonedDateTimeISO(timeZone);
  return { date: zoned.toPlainDate().toString(), time: zoned.toPlainTime().toString().slice(0, 5) };
}

/** Día anterior a una fecha del calendario. */
export function previousDay(date: string): string {
  return Temporal.PlainDate.from(date).subtract({ days: 1 }).toString();
}

/**
 * Lee un tstzrange de Postgres con el fin excluido: ["2026-08-02 22:00:00+00","…").
 * Devuelve null si no tiene esa forma.
 */
export function parseTstzRange(value: string): Interval | null {
  const match = /^\["?([^",]+)"?,"?([^",]+)"?\)$/.exec(value);
  if (!match?.[1] || !match[2]) return null;
  try {
    return { start: Temporal.Instant.from(match[1]), end: Temporal.Instant.from(match[2]) };
  } catch {
    return null;
  }
}
