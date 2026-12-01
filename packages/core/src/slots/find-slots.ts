import { intervalsOnDate, Temporal, type Interval, type Weekday } from "../time";
import type { PhaseBlock } from "./blocks";

/**
 * Motor de huecos (RF-32, RNF-81). Lógica pura: no lee la base de datos ni el reloj.
 * Todo lo que necesita entra por parámetros y devuelve las horas de inicio libres.
 *
 * Reglas:
 * - Un servicio entero (`durationMinutes`: fases + ajuste del profesional + limpieza) tiene
 *   que caber en un tramo del horario. Pero solo sus fases activas (`blocks`) ocupan al
 *   profesional: durante una exposición puede atender a otra persona (RF-14). Sin `blocks`,
 *   el servicio ocupa todo el tiempo.
 * - Las horas de inicio van de `stepMinutes` en `stepMinutes` desde el inicio de cada
 *   tramo del horario, en tiempo real transcurrido (los días de cambio de hora también).
 * - Las horas locales que no existen o se repiten se resuelven como dice el ADR 0008,
 *   con `localToInstant` de `time.ts`.
 */

/** Un tramo del horario semanal en hora local del salón ("09:30" a "14:00"). */
export interface WeeklyRange {
  weekday: Weekday;
  startsAt: string;
  endsAt: string;
}

/** Un tramo de tiempo real, medio abierto: [start, end). */
export type BusyInterval = Interval;

/** Cierre del salón por días completos, ambos incluidos (festivos, vacaciones). */
export interface ClosedDays {
  startsOn: Temporal.PlainDate;
  endsOn: Temporal.PlainDate;
}

export interface StaffAvailability {
  staffId: string;
  /** Horario ya resuelto: el del salón o el propio del profesional. */
  weeklyHours: readonly WeeklyRange[];
  /** Minutos que ocupa el servicio con este profesional (fases + ajuste + limpieza). */
  durationMinutes: number;
  /**
   * Tramos del servicio con este profesional (`serviceBlocks`). Solo los `active` chocan con
   * `busy`. Si no se indica, todo el tiempo cuenta como ocupado.
   */
  blocks?: readonly PhaseBlock[];
  /** Ausencias, bloqueos y citas ya reservadas de este profesional. */
  busy: readonly BusyInterval[];
}

export interface SlotQuery {
  timeZone: string;
  /** Primer y último día a calcular, en el calendario del salón (ambos incluidos). */
  from: Temporal.PlainDate;
  to: Temporal.PlainDate;
  now: Temporal.Instant;
  closures: readonly ClosedDays[];
  staff: readonly StaffAvailability[];
  stepMinutes?: number;
  /** No se puede reservar con menos antelación que esta. */
  minLeadMinutes?: number;
  /** No se puede reservar más allá de estos días desde hoy. */
  maxDaysAhead?: number;
}

export interface Slot {
  start: Temporal.Instant;
  /** Profesionales libres a esa hora, en el orden en que llegaron. */
  staffIds: string[];
}

export interface DaySlots {
  date: Temporal.PlainDate;
  slots: Slot[];
}

export const SLOT_STEP_MINUTES = 15;
export const DEFAULT_MIN_LEAD_MINUTES = 60;
export const DEFAULT_MAX_DAYS_AHEAD = 60;

/**
 * Tramos reales de un horario semanal en un día concreto, ordenados. Los días de cambio
 * de hora los resuelve `time.ts` (ADR 0008).
 */
export function weeklyRangesOnDate(
  date: Temporal.PlainDate,
  ranges: readonly WeeklyRange[],
  timeZone: string,
): BusyInterval[] {
  return intervalsOnDate(
    date.toString(),
    ranges.filter((r) => r.weekday === date.dayOfWeek),
    timeZone,
  )
    .filter((i) => Temporal.Instant.compare(i.start, i.end) < 0)
    .sort((a, b) => Temporal.Instant.compare(a.start, b.start));
}

function overlaps(a: BusyInterval, b: BusyInterval): boolean {
  return (
    Temporal.Instant.compare(a.start, b.end) < 0 && Temporal.Instant.compare(b.start, a.end) < 0
  );
}

function isClosed(date: Temporal.PlainDate, closures: readonly ClosedDays[]): boolean {
  return closures.some(
    (c) =>
      Temporal.PlainDate.compare(c.startsOn, date) <= 0 &&
      Temporal.PlainDate.compare(date, c.endsOn) <= 0,
  );
}

