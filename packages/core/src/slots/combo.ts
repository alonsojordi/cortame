import { Temporal } from "../time";
import { blocksSpan, type PhaseBlock } from "./blocks";
import {
  weeklyRangesOnDate,
  DEFAULT_MAX_DAYS_AHEAD,
  DEFAULT_MIN_LEAD_MINUTES,
  SLOT_STEP_MINUTES,
  type BusyInterval,
  type ClosedDays,
  type DaySlots,
  type Slot,
  type WeeklyRange,
} from "./find-slots";

/**
 * Servicios combinados en una sola reserva (RF-15). Lógica pura, como `findSlots`.
 *
 * Cada servicio es una forma rígida: sus fases van una detrás de otra, sin esperas. El
 * cliente solo puede recibir una fase activa a la vez, así que las fases activas de todos los
 * servicios no se cruzan, pero sí pueden caer dentro de la exposición de otro servicio
 * (el tinte hace efecto mientras se corta el pelo). Se prueban todos los órdenes y se queda
 * el que termina antes; con empate, el orden en que el cliente eligió los servicios.
 */

/** Pasos de 5 minutos, como las duraciones (ADR 0024). */
const PLACE_STEP = 5;

/** Más de cuatro servicios en una reserva no se admiten (RF-15). */
export const MAX_COMBO_ITEMS = 4;
/** Tope de combinaciones de profesionales que se prueban por reserva. */
export const MAX_COMBO_ASSIGNMENTS = 24;

export interface ComboPlacement {
  /** Minutos desde el inicio de la reserva hasta el inicio de cada servicio, en el orden elegido. */
  offsets: number[];
  /** Minutos de principio a fin de toda la reserva. */
  spanMinutes: number;
}

function permutations(n: number): number[][] {
  const result: number[][] = [];
  const walk = (prefix: number[], rest: number[]) => {
    if (rest.length === 0) {
      result.push(prefix);
      return;
    }
    rest.forEach((value, i) =>
      walk([...prefix, value], [...rest.slice(0, i), ...rest.slice(i + 1)]),
    );
  };
  walk(
    [],
    Array.from({ length: n }, (_, i) => i),
  );
  return result;
}

function activeIntervals(blocks: readonly PhaseBlock[], offset: number): [number, number][] {
  return blocks
    .filter((b) => b.kind === "active")
    .map((b) => [offset + b.offsetMinutes, offset + b.offsetMinutes + b.minutes]);
}

const clashes = (a: [number, number], b: [number, number]) => a[0] < b[1] && b[0] < a[1];

/** Coloca los servicios en el tiempo sin que dos fases activas coincidan. */
export function placeCombo(items: readonly (readonly PhaseBlock[])[]): ComboPlacement {
  if (items.length === 0) return { offsets: [], spanMinutes: 0 };
  if (items.length > MAX_COMBO_ITEMS) throw new RangeError("too many services");
  const spans = items.map((blocks) => blocksSpan(blocks));
  const horizon = spans.reduce((a, b) => a + b, 0);

  let best: ComboPlacement | null = null;
  for (const order of permutations(items.length)) {
    const placed: [number, number][] = [];
    const offsets = new Array<number>(items.length).fill(0);
    for (const index of order) {
      const blocks = items[index] ?? [];
      let offset = 0;
      while (
        offset <= horizon &&
        activeIntervals(blocks, offset).some((a) => placed.some((p) => clashes(a, p)))
      ) {
        offset += PLACE_STEP;
      }
      offsets[index] = offset;
      placed.push(...activeIntervals(blocks, offset));
    }
    const span = Math.max(...offsets.map((o, i) => o + (spans[i] ?? 0)));
    if (!best || span < best.spanMinutes) best = { offsets, spanMinutes: span };
  }
  // Con varias soluciones iguales gana la primera (el orden elegido); y que el primero empiece en 0.
  const result = best as ComboPlacement;
  const shift = Math.min(...result.offsets);
  return { offsets: result.offsets.map((o) => o - shift), spanMinutes: result.spanMinutes - shift };
}

