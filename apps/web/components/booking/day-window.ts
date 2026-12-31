import { Temporal } from "@cortame/core";

/** Días que enseña la tira de días: dos semanas. */
export const DAYS_SHOWN = 14;

export interface DayWindow {
  /** Primer y último día de la tira. */
  start: Temporal.PlainDate;
  end: Temporal.PlainDate;
  /** Primer día de las dos semanas anteriores o siguientes, si las hay. */
  previous: Temporal.PlainDate | null;
  next: Temporal.PlainDate | null;
}

/**
 * Las dos semanas que enseña la tira de días (RF-36). Se cuentan en bloques de 14 días desde hoy
 * y el bloque sale del día elegido en la dirección, así que no hace falta ningún parámetro nuevo:
 * «Ver más días» lleva al primer día del bloque siguiente. Un día raro o pasado vale como hoy.
 * `maxDaysAhead` es la antelación máxima del salón: no se ofrece un bloque que empiece más allá.
 */
export function dayWindow(
  today: Temporal.PlainDate,
  chosen: string | undefined,
  maxDaysAhead: number,
): DayWindow {
  let offset = 0;
  if (chosen && /^\d{4}-\d{2}-\d{2}$/.test(chosen)) {
    try {
      offset = Math.max(
        0,
        Temporal.PlainDate.from(chosen).since(today, { largestUnit: "day" }).days,
      );
    } catch {
      offset = 0;
    }
  }
  const block = Math.min(Math.floor(offset / DAYS_SHOWN), Math.floor(maxDaysAhead / DAYS_SHOWN));
  const start = today.add({ days: block * DAYS_SHOWN });
  const nextStart = start.add({ days: DAYS_SHOWN });
  return {
    start,
    end: start.add({ days: DAYS_SHOWN - 1 }),
    previous: block > 0 ? start.subtract({ days: DAYS_SHOWN }) : null,
    next: nextStart.since(today, { largestUnit: "day" }).days < maxDaysAhead ? nextStart : null,
  };
}
