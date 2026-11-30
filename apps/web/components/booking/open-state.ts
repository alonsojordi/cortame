import { Temporal, weeklyRangesOnDate, type WeeklyRange } from "@cortame/core";

export type OpenState =
  | { kind: "open"; until: Temporal.Instant }
  | { kind: "opens"; at: Temporal.Instant }
  | { kind: "closed" };

/**
 * Si el salón está abierto ahora (propuesta C1): "abierto hasta las 20:00", "abre hoy a
 * las 16:00" o "cerrado ahora". Un día de cierre cuenta como cerrado.
 */
export function openState(
  now: Temporal.Instant,
  salonHours: readonly WeeklyRange[],
  timeZone: string,
  closedToday: boolean,
): OpenState {
  if (closedToday) return { kind: "closed" };
  const today = now.toZonedDateTimeISO(timeZone).toPlainDate();
  for (const range of weeklyRangesOnDate(today, salonHours, timeZone)) {
    if (Temporal.Instant.compare(now, range.end) >= 0) continue;
    if (Temporal.Instant.compare(now, range.start) >= 0) return { kind: "open", until: range.end };
    return { kind: "opens", at: range.start };
  }
  return { kind: "closed" };
}
