import { Temporal } from "@cortame/core";
import type { AgendaAppointment, AgendaStaff } from "./queries";

export interface TodaySummary {
  /** Citas en curso ahora mismo (una por profesional, como mucho). */
  now: AgendaAppointment[];
  /** La siguiente cita que aún no ha empezado. */
  next: AgendaAppointment | null;
  total: number;
  /** Citas que aún no han empezado. */
  pending: number;
  online: number;
}

const ACTIVE = new Set<AgendaAppointment["status"]>(["pending", "confirmed"]);

/**
 * Resumen del día para el inicio del salón (propuesta C2, RF-26): la cita de ahora en
 * grande, la siguiente y tres cifras del día. Solo cuentan las citas de los profesionales
 * que se enseñan; las marcadas como no presentado o terminadas no están "ahora".
 */
export function todaySummary(
  appointments: readonly AgendaAppointment[],
  staff: readonly Pick<AgendaStaff, "id">[],
  now: Temporal.Instant,
): TodaySummary {
  const ids = new Set(staff.map((s) => s.id));
  const mine = appointments
    .filter((a) => ids.has(a.staffId) && a.status !== "cancelled")
    .sort((a, b) => Temporal.Instant.compare(a.start, b.start));
  const upcoming = mine.filter(
    (a) => ACTIVE.has(a.status) && Temporal.Instant.compare(a.start, now) > 0,
  );
  return {
    now: mine.filter(
      (a) =>
        ACTIVE.has(a.status) &&
        Temporal.Instant.compare(a.start, now) <= 0 &&
        Temporal.Instant.compare(now, a.end) < 0,
    ),
    next: upcoming[0] ?? null,
    total: mine.length,
    pending: upcoming.length,
    online: mine.filter((a) => a.source === "online").length,
  };
}
