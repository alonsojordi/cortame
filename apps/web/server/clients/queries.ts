import "server-only";
import { Temporal } from "@cortame/core";
import type { PanelSession } from "../auth/guard";

/** Lo único que usan estas consultas de la sesión: el cliente de Supabase y quién es. */
export type ClientsSession = Pick<PanelSession, "supabase" | "userId">;
import { uuidSchema } from "../salons/queries";
import { summarizeAppointments, type ClientSummary } from "./summary";

/**
 * Fichas de cliente (RF-24, RF-25). Se leen con la sesión de la persona: la RLS solo deja ver
 * los clientes de sus salones. Nada de esto va a logs ni a analítica.
 */

export interface ClientListItem extends ClientSummary {
  id: string;
  name: string;
  phone: string | null;
  erased: boolean;
}

/** Más de esto no es un salón de 1 a 5 personas: la lista avisa de que está recortada. */
const LIST_LIMIT = 2000;

/** Lista de clientes del salón. La búsqueda (RF-25) se hace en el navegador, sin URL. */
export async function listClients(
  session: ClientsSession,
  salonId: string,
): Promise<{ items: ClientListItem[] }> {
  const { data } = await session.supabase
    .from("clients")
    .select("id, name, phone, anonymized_at, appointments(status, starts_at)")
    .eq("salon_id", salonId)
    .order("name")
    .limit(LIST_LIMIT);
  const now = Temporal.Now.instant().toString();
  const all: ClientListItem[] = (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    phone: row.phone,
    erased: row.anonymized_at !== null,
    ...summarizeAppointments(
      row.appointments.map((a) => ({ status: a.status, startsAt: a.starts_at })),
      now,
    ),
  }));
  return { items: all };
}

export interface ClientAppointmentRow {
  id: string;
  startsAt: Temporal.Instant;
  endsAt: Temporal.Instant;
  status: "pending" | "confirmed" | "cancelled" | "completed" | "no_show";
  source: "online" | "manual" | "walk_in";
  serviceName: string;
  staffName: string | null;
  contactName: string;
  contactEmail: string | null;
}

export interface ClientFile extends ClientSummary {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  locale: string;
  notes: string | null;
  erased: boolean;
  createdAt: Temporal.Instant;
  appointments: ClientAppointmentRow[];
  technicalNotes: { id: string; body: string; createdAt: Temporal.Instant; mine: boolean }[];
}

/** La ficha de un cliente con su historial y sus notas, o null si no existe en el salón. */
export async function getClientFile(
  session: ClientsSession,
  salonId: string,
  clientId: string,
): Promise<ClientFile | null> {
  if (!uuidSchema.safeParse(clientId).success) return null;
  const { data: client } = await session.supabase
    .from("clients")
    .select("id, name, phone, email, locale, notes, anonymized_at, created_at")
    .eq("salon_id", salonId)
    .eq("id", clientId)
    .maybeSingle();
  if (!client) return null;

  const [{ data: appointments }, { data: notes }] = await Promise.all([
    session.supabase
      .from("appointments")
      .select(
        "id, status, source, starts_at, ends_at, contact_name, contact_email, appointment_items(position, service_name, staff(name))",
      )
      .eq("salon_id", salonId)
      .eq("client_id", clientId)
      .order("starts_at", { ascending: false })
      .limit(500),
    session.supabase
      .from("client_notes")
      .select("id, body, created_at, created_by")
      .eq("salon_id", salonId)
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  const rows: ClientAppointmentRow[] = (appointments ?? []).map((row) => {
    const item = [...row.appointment_items].sort((a, b) => a.position - b.position)[0];
    return {
      id: row.id,
      startsAt: Temporal.Instant.from(row.starts_at),
      endsAt: Temporal.Instant.from(row.ends_at),
      status: row.status,
      source: row.source,
      serviceName: item?.service_name ?? "",
      staffName: item?.staff?.name ?? null,
      contactName: row.contact_name,
      contactEmail: row.contact_email,
    };
  });

  return {
    id: client.id,
    name: client.name,
    phone: client.phone,
    email: client.email,
    locale: client.locale,
    notes: client.notes,
    erased: client.anonymized_at !== null,
    createdAt: Temporal.Instant.from(client.created_at),
    appointments: rows,
    technicalNotes: (notes ?? []).map((n) => ({
      id: n.id,
      body: n.body,
      createdAt: Temporal.Instant.from(n.created_at),
      mine: n.created_by === session.userId,
    })),
    ...summarizeAppointments(
      rows.map((r) => ({ status: r.status, startsAt: r.startsAt.toString() })),
      Temporal.Now.instant().toString(),
    ),
  };
}
