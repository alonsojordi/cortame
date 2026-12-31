import "server-only";
import {
  assignStaffColors,
  parseTstzRange,
  Temporal,
  weeklyRangesOnDate,
  type Interval,
  type Weekday,
  type WeeklyRange,
} from "@cortame/core";
import type { PanelSession } from "../auth/guard";
import { describeItems } from "../appointments/items";
import { uuidSchema } from "../salons/queries";

/**
 * Datos de la agenda del salón (RF-20). Se leen con la sesión de la persona: la RLS solo
 * deja ver los salones donde es miembro, así que no hace falta la clave secreta.
 */

export type AgendaStatus = "pending" | "confirmed" | "cancelled" | "completed" | "no_show";

export interface AgendaAppointment {
  id: string;
  staffId: string;
  start: Temporal.Instant;
  end: Temporal.Instant;
  status: AgendaStatus;
  /** Cuándo marcó el salón que el cliente ha llegado (RF-26). */
  arrivedAt: Temporal.Instant | null;
  /** Cuándo pulsó el salón «Recordar por WhatsApp» (RF-46). */
  remindedAt: Temporal.Instant | null;
  /** El cliente confirmó su asistencia desde el enlace (RF-43). */
  confirmed: boolean;
  source: "online" | "manual" | "walk_in";
  serviceName: string;
  clientName: string;
  clientPhone: string;
  /** Idioma del cliente en la cita: los avisos le llegan en su idioma. */
  locale: string;
}

export interface AgendaStaff {
  id: string;
  name: string;
  /** Color en la agenda: número de la paleta (0 a 5). */
  color: number;
  /** Ese día: tramos en que trabaja, según su horario o el del salón. */
  open: Interval[];
  /** Ese día: ausencias. */
  timeOff: Interval[];
  /** La persona que mira la agenda es este profesional. */
  isMe: boolean;
}

export interface AgendaDay {
  date: Temporal.PlainDate;
  closed: boolean;
  staff: AgendaStaff[];
  appointments: AgendaAppointment[];
}

function toWeeklyRange(row: { weekday: number; starts_at: string; ends_at: string }): WeeklyRange {
  return {
    weekday: row.weekday as Weekday,
    startsAt: row.starts_at.slice(0, 5),
    endsAt: row.ends_at.slice(0, 5),
  };
}

function dayBounds(from: Temporal.PlainDate, to: Temporal.PlainDate, timeZone: string) {
  const start = from.toZonedDateTime({ timeZone }).toInstant();
  const end = to.add({ days: 1 }).toZonedDateTime({ timeZone }).toInstant();
  return { start, end, range: `[${start.toString()},${end.toString()})` };
}

/** Citas del salón que se cruzan con [from, to] (días del calendario del salón). */
async function appointmentsBetween(
  session: PanelSession,
  salonId: string,
  start: Temporal.Instant,
  end: Temporal.Instant,
): Promise<AgendaAppointment[]> {
  const { data } = await session.supabase
    .from("appointments")
    .select(
      "id, status, source, locale, starts_at, ends_at, arrived_at, reminded_at, confirmed_at, contact_name, clients(phone), appointment_items(position, service_name, staff_id)",
    )
    .eq("salon_id", salonId)
    .neq("status", "cancelled")
    .lt("starts_at", end.toString())
    .gt("ends_at", start.toString())
    .order("starts_at")
    .limit(1000);

  return (data ?? []).flatMap((row) => {
    const item = [...row.appointment_items].sort((a, b) => a.position - b.position)[0];
    if (!item) return [];
    return [
      {
        id: row.id,
        staffId: item.staff_id,
        start: Temporal.Instant.from(row.starts_at),
        end: Temporal.Instant.from(row.ends_at),
        status: row.status,
        arrivedAt: row.arrived_at ? Temporal.Instant.from(row.arrived_at) : null,
        remindedAt: row.reminded_at ? Temporal.Instant.from(row.reminded_at) : null,
        confirmed: row.confirmed_at !== null,
        source: row.source,
        serviceName: describeItems(row.appointment_items).serviceName,
        clientName: row.contact_name,
        clientPhone: row.clients?.phone ?? "",
        locale: row.locale,
      },
    ];
  });
}