/** Horas de inicio libres de un profesional en un día. */
function staffStartsOnDate(
  date: Temporal.PlainDate,
  staff: StaffAvailability,
  timeZone: string,
  step: Temporal.Duration,
  earliest: Temporal.Instant,
): Temporal.Instant[] {
  if (staff.durationMinutes <= 0) return [];
  const length = Temporal.Duration.from({ minutes: staff.durationMinutes });
  const active = (
    staff.blocks
      ? staff.blocks.filter((b) => b.kind === "active")
      : [{ offsetMinutes: 0, minutes: staff.durationMinutes }]
  ).map((b) => ({
    from: Temporal.Duration.from({ minutes: b.offsetMinutes }),
    to: Temporal.Duration.from({ minutes: b.offsetMinutes + b.minutes }),
  }));
  const starts: Temporal.Instant[] = [];
  for (const shift of weeklyRangesOnDate(date, staff.weeklyHours, timeZone)) {
    for (
      let start = shift.start;
      Temporal.Instant.compare(start.add(length), shift.end) <= 0;
      start = start.add(step)
    ) {
      if (Temporal.Instant.compare(start, earliest) < 0) continue;
      const collides = active.some((block) => {
        const candidate = { start: start.add(block.from), end: start.add(block.to) };
        return staff.busy.some((b) => overlaps(candidate, b));
      });
      if (collides) continue;
      starts.push(start);
    }
  }
  return starts;
}

/**
 * Horas libres para un servicio, día a día. Cada hora lleva los profesionales que
 * podrían atenderla; con "me da igual" vale cualquiera de ellos.
 */
export function findSlots(query: SlotQuery): DaySlots[] {
  const stepMinutes = query.stepMinutes ?? SLOT_STEP_MINUTES;
  const minLead = query.minLeadMinutes ?? DEFAULT_MIN_LEAD_MINUTES;
  const maxDays = query.maxDaysAhead ?? DEFAULT_MAX_DAYS_AHEAD;
  if (stepMinutes <= 0) throw new RangeError("stepMinutes must be positive");

  const step = Temporal.Duration.from({ minutes: stepMinutes });
  const earliest = query.now.add({ minutes: minLead });
  const today = query.now.toZonedDateTimeISO(query.timeZone).toPlainDate();
  const lastDay = today.add({ days: maxDays });
  const from = Temporal.PlainDate.compare(query.from, today) < 0 ? today : query.from;
  const to = Temporal.PlainDate.compare(query.to, lastDay) > 0 ? lastDay : query.to;

  const days: DaySlots[] = [];
  for (let date = from; Temporal.PlainDate.compare(date, to) <= 0; date = date.add({ days: 1 })) {
    if (isClosed(date, query.closures)) {
      days.push({ date, slots: [] });
      continue;
    }
    const byStart = new Map<bigint, Slot>();
    for (const staff of query.staff) {
      for (const start of staffStartsOnDate(date, staff, query.timeZone, step, earliest)) {
        const key = start.epochNanoseconds;
        const slot = byStart.get(key);
        if (slot) slot.staffIds.push(staff.staffId);
        else byStart.set(key, { start, staffIds: [staff.staffId] });
      }
    }
    const slots = [...byStart.values()].sort((a, b) => Temporal.Instant.compare(a.start, b.start));
    days.push({ date, slots });
  }
  return days;
}

/** Las `count` horas libres más cercanas a `target` (para "ese hueco lo acaba de coger otra persona"). */
export function nearestSlots(
  days: readonly DaySlots[],
  target: Temporal.Instant,
  count = 3,
): Slot[] {
  const distance = (s: Slot) =>
    Math.abs(Number(s.start.epochNanoseconds - target.epochNanoseconds));
  return days
    .flatMap((d) => d.slots)
    .filter((s) => s.start.epochNanoseconds !== target.epochNanoseconds)
    .sort((a, b) => distance(a) - distance(b) || Temporal.Instant.compare(a.start, b.start))
    .slice(0, count)
    .sort((a, b) => Temporal.Instant.compare(a.start, b.start));
}

export interface DayCell {
  start: Temporal.Instant;
  free: boolean;
}

/**
 * Las horas del día (`docs/05-diseno.md` §2): una celda por cada franja del horario del
 * salón. Una celda está libre si a esa hora empieza un hueco reservable.
 */
export function dayCells(
  date: Temporal.PlainDate,
  salonHours: readonly WeeklyRange[],
  timeZone: string,
  slots: readonly Slot[],
  stepMinutes = SLOT_STEP_MINUTES,
): DayCell[] {
  const free = new Set(slots.map((s) => s.start.epochNanoseconds));
  const step = Temporal.Duration.from({ minutes: stepMinutes });
  const cells: DayCell[] = [];
  for (const range of weeklyRangesOnDate(date, salonHours, timeZone)) {
    for (
      let start = range.start;
      Temporal.Instant.compare(start, range.end) < 0;
      start = start.add(step)
    ) {
      cells.push({ start, free: free.has(start.epochNanoseconds) });
    }
  }
  return cells;
}
