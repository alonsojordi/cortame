import { Temporal, type AttendanceAction, type MembershipRole } from "@cortame/core";

/**
 * Profesionales cuya agenda puede cambiar la persona (RF-04, RF-21): propietario y
 * recepción, todos; un profesional, solo la suya. Es lo que enseña la pantalla; quien
 * decide de verdad es Postgres (app.can_manage_agenda), que además pide la MFA al
 * propietario que la tiene activada.
 */
export function manageableStaff<T extends { isMe: boolean }>(
  role: MembershipRole,
  staff: T[],
): T[] {
  if (role === "owner" || role === "reception") return staff;
  return staff.filter((s) => s.isMe);
}

/** ¿Se puede cancelar o mover? Solo una cita activa que aún no ha terminado. */
export function isChangeable(status: string, endEpochMs: number, nowEpochMs: number): boolean {
  return (status === "confirmed" || status === "pending") && endEpochMs > nowEpochMs;
}

/** Con cuánta antelación se puede marcar que el cliente ha llegado (igual que en Postgres). */
const EARLY_ARRIVAL = Temporal.Duration.from({ hours: 1 });

/**
 * Qué botones de asistencia se enseñan en una cita (RF-26). Las mismas reglas que
 * public.set_appointment_attendance: llegada desde una hora antes, "no ha venido" desde la
 * hora de la cita y deshacer si ya se marcó algo.
 */
export function attendanceActions(
  appointment: { status: string; arrivedAt: Temporal.Instant | null; start: Temporal.Instant },
  now: Temporal.Instant,
): AttendanceAction[] {
  if (appointment.status === "no_show" || appointment.arrivedAt) {
    return appointment.status === "cancelled" || appointment.status === "completed" ? [] : ["undo"];
  }
  if (appointment.status !== "confirmed" && appointment.status !== "pending") return [];
  const actions: AttendanceAction[] = [];
  if (Temporal.Instant.compare(appointment.start, now.add(EARLY_ARRIVAL)) <= 0) {
    actions.push("arrived");
  }
  if (Temporal.Instant.compare(appointment.start, now) <= 0) actions.push("no_show");
  return actions;
}
