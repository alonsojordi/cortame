import "server-only";
import { Temporal } from "@cortame/core";
import type { PanelSession } from "../auth/guard";

/** Lo único que usan estas consultas de la sesión: el cliente de Supabase y quién es. */
export type ClientsSession = Pick<PanelSession, "supabase" | "userId">;
import { uuidSchema } from "../salons/queries";
import {
  decodeCursor,
  encodeCursor,
  HISTORY_FIRST,
  UPCOMING_ALL,
  UPCOMING_FIRST,
  type HistoryCursor,
} from "./history";
import { clientSince, summarizeAppointments, type ClientSummary } from "./summary";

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
  /** Alta de la ficha. */
  createdAt: Temporal.Instant;
  /** La fecha más antigua entre el alta de la ficha y su primera cita. */
  since: Temporal.Instant;
  /** Próximas citas (hasta 3, o todas con «Ver todas») y si quedan más por mostrar. */
  upcoming: ClientAppointmentRow[];
  upcomingMore: boolean;
  /** Las últimas citas ya pasadas; las demás se piden con `getClientHistoryPage`. */
  history: ClientAppointmentRow[];
  historyNext: string | null;
  technicalNotes: { id: string; body: string; createdAt: Temporal.Instant; mine: boolean }[];
}

const APPOINTMENT_COLUMNS =
  "id, status, source, starts_at, ends_at, contact_name, contact_email, appointment_items(position, service_name, staff(name))";

interface AppointmentDbRow {
  id: string;
  status: ClientAppointmentRow["status"];
  source: ClientAppointmentRow["source"];
  starts_at: string;
  ends_at: string;
  contact_name: string;
  contact_email: string | null;
  appointment_items: { position: number; service_name: string; staff: { name: string } | null }[];
}

function toRow(row: AppointmentDbRow): ClientAppointmentRow {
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
}

/** Citas ya pasadas, de la más reciente a la más antigua. Cursor: la última que se vio. */
async function pastPage(
  session: ClientsSession,
  salonId: string,
  clientId: string,
  now: string,
  cursor: HistoryCursor | null,
  limit: number,
): Promise<{ rows: ClientAppointmentRow[]; next: string | null }> {
  let query = session.supabase
    .from("appointments")
    .select(APPOINTMENT_COLUMNS)
    .eq("salon_id", salonId)
    .eq("client_id", clientId)
    .lte("starts_at", now);
  if (cursor) {
    query = query.or(
      `starts_at.lt.${cursor.startsAt},and(starts_at.eq.${cursor.startsAt},id.lt.${cursor.id})`,
    );
  }
  // Una de más para saber si quedan; esa no se enseña.
  const { data } = await query
    .order("starts_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);
  const all = (data ?? []).map(toRow);
  const rows = all.slice(0, limit);
  const last = rows.at(-1);
  return {
    rows,
    next:
      all.length > limit && last
        ? encodeCursor({ startsAt: last.startsAt.toString(), id: last.id })
        : null,
  };
}

/** Otra página del historial (RF-24). El cursor viene del navegador: se valida aquí. */
export async function getClientHistoryPage(
  session: ClientsSession,
  salonId: string,
  clientId: string,
  rawCursor: string,
  limit: number,
): Promise<{ rows: ClientAppointmentRow[]; next: string | null } | null> {
  const cursor = decodeCursor(rawCursor);
  if (!cursor || !uuidSchema.safeParse(clientId).success) return null;
  return pastPage(session, salonId, clientId, Temporal.Now.instant().toString(), cursor, limit);
}

/** La ficha de un cliente con su historial y sus notas, o null si no existe en el salón. */
export async function getClientFile(
  session: ClientsSession,
  salonId: string,
  clientId: string,
  options: { allUpcoming?: boolean } = {},
): Promise<ClientFile | null> {
  if (!uuidSchema.safeParse(clientId).success) return null;
  const { data: client } = await session.supabase
    .from("clients")
    .select("id, name, phone, email, locale, notes, anonymized_at, created_at")
    .eq("salon_id", salonId)
    .eq("id", clientId)
    .maybeSingle();
  if (!client) return null;

  const now = Temporal.Now.instant().toString();
  const upcomingLimit = options.allUpcoming ? UPCOMING_ALL : UPCOMING_FIRST;
  const [{ data: light }, { data: upcoming }, history, { data: notes }] = await Promise.all([
    // Solo estado y hora, para las cuentas del resumen: nada de traer todo el historial.
    session.supabase
      .from("appointments")
      .select("status, starts_at")
      .eq("salon_id", salonId)
      .eq("client_id", clientId)
      .limit(5000),
    session.supabase
      .from("appointments")
      .select(APPOINTMENT_COLUMNS)
      .eq("salon_id", salonId)
      .eq("client_id", clientId)
      .gt("starts_at", now)
      .in("status", ["pending", "confirmed"])
      .order("starts_at", { ascending: true })
      .limit(upcomingLimit + 1),
    pastPage(session, salonId, clientId, now, null, HISTORY_FIRST),
    session.supabase
      .from("client_notes")
      .select("id, body, created_at, created_by")
      .eq("salon_id", salonId)
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  const summaryRows = (light ?? []).map((r) => ({ status: r.status, startsAt: r.starts_at }));
  const upcomingRows = (upcoming ?? []).map(toRow);

  return {
    id: client.id,
    name: client.name,
    phone: client.phone,
    email: client.email,
    locale: client.locale,
    notes: client.notes,
    erased: client.anonymized_at !== null,
    createdAt: Temporal.Instant.from(client.created_at),
    since: Temporal.Instant.from(
      clientSince(
        client.created_at,
        summaryRows.map((r) => r.startsAt),
      ),
    ),
    upcoming: upcomingRows.slice(0, upcomingLimit),
    upcomingMore: upcomingRows.length > upcomingLimit,
    history: history.rows,
    historyNext: history.next,
    technicalNotes: (notes ?? []).map((n) => ({
      id: n.id,
      body: n.body,
      createdAt: Temporal.Instant.from(n.created_at),
      mine: n.created_by === session.userId,
    })),
    ...summarizeAppointments(summaryRows, now),
  };
}

/** Todas las citas de un cliente, para exportar sus datos (RF-60): ahí no se pagina. */
export async function listAllClientAppointments(
  session: ClientsSession,
  salonId: string,
  clientId: string,
): Promise<ClientAppointmentRow[]> {
  const { data } = await session.supabase
    .from("appointments")
    .select(APPOINTMENT_COLUMNS)
    .eq("salon_id", salonId)
    .eq("client_id", clientId)
    .order("starts_at", { ascending: false })
    .limit(5000);
  return (data ?? []).map(toRow);
}