/** Agenda de un día: profesionales activos con su horario y ausencias, y las citas. */
export async function getAgendaDay(
  session: PanelSession,
  salon: { id: string; timeZone: string },
  date: Temporal.PlainDate,
): Promise<AgendaDay> {
  const { start, end, range } = dayBounds(date, date, salon.timeZone);
  const [staffResult, hoursResult, closuresResult, timeOffResult, appointments] = await Promise.all(
    [
      session.supabase
        .from("staff")
        .select("id, name, color, custom_hours, user_id")
        .eq("salon_id", salon.id)
        .eq("active", true)
        .order("sort_order")
        .order("created_at"),
      session.supabase
        .from("working_hours")
        .select("staff_id, weekday, starts_at, ends_at")
        .eq("salon_id", salon.id)
        .eq("weekday", date.dayOfWeek),
      session.supabase
        .from("salon_closures")
        .select("id")
        .eq("salon_id", salon.id)
        .lte("starts_on", date.toString())
        .gte("ends_on", date.toString()),
      session.supabase
        .from("time_off")
        .select("staff_id, during")
        .eq("salon_id", salon.id)
        .overlaps("during", range),
      appointmentsBetween(session, salon.id, start, end),
    ],
  );

  const closed = (closuresResult.data ?? []).length > 0;
  const hours = hoursResult.data ?? [];
  const salonHours = hours.filter((h) => h.staff_id === null).map(toWeeklyRange);

  const colors = assignStaffColors(staffResult.data ?? []);
  const staff: AgendaStaff[] = (staffResult.data ?? []).map((member) => {
    const weekly = member.custom_hours
      ? hours.filter((h) => h.staff_id === member.id).map(toWeeklyRange)
      : salonHours;
    return {
      id: member.id,
      name: member.name,
      color: colors.get(member.id) ?? 0,
      open: closed ? [] : weeklyRangesOnDate(date, weekly, salon.timeZone),
      timeOff: (timeOffResult.data ?? [])
        .filter((t) => t.staff_id === member.id)
        .flatMap((t) => {
          const interval = typeof t.during === "string" ? parseTstzRange(t.during) : null;
          return interval ? [interval] : [];
        }),
      isMe: member.user_id === session.userId,
    };
  });

  return { date, closed, staff, appointments };
}

/**
 * La próxima cita viva (pendiente o confirmada) de esos profesionales después de ahora,
 * dentro de los próximos 90 días. Sirve al inicio cuando hoy ya no queda nada.
 */
export async function getNextAppointment(
  session: PanelSession,
  salonId: string,
  staffIds: readonly string[],
  now: Temporal.Instant,
): Promise<AgendaAppointment | null> {
  const ids = new Set(staffIds);
  const list = await appointmentsBetween(session, salonId, now, now.add({ hours: 90 * 24 }));
  return (
    list.find(
      (a) =>
        ids.has(a.staffId) &&
        (a.status === "pending" || a.status === "confirmed") &&
        Temporal.Instant.compare(a.start, now) > 0,
    ) ?? null
  );
}

/** Citas de una semana (de lunes a domingo), para la vista semanal. */
export async function getAgendaWeek(
  session: PanelSession,
  salon: { id: string; timeZone: string },
  monday: Temporal.PlainDate,
): Promise<AgendaAppointment[]> {
  const { start, end } = dayBounds(monday, monday.add({ days: 6 }), salon.timeZone);
  return appointmentsBetween(session, salon.id, start, end);
}

export interface AgendaAppointmentDetail extends AgendaAppointment {
  clientId: string;
  staffName: string;
  /** Más de un servicio (RF-15): no se mueve desde la agenda. */
  isCombo: boolean;
  /** Serie de citas repetidas a la que pertenece, si la hay (RF-29). */
  seriesId: string | null;
  serviceId: string | null;
  clientEmail: string | null;
  cancelledAt: Temporal.Instant | null;
}

