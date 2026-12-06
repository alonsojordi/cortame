import { Temporal } from "@cortame/core";
import type { ManagedState } from "./state";

interface Dated {
  state: ManagedState;
  startsAt: Temporal.Instant;
}

/**
 * Próximas (por fecha, la más cercana primero) y anteriores (la más reciente primero).
 * Las canceladas van con las anteriores: ya no hay nada que hacer con ellas.
 */
export function splitMyAppointments<T extends Dated>(all: readonly T[]) {
  const byStart = (a: T, b: T) => Temporal.Instant.compare(a.startsAt, b.startsAt);
  const upcoming = all.filter((a) => a.state === "active" || a.state === "locked").sort(byStart);
  const earlier = all
    .filter((a) => a.state === "past" || a.state === "cancelled")
    .sort((a, b) => byStart(b, a));
  return { upcoming, earlier };
}
