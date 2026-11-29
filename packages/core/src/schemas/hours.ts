import { z } from "zod";
import {
  WEEKDAYS,
  compareDates,
  compareTimes,
  daysBetween,
  parseDate,
  parseTime,
  type TimeRange,
  type Weekday,
} from "../time";

/** Como máximo dos tramos por día: mañana y tarde (el hueco entre ambos es el descanso). */
export const MAX_RANGES_PER_DAY = 2;
/** Un cierre (vacaciones) dura como mucho un año. */
export const MAX_CLOSURE_DAYS = 366;

export interface DayRanges {
  weekday: Weekday;
  ranges: TimeRange[];
}

/** Horario por defecto al crear un salón: de lunes a sábado, de 9:30 a 20:00. */
export const DEFAULT_WEEKLY_HOURS: readonly DayRanges[] = WEEKDAYS.map((weekday) => ({
  weekday,
  ranges: weekday === 7 ? [] : [{ startsAt: "09:30", endsAt: "20:00" }],
}));

const timeOfDay = z.string().refine((v) => parseTime(v) !== null, { message: "time" });
const calendarDate = z.string().refine((v) => parseDate(v) !== null, { message: "date" });

// Zod 4 ejecuta los refine del objeto aunque falle un campo: estas comprobaciones evitan
// comparar horas o fechas mal escritas (ese error ya lo ha marcado su campo).
const validTimes = (r: { startsAt: string; endsAt: string }) =>
  parseTime(r.startsAt) !== null && parseTime(r.endsAt) !== null;
const validDates = (c: { startsOn: string; endsOn: string }) =>
  parseDate(c.startsOn) !== null && parseDate(c.endsOn) !== null;

const rangeSchema = z
  .object({ startsAt: timeOfDay, endsAt: timeOfDay })
  .refine((r) => !validTimes(r) || compareTimes(r.startsAt, r.endsAt) < 0, { message: "order" });

const daySchema = z
  .object({
    weekday: z
      .number()
      .int()
      .refine((d): d is Weekday => (WEEKDAYS as readonly number[]).includes(d)),
    ranges: z.array(rangeSchema).max(MAX_RANGES_PER_DAY, { message: "tooMany" }),
  })
  .refine(
    (day) => {
      if (!day.ranges.every(validTimes)) return true;
      const sorted = [...day.ranges].sort((a, b) => compareTimes(a.startsAt, b.startsAt));
      return sorted.every(
        (r, i) => i === 0 || compareTimes(sorted[i - 1]?.endsAt ?? r.startsAt, r.startsAt) <= 0,
      );
    },
    { message: "overlap", path: ["ranges"] },
  );

/** Horario semanal: una entrada por día de la semana, sin repetir. Día sin tramos = cerrado. */
export const weeklyHoursSchema = z
  .array(daySchema)
  .max(7)
  .refine((days) => new Set(days.map((d) => d.weekday)).size === days.length, {
    message: "duplicate",
  });
export type WeeklyHours = z.output<typeof weeklyHoursSchema>;

/** Día o días de cierre del salón (festivos, vacaciones). Fechas en el calendario del salón. */
export const closureSchema = z
  .object({
    startsOn: calendarDate,
    endsOn: calendarDate,
    name: z
      .string()
      .trim()
      .max(60)
      .transform((v) => (v === "" ? null : v)),
  })
  .refine((c) => !validDates(c) || compareDates(c.startsOn, c.endsOn) <= 0, {
    message: "order",
    path: ["endsOn"],
  })
  .refine((c) => !validDates(c) || daysBetween(c.startsOn, c.endsOn) < MAX_CLOSURE_DAYS, {
    message: "tooLong",
    path: ["endsOn"],
  });
export type ClosureInput = z.input<typeof closureSchema>;
export type Closure = z.output<typeof closureSchema>;