/** Ficha de una cita del salón. null si no existe o no es de este salón. */
export async function getAgendaAppointment(
  session: PanelSession,
  salonId: string,
  appointmentId: string,
): Promise<AgendaAppointmentDetail | null> {
  if (!uuidSchema.safeParse(appointmentId).success) return null;
  const { data } = await session.supabase
    .from("appointments")
    .select(
      "id, client_id, series_id, status, source, locale, starts_at, ends_at, arrived_at, reminded_at, confirmed_at, cancelled_at, contact_name, contact_email, clients(phone), appointment_items(position, service_id, service_name, staff_id, staff(name))",
    )
    .eq("salon_id", salonId)
    .eq("id", appointmentId)
    .maybeSingle();
  if (!data) return null;
  const item = [...data.appointment_items].sort((a, b) => a.position - b.position)[0];
  if (!item) return null;
  return {
    id: data.id,
    clientId: data.client_id,
    staffId: item.staff_id,
    staffName: item.staff?.name ?? "",
    serviceId: item.service_id,
    start: Temporal.Instant.from(data.starts_at),
    end: Temporal.Instant.from(data.ends_at),
    status: data.status,
    arrivedAt: data.arrived_at ? Temporal.Instant.from(data.arrived_at) : null,
    remindedAt: data.reminded_at ? Temporal.Instant.from(data.reminded_at) : null,
    confirmed: data.confirmed_at !== null,
    source: data.source,
    serviceName: describeItems(data.appointment_items).serviceName,
    isCombo: data.appointment_items.length > 1,
    seriesId: data.series_id,
    clientName: data.contact_name,
    clientPhone: data.clients?.phone ?? "",
    locale: data.locale,
    clientEmail: data.contact_email,
    cancelledAt: data.cancelled_at ? Temporal.Instant.from(data.cancelled_at) : null,
  };
}

/** Equipo activo del salón y cuál es la persona que mira (RF-21: a quién puede apuntar). */
export async function getAgendaTeam(
  session: PanelSession,
  salonId: string,
): Promise<{ id: string; name: string; isMe: boolean }[]> {
  const { data } = await session.supabase
    .from("staff")
    .select("id, name, user_id")
    .eq("salon_id", salonId)
    .eq("active", true)
    .order("sort_order")
    .order("created_at");
  return (data ?? []).map((s) => ({ id: s.id, name: s.name, isMe: s.user_id === session.userId }));
}

export interface AgendaSeries {
  id: string;
  everyWeeks: number;
  serviceName: string;
  staffName: string;
  clientName: string;
  appointments: { id: string; start: Temporal.Instant; status: string }[];
}

/** Una serie de citas del salón (RF-29). null si no existe o no es de este salón. */
export async function getAgendaSeries(
  session: PanelSession,
  salonId: string,
  seriesId: string,
): Promise<AgendaSeries | null> {
  if (!uuidSchema.safeParse(seriesId).success) return null;
  const { data: series } = await session.supabase
    .from("appointment_series")
    .select("id, every_weeks, services(name), staff(name)")
    .eq("salon_id", salonId)
    .eq("id", seriesId)
    .maybeSingle();
  if (!series) return null;
  const { data: rows } = await session.supabase
    .from("appointments")
    .select("id, status, starts_at, contact_name")
    .eq("salon_id", salonId)
    .eq("series_id", seriesId)
    .order("starts_at")
    .limit(100);
  return {
    id: series.id,
    everyWeeks: series.every_weeks,
    serviceName: series.services?.name ?? "",
    staffName: series.staff?.name ?? "",
    clientName: rows?.[0]?.contact_name ?? "",
    appointments: (rows ?? []).map((r) => ({
      id: r.id,
      start: Temporal.Instant.from(r.starts_at),
      status: r.status,
    })),
  };
}
