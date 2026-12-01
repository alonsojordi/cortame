import { DEFAULT_MIN_LEAD_MINUTES, Temporal } from "@cortame/core";

/**
 * Qué se puede hacer con la cita desde el enlace (RF-35):
 * - active: cambiar o cancelar.
 * - locked: falta menos de la antelación mínima; solo llamar al salón.
 * - cancelled y past: solo verla.
 */
export type ManagedState = "active" | "locked" | "cancelled" | "past";

export function managedState(
  status: string,
  startsAt: Temporal.Instant,
  endsAt: Temporal.Instant,
  now: Temporal.Instant,
  noticeMinutes: number = DEFAULT_MIN_LEAD_MINUTES,
): ManagedState {
  if (status === "cancelled") return "cancelled";
  if (status === "completed" || status === "no_show") return "past";
  if (Temporal.Instant.compare(endsAt, now) <= 0) return "past";
  const deadline = startsAt.subtract({ minutes: noticeMinutes });
  return Temporal.Instant.compare(now, deadline) > 0 ? "locked" : "active";
}
