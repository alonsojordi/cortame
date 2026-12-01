import "server-only";
import { Temporal } from "@cortame/core";
import { describeItems } from "./items";
import type { PanelSession } from "../auth/guard";

export interface UpcomingAppointment {
  id: string;
  startsAt: Temporal.Instant;
  serviceName: string;
  staffName: string | null;
  clientName: string;
  clientPhone: string;
}

/**
 * Próximas citas del salón (lista simple; la agenda completa es la iteración 4).
 * La RLS solo deja ver las citas de los salones de la persona.
 */
export async function listUpcomingAppointments(
  session: PanelSession,
  salonId: string,
  now: Temporal.Instant = Temporal.Now.instant(),
): Promise<UpcomingAppointment[]> {
  const { data } = await session.supabase
    .from("appointments")
    .select(
      "id, starts_at, contact_name, clients(phone), appointment_items(position, service_name, staff(name))",
    )
    .eq("salon_id", salonId)
    .in("status", ["confirmed", "pending"])
    .gte("ends_at", now.toString())
    .order("starts_at")
    .limit(200);

  return (data ?? []).map((row) => {
    const item = [...row.appointment_items].sort((a, b) => a.position - b.position)[0];
    return {
      id: row.id,
      startsAt: Temporal.Instant.from(row.starts_at),
      serviceName: describeItems(row.appointment_items).serviceName,
      staffName: describeItems(row.appointment_items).staffName || item?.staff?.name || null,
      clientName: row.contact_name,
      clientPhone: row.clients?.phone ?? "",
    };
  });
}

/** Enlace público del salón: solo hace falta el slug. */
export async function getSalonSlug(session: PanelSession, salonId: string): Promise<string | null> {
  const { data } = await session.supabase
    .from("salons")
    .select("slug")
    .eq("id", salonId)
    .maybeSingle();
  return data?.slug ?? null;
}
