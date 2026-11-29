import {
  WEEKDAYS,
  compareTimes,
  weeklyHoursSchema,
  type DayRanges,
  type Weekday,
  type WeeklyHours,
} from "@cortame/core";

/** Un día del formulario de horario semanal, tal como lo ve la persona. */
export interface DayFormValues {
  open: boolean;
  /** "Cierra a mediodía": muestra un segundo tramo. */
  split: boolean;
  first: { startsAt: string; endsAt: string };
  second: { startsAt: string; endsAt: string };
}

export type WeekFormValues = Record<Weekday, DayFormValues>;
export type DayError = "order" | "overlap";
export type WeekErrors = Partial<Record<Weekday, DayError>>;

/** Valores que aparecen al abrir un día que estaba cerrado. */
const DEFAULT_FIRST = { startsAt: "09:30", endsAt: "14:00" };
const DEFAULT_SECOND = { startsAt: "16:30", endsAt: "20:00" };

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export function toWeekFormValues(days: readonly DayRanges[]): WeekFormValues {
  const byDay = new Map(days.map((d) => [d.weekday, d.ranges]));
  const entries = WEEKDAYS.map((weekday): [Weekday, DayFormValues] => {
    const [first, second] = byDay.get(weekday) ?? [];
    return [
      weekday,
      {
        open: Boolean(first),
        split: Boolean(second),
        first: first ? { ...first } : { startsAt: "09:30", endsAt: "20:00" },
        second: second ? { ...second } : { ...DEFAULT_SECOND },
      },
    ];
  });
  return Object.fromEntries(entries) as WeekFormValues;
}

/** Lee el formulario: open-<día>, split-<día>, start-<día>-1, end-<día>-1, start-<día>-2… */
export function readWeekForm(formData: FormData): WeekFormValues {
  const entries = WEEKDAYS.map((d): [Weekday, DayFormValues] => [
    d,
    {
      open: formData.get(`open-${d}`) === "on",
      split: formData.get(`split-${d}`) === "on",
      first: {
        startsAt: text(formData, `start-${d}-1`) || DEFAULT_FIRST.startsAt,
        endsAt: text(formData, `end-${d}-1`) || DEFAULT_FIRST.endsAt,
      },
      second: {
        startsAt: text(formData, `start-${d}-2`) || DEFAULT_SECOND.startsAt,
        endsAt: text(formData, `end-${d}-2`) || DEFAULT_SECOND.endsAt,
      },
    },
  ]);
  return Object.fromEntries(entries) as WeekFormValues;
}

/**
 * Valida el horario con weeklyHoursSchema (RNF-20), día a día para poder marcar el día
 * que falla. Devuelve el horario listo para guardar o los errores por día.
 */
export function parseWeekForm(
  values: WeekFormValues,
): { ok: true; hours: WeeklyHours } | { ok: false; errors: WeekErrors } {
  const errors: WeekErrors = {};
  const hours: WeeklyHours = [];
  for (const weekday of WEEKDAYS) {
    const day = values[weekday];
    const ranges = !day.open ? [] : day.split ? [day.first, day.second] : [day.first];
    const parsed = weeklyHoursSchema.safeParse([{ weekday, ranges }]);
    if (parsed.success) {
      hours.push(...parsed.data);
    } else {
      const overlap = parsed.error.issues.some((i) => i.message === "overlap");
      errors[weekday] = overlap ? "overlap" : "order";
    }
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, hours };
}

/** Formato que esperan public.save_salon_hours y public.save_staff_hours. */
export function toRpcHours(hours: WeeklyHours) {
  return hours.flatMap((day) =>
    day.ranges.map((r) => ({ weekday: day.weekday, starts_at: r.startsAt, ends_at: r.endsAt })),
  );
}

/** Filas de working_hours ("09:30:00") agrupadas por día. */
export function fromRows(
  rows: readonly { weekday: number; starts_at: string; ends_at: string }[],
): DayRanges[] {
  return WEEKDAYS.map((weekday) => ({
    weekday,
    ranges: rows
      .filter((r) => r.weekday === weekday)
      .map((r) => ({ startsAt: r.starts_at.slice(0, 5), endsAt: r.ends_at.slice(0, 5) }))
      .sort((a, b) => compareTimes(a.startsAt, b.startsAt)),
  }));
}

/**
 * Resumen corto de un horario: agrupa los días seguidos con las mismas horas
 * ("Lunes a sábado 09:30–20:00"). Los días cerrados no salen.
 */
export function summarizeWeek(
  days: readonly DayRanges[],
  dayName: (day: Weekday) => string,
  dayRange: (from: string, to: string) => string,
): string[] {
  const key = (d: DayRanges) => d.ranges.map((r) => `${r.startsAt}–${r.endsAt}`).join(" · ");
  const groups: { from: Weekday; to: Weekday; hours: string }[] = [];
  for (const day of days) {
    if (day.ranges.length === 0) continue;
    const hours = key(day);
    const last = groups.at(-1);
    if (last && last.hours === hours && last.to === day.weekday - 1) last.to = day.weekday;
    else groups.push({ from: day.weekday, to: day.weekday, hours });
  }
  return groups.map((g) =>
    g.from === g.to
      ? `${dayName(g.from)} ${g.hours}`
      : `${dayRange(dayName(g.from), dayName(g.to))} ${g.hours}`,
  );
}
