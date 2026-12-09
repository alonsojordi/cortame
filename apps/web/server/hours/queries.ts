import "server-only";
import {
  DEFAULT_MAX_DAYS_AHEAD,
  DEFAULT_MIN_LEAD_MINUTES,
  Temporal,
  instantToLocal,
  parseTstzRange,
  previousDay,
  todayIn,
  type DayRanges,
} from "@cortame/core";
import type { PanelSession } from "../auth/guard";
import { fromRows } from "./week-form";

/** Horario semanal del salón (filas sin profesional). La RLS limita a salones propios. */
export async function getSalonHours(session: PanelSession, salonId: string): Promise<DayRanges[]> {
  const { data } = await session.supabase
    .from("working_hours")
    .select("weekday, starts_at, ends_at")
    .eq("salon_id", salonId)
    .is("staff_id", null);
  return fromRows(data ?? []);
}

export interface ClosureRow {
  id: string;
  startsOn: string;
  endsOn: string;
  name: string | null;
}

/** Días de cierre que aún no han pasado, en el calendario del salón. */
export async function listUpcomingClosures(
  session: PanelSession,
  salonId: string,
  timeZone: string,
): Promise<ClosureRow[]> {
  const { data } = await session.supabase
    .from("salon_closures")
    .select("id, starts_on, ends_on, name")
    .eq("salon_id", salonId)
    .gte("ends_on", todayIn(timeZone))
    .order("starts_on");
  return (data ?? []).map((c) => ({
    id: c.id,
    startsOn: c.starts_on,
    endsOn: c.ends_on,
    name: c.name,
  }));
}

/** Horario de un profesional: si usa el del salón y sus tramos propios. */
export async function getStaffHours(
  session: PanelSession,
  salonId: string,
  staffId: string,
): Promise<{ custom: boolean; days: DayRanges[] } | null> {
  const { data } = await session.supabase
    .from("staff")
    .select("custom_hours, working_hours(weekday, starts_at, ends_at)")
    .eq("salon_id", salonId)
    .eq("id", staffId)
    .maybeSingle();
  if (!data) return null;
  return { custom: data.custom_hours, days: fromRows(data.working_hours) };
}

export interface TimeOffRow {
  id: string;
  allDay: boolean;
  /** En el calendario del salón. */
  startsOn: string;
  endsOn: string;
  startsAt: string;
  endsAt: string;
}

/** Ausencias que aún no han terminado, ya pasadas a la hora local del salón. */
export async function listUpcomingTimeOff(
  session: PanelSession,
  salonId: string,
  staffId: string,
  timeZone: string,
): Promise<TimeOffRow[]> {
  const { data } = await session.supabase
    .from("time_off")
    .select("id, during, all_day")
    .eq("salon_id", salonId)
    .eq("staff_id", staffId)
    // «Ocupado hasta» (ADR 0047) caduca solo y no es una ausencia: no sale en la lista.
    .eq("kind", "absence")
    .order("during");
  const now = Temporal.Now.instant();
  return (data ?? []).flatMap((row) => {
    const interval = typeof row.during === "string" ? parseTstzRange(row.during) : null;
    if (!interval || Temporal.Instant.compare(interval.end, now) <= 0) return [];
    const start = instantToLocal(interval.start, timeZone);
    const end = instantToLocal(interval.end, timeZone);
    return [
      {
        id: row.id,
        allDay: row.all_day,
        startsOn: start.date,
        // Todo el día: el fin es la medianoche del día siguiente.
        endsOn: row.all_day ? previousDay(end.date) : end.date,
        startsAt: start.time,
        endsAt: end.time,
      },
    ];
  });
}

export interface BookingWindowRow {
  minNoticeMinutes: number;
  maxDaysAhead: number;
}

/** Antelación mínima y máxima de reserva del salón (RF-36). */
export async function getBookingWindow(
  session: PanelSession,
  salonId: string,
): Promise<BookingWindowRow> {
  const { data } = await session.supabase
    .from("salons")
    .select("booking_min_notice_minutes, booking_max_days_ahead")
    .eq("id", salonId)
    .maybeSingle();
  return {
    minNoticeMinutes: data?.booking_min_notice_minutes ?? DEFAULT_MIN_LEAD_MINUTES,
    maxDaysAhead: data?.booking_max_days_ahead ?? DEFAULT_MAX_DAYS_AHEAD,
  };
}
