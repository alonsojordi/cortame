import { Temporal } from "@cortame/core";
import type { AgendaAppointment, AgendaStaff } from "./queries";

/** Una fila de «Recordar las citas de mañana». */
export interface ReminderRow {
  id: string;
  start: Temporal.Instant;
  clientName: string;
  serviceName: string;
  staffName: string;
  /** El salón ya pulsó «Recordar por WhatsApp» para esta cita. */
  reminded: boolean;
  /** El cliente confirmó desde el enlace (RF-43). */
  confirmed: boolean;
}

/**
 * Citas de mañana a las que se puede recordar por WhatsApp (RF-46): activas, con móvil, de los
 * profesionales que la persona gestiona y que empiezan mañana (hora local del salón).
 */
export function tomorrowReminders(
  appointments: readonly AgendaAppointment[],
  staff: readonly AgendaStaff[],
  tomorrow: Temporal.PlainDate,
  timeZone: string,
): ReminderRow[] {
  const names = new Map(staff.map((s) => [s.id, s.name]));
  return appointments
    .filter(
      (a) =>
        names.has(a.staffId) &&
        (a.status === "confirmed" || a.status === "pending") &&
        a.clientPhone !== "" &&
        a.start.toZonedDateTimeISO(timeZone).toPlainDate().equals(tomorrow),
    )
    .sort((a, b) => Temporal.Instant.compare(a.start, b.start))
    .map((a) => ({
      id: a.id,
      start: a.start,
      clientName: a.clientName,
      serviceName: a.serviceName,
      staffName: names.get(a.staffId) ?? "",
      reminded: a.remindedAt !== null,
      confirmed: a.confirmed,
    }));
}