/** Lo que un servicio de la reserva necesita de cada profesional que lo hace. */
export interface ComboItemOptions {
  serviceId: string;
  /** Tramos del servicio con cada profesional que lo hace (`serviceBlocks`). */
  byStaff: ReadonlyMap<string, readonly PhaseBlock[]>;
}

export interface ComboAssignment {
  /** Profesional de cada servicio, en el orden elegido por el cliente. */
  staffIds: string[];
  placement: ComboPlacement;
  items: { serviceId: string; staffId: string; blocks: readonly PhaseBlock[] }[];
}

/**
 * Combinaciones de profesionales posibles. Con `staffChoice` fijo, todo con esa persona.
 * Se prefieren las que usan a menos personas y, entre ellas, el orden del salón.
 */
export function comboAssignments(
  items: readonly ComboItemOptions[],
  staffChoice: string | "any",
  max = MAX_COMBO_ASSIGNMENTS,
): ComboAssignment[] {
  const lists = items.map((item) =>
    [...item.byStaff.keys()].filter((id) => staffChoice === "any" || id === staffChoice),
  );
  if (lists.length === 0 || lists.some((l) => l.length === 0)) return [];

  const product: string[][] = [[]];
  let current: string[][] = product;
  for (const list of lists) {
    const next: string[][] = [];
    for (const prefix of current) for (const id of list) next.push([...prefix, id]);
    current = next;
  }
  return current
    .map((staffIds, order) => ({ staffIds, order, distinct: new Set(staffIds).size }))
    .sort((a, b) => a.distinct - b.distinct || a.order - b.order)
    .slice(0, max)
    .map(({ staffIds }) => {
      const picked = items.map((item, i) => ({
        serviceId: item.serviceId,
        staffId: staffIds[i] ?? "",
        blocks: item.byStaff.get(staffIds[i] ?? "") ?? [],
      }));
      return { staffIds, placement: placeCombo(picked.map((p) => p.blocks)), items: picked };
    });
}

export interface ComboPlan {
  spanMinutes: number;
  items: { serviceId: string; staffId: string; offsetMinutes: number }[];
}

export interface ComboSlot extends Slot {
  /** Formas de atender esa hora, de la preferida a la menos preferida. */
  plans: ComboPlan[];
}

export interface ComboDaySlots extends DaySlots {
  slots: ComboSlot[];
}

export interface ComboQuery {
  timeZone: string;
  from: Temporal.PlainDate;
  to: Temporal.PlainDate;
  now: Temporal.Instant;
  closures: readonly ClosedDays[];
  assignments: readonly ComboAssignment[];
  /** Horario ya resuelto de cada profesional. */
  hours: ReadonlyMap<string, readonly WeeklyRange[]>;
  /** Ausencias, bloqueos y tramos activos de otras citas de cada profesional. */
  busy: ReadonlyMap<string, readonly BusyInterval[]>;
  stepMinutes?: number;
  minLeadMinutes?: number;
  maxDaysAhead?: number;
}

const overlaps = (a: BusyInterval, b: BusyInterval) =>
  Temporal.Instant.compare(a.start, b.end) < 0 && Temporal.Instant.compare(b.start, a.end) < 0;

