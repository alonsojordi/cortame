import { Temporal, type CombTooth, type Slot } from "@cortame/core";

/** Las horas antes de esta van en "mañana" y las demás en "tarde". */
export const AFTERNOON_FROM = Temporal.PlainTime.from("14:00");

export interface GridCell {
  /** Columna dentro de la hora: 0 = en punto, 1 = y cuarto, 2 = y media, 3 = menos cuarto. */
  column: number;
  start: Temporal.Instant;
  free: boolean;
}

export interface GridRow {
  /** Hora local del salón en punto ("09:00"). */
  hour: string;
  cells: GridCell[];
}

export interface GridPart {
  part: "morning" | "afternoon";
  rows: GridRow[];
  free: number;
}

/**
 * Reparte las franjas del día en filas de una hora con cuatro cuartos (propuesta B3): las
 * libres se pueden pulsar y las ocupadas se ven en gris. Las horas libres que no caen en
 * el peine del salón (no debería pasar) se añaden igualmente, para no esconder ninguna.
 */
export function hourGrid(
  teeth: readonly CombTooth[],
  slots: readonly Slot[],
  timeZone: string,
): GridPart[] {
  const cells = new Map<bigint, { start: Temporal.Instant; free: boolean }>();
  for (const tooth of teeth) cells.set(tooth.start.epochNanoseconds, tooth);
  for (const slot of slots)
    cells.set(slot.start.epochNanoseconds, { start: slot.start, free: true });

  const sorted = [...cells.values()].sort((a, b) => Temporal.Instant.compare(a.start, b.start));
  const parts: GridPart[] = [
    { part: "morning", rows: [], free: 0 },
    { part: "afternoon", rows: [], free: 0 },
  ];
  for (const cell of sorted) {
    const time = cell.start.toZonedDateTimeISO(timeZone).toPlainTime();
    const part = Temporal.PlainTime.compare(time, AFTERNOON_FROM) < 0 ? parts[0] : parts[1];
    if (!part) continue;
    const hour = time.with({ minute: 0 }).toString({ smallestUnit: "minute" });
    let row = part.rows.at(-1);
    if (!row || row.hour !== hour) {
      row = { hour, cells: [] };
      part.rows.push(row);
    }
    const column = Math.floor(time.minute / 15);
    // Si dos franjas caen en el mismo cuarto (paso distinto de 15 min), se queda la libre.
    const same = row.cells.find((c) => c.column === column);
    if (!same) row.cells.push({ column, start: cell.start, free: cell.free });
    else if (cell.free && !same.free) Object.assign(same, { start: cell.start, free: true });
    else continue;
    if (cell.free) part.free += 1;
  }
  return parts.filter((p) => p.rows.length > 0);
}
