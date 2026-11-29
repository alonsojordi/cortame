import type { MembershipRole } from "@cortame/core";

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