/** Huecos de una reserva combinada, día a día. Una hora vale si alguna combinación cabe. */
export function findComboSlots(query: ComboQuery): ComboDaySlots[] {
  const step = query.stepMinutes ?? SLOT_STEP_MINUTES;
  if (step <= 0) throw new RangeError("stepMinutes must be positive");
  const earliest = query.now.add({ minutes: query.minLeadMinutes ?? DEFAULT_MIN_LEAD_MINUTES });
  const today = query.now.toZonedDateTimeISO(query.timeZone).toPlainDate();
  const lastDay = today.add({ days: query.maxDaysAhead ?? DEFAULT_MAX_DAYS_AHEAD });
  const from = Temporal.PlainDate.compare(query.from, today) < 0 ? today : query.from;
  const to = Temporal.PlainDate.compare(query.to, lastDay) > 0 ? lastDay : query.to;

  const days: ComboDaySlots[] = [];
  for (let date = from; Temporal.PlainDate.compare(date, to) <= 0; date = date.add({ days: 1 })) {
    const closed = query.closures.some(
      (c) =>
        Temporal.PlainDate.compare(c.startsOn, date) <= 0 &&
        Temporal.PlainDate.compare(date, c.endsOn) <= 0,
    );
    if (closed) {
      days.push({ date, slots: [] });
      continue;
    }

    const shiftsOf = new Map<string, BusyInterval[]>();
    const shifts = (staffId: string) => {
      let list = shiftsOf.get(staffId);
      if (!list) {
        list = weeklyRangesOnDate(date, query.hours.get(staffId) ?? [], query.timeZone);
        shiftsOf.set(staffId, list);
      }
      return list;
    };

    const byStart = new Map<bigint, ComboSlot>();
    for (const assignment of query.assignments) {
      const staffIds = [...new Set(assignment.staffIds)];
      const anchors = new Map<bigint, Temporal.Instant>();
      for (const id of staffIds) {
        for (const shift of shifts(id)) anchors.set(shift.start.epochNanoseconds, shift.start);
      }
      const starts = new Map<bigint, Temporal.Instant>();
      for (const anchor of anchors.values()) {
        const limit = [...shifts(staffIds[0] ?? "")].at(-1)?.end ?? anchor;
        for (
          let start = anchor;
          Temporal.Instant.compare(start, limit) < 0;
          start = start.add({ minutes: step })
        ) {
          starts.set(start.epochNanoseconds, start);
        }
      }

      for (const start of starts.values()) {
        if (Temporal.Instant.compare(start, earliest) < 0) continue;
        const fits = staffIds.every((staffId) => {
          // El tramo de esta persona (de su primera a su última fase) cabe en uno de sus turnos…
          const own = assignment.items
            .map((item, i) => ({ item, offset: assignment.placement.offsets[i] ?? 0 }))
            .filter(({ item }) => item.staffId === staffId);
          const first = Math.min(...own.map(({ offset }) => offset));
          const last = Math.max(...own.map(({ item, offset }) => offset + blocksSpan(item.blocks)));
          const range = { start: start.add({ minutes: first }), end: start.add({ minutes: last }) };
          const inShift = shifts(staffId).some(
            (s) =>
              Temporal.Instant.compare(s.start, range.start) <= 0 &&
              Temporal.Instant.compare(range.end, s.end) <= 0,
          );
          if (!inShift) return false;
          // …y sus fases activas no chocan con nada.
          const busy = query.busy.get(staffId) ?? [];
          return own.every(({ item, offset }) =>
            item.blocks
              .filter((b) => b.kind === "active")
              .every((b) => {
                const candidate = {
                  start: start.add({ minutes: offset + b.offsetMinutes }),
                  end: start.add({ minutes: offset + b.offsetMinutes + b.minutes }),
                };
                return !busy.some((x) => overlaps(candidate, x));
              }),
          );
        });
        if (!fits) continue;

        const plan: ComboPlan = {
          spanMinutes: assignment.placement.spanMinutes,
          items: assignment.items.map((item, i) => ({
            serviceId: item.serviceId,
            staffId: item.staffId,
            offsetMinutes: assignment.placement.offsets[i] ?? 0,
          })),
        };
        const slot = byStart.get(start.epochNanoseconds);
        if (slot) {
          slot.plans.push(plan);
          for (const id of staffIds) if (!slot.staffIds.includes(id)) slot.staffIds.push(id);
        } else {
          byStart.set(start.epochNanoseconds, { start, staffIds: [...staffIds], plans: [plan] });
        }
      }
    }
    days.push({
      date,
      slots: [...byStart.values()].sort((a, b) => Temporal.Instant.compare(a.start, b.start)),
    });
  }
  return days;
}
