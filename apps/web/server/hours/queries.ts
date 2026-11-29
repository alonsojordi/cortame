import "server-only";
import { todayIn, type DayRanges } from "@cortame/core";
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
