import { Temporal } from "../time";

/**
 * Colocación de las citas en la rejilla de la agenda (RF-20). La rejilla va en hora de
 * pared del salón, en filas de 15 minutos: así un día de cambio de hora sigue leyéndose
 * como el reloj del salón. Es lógica pura; la página solo pinta lo que sale de aquí.
 */
export const AGENDA_STEP_MINUTES = 15;

/** Si el salón no abre ese día y no hay citas, se enseña este tramo. */
export const DEFAULT_AGENDA_WINDOW = { startMinute: 9 * 60, endMinute: 20 * 60 } as const;

export interface AgendaWindow {
  /** Minutos desde la medianoche local, múltiplo de 30. */
  startMinute: number;
  endMinute: number;
}

export interface AgendaPlacement {
  /** Fila de la rejilla, desde 1. */
  row: number;
  /** Filas que ocupa, como mínimo 1. */
  span: number;
}

interface Span {
  start: Temporal.Instant;
  end: Temporal.Instant;
}

/** Minutos de pared desde la medianoche del día `date` en `timeZone`, recortados al día. */
function wallMinutes(instant: Temporal.Instant, date: Temporal.PlainDate, timeZone: string) {
  const local = instant.toZonedDateTimeISO(timeZone);
  const day = local.toPlainDate();
  const cmp = Temporal.PlainDate.compare(day, date);
  if (cmp < 0) return 0;
  if (cmp > 0) return 24 * 60;
  return local.hour * 60 + local.minute;
}

/**
 * Tramo de horas que enseña la agenda de un día: de la primera apertura (o cita) a la última
 * hora de cierre (o fin de cita), redondeado a medias horas.
 */
export function agendaWindow(
  date: Temporal.PlainDate,
  timeZone: string,
  open: Span[],
  items: Span[],
): AgendaWindow {
  const spans = [...open, ...items];
  if (spans.length === 0) return { ...DEFAULT_AGENDA_WINDOW };
  let start = 24 * 60;
  let end = 0;
  for (const span of spans) {
    start = Math.min(start, wallMinutes(span.start, date, timeZone));
    end = Math.max(end, wallMinutes(span.end, date, timeZone));
  }
  start = Math.floor(start / 30) * 30;
  end = Math.min(24 * 60, Math.ceil(end / 30) * 30);
  if (end <= start) return { ...DEFAULT_AGENDA_WINDOW };
  return { startMinute: start, endMinute: end };
}

export function agendaRows(window: AgendaWindow): number {
  return (window.endMinute - window.startMinute) / AGENDA_STEP_MINUTES;
}

/** Dónde va una cita en la rejilla del día, o null si no cae en ese día. */
export function placeOnAgenda(
  span: Span,
  date: Temporal.PlainDate,
  timeZone: string,
  window: AgendaWindow,
): AgendaPlacement | null {
  const from = Math.max(wallMinutes(span.start, date, timeZone), window.startMinute);
  const to = Math.min(wallMinutes(span.end, date, timeZone), window.endMinute);
  if (to <= from) return null;
  const firstRow = Math.floor((from - window.startMinute) / AGENDA_STEP_MINUTES);
  const lastRow = Math.ceil((to - window.startMinute) / AGENDA_STEP_MINUTES);
  return { row: firstRow + 1, span: Math.max(1, lastRow - firstRow) };
}

/** Las horas en punto y las medias de la rejilla, con su fila, para la columna de horas. */
export function agendaTimeLabels(window: AgendaWindow): { row: number; label: string }[] {
  const labels: { row: number; label: string }[] = [];
  for (let minute = window.startMinute; minute < window.endMinute; minute += 30) {
    const time = Temporal.PlainTime.from({ hour: Math.floor(minute / 60), minute: minute % 60 });
    labels.push({
      row: (minute - window.startMinute) / AGENDA_STEP_MINUTES + 1,
      label: time.toString({ smallestUnit: "minute" }),
    });
  }
  return labels;
}

/** Instante de una fila de la rejilla, para crear una cita tocando un hueco. */
export function agendaRowInstant(
  date: Temporal.PlainDate,
  timeZone: string,
  window: AgendaWindow,
  row: number,
): Temporal.Instant {
  const minute = window.startMinute + (row - 1) * AGENDA_STEP_MINUTES;
  return date
    .toPlainDateTime(
      Temporal.PlainTime.from({ hour: Math.floor(minute / 60), minute: minute % 60 }),
    )
    .toZonedDateTime(timeZone, { disambiguation: "compatible" })
    .toInstant();
}

/** Lunes de la semana de `date` (ISO 8601). */
export function weekStart(date: Temporal.PlainDate): Temporal.PlainDate {
  return date.subtract({ days: date.dayOfWeek - 1 });
}
