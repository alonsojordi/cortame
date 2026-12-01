import "server-only";
import type { PanelSession } from "../auth/guard";
import type { SalonExportData } from "./salon-export";

type Supabase = PanelSession["supabase"];

/** PostgREST devuelve como mucho 1000 filas por petición: se pide por páginas. */
const PAGE = 1000;
/** Tope de seguridad: un salón de 1 a 5 personas no se acerca. Si se supera, falla en vez de cortar. */
const MAX_ROWS = 50_000;

async function all<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[] | null> {
  const rows: T[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await fetchPage(from, from + PAGE - 1);
    if (error || !data) return null;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
  return null;
}

/**
 * Lee todos los datos del salón con la sesión de quien exporta: la RLS decide qué se ve, así
 * que nunca sale nada de otro salón. Devuelve null si algo falla, para no entregar un archivo
 * a medias.
 */
export async function loadSalonExportData(
  supabase: Supabase,
  salonId: string,
): Promise<SalonExportData | null> {
  const salon = await supabase
    .from("salons")
    .select("name, time_zone, address, phone")
    .eq("id", salonId)
    .maybeSingle();
  if (salon.error || !salon.data) return null;

  const [clients, appointments, services, staff, notes] = await Promise.all([
    all((from, to) =>
      supabase
        .from("clients")
        .select("name, phone, email, locale, notes, created_at, anonymized_at")
        .eq("salon_id", salonId)
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
    all((from, to) =>
      supabase
        .from("appointments")
        .select(
          "id, starts_at, ends_at, status, source, contact_name, contact_email, created_at, clients(phone), appointment_items(position, service_name, staff(name))",
        )
        .eq("salon_id", salonId)
        .order("starts_at")
        .order("id")
        .range(from, to),
    ),
    all((from, to) =>
      supabase
        .from("services")
        .select(
          "name, category, price_cents, price_from, buffer_minutes, online_bookable, active, sort_order, service_phases(duration_minutes)",
        )
        .eq("salon_id", salonId)
        .order("sort_order")
        .order("id")
        .range(from, to),
    ),
    all((from, to) =>
      supabase
        .from("staff")
        .select("name, active, user_id, sort_order")
        .eq("salon_id", salonId)
        .order("sort_order")
        .order("id")
        .range(from, to),
    ),
    all((from, to) =>
      supabase
        .from("client_notes")
        .select("body, created_at, clients(name, phone)")
        .eq("salon_id", salonId)
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
  ]);
  if (!clients || !appointments || !services || !staff || !notes) return null;

  return {
    salon: {
      name: salon.data.name,
      timeZone: salon.data.time_zone,
      address: salon.data.address,
      phone: salon.data.phone,
    },
    clients: clients.map((c) => ({
      name: c.name,
      phone: c.phone,
      email: c.email,
      locale: c.locale,
      notes: c.notes,
      createdAt: c.created_at,
      anonymizedAt: c.anonymized_at,
    })),
    appointments: appointments.map((a) => ({
      id: a.id,
      startsAt: a.starts_at,
      endsAt: a.ends_at,
      status: a.status,
      source: a.source,
      contactName: a.contact_name,
      contactEmail: a.contact_email,
      createdAt: a.created_at,
      clientPhone: a.clients?.phone ?? "",
      items: a.appointment_items.map((i) => ({
        position: i.position,
        serviceName: i.service_name,
        staffName: i.staff?.name ?? null,
      })),
    })),
    services: services.map((s) => ({
      name: s.name,
      category: s.category,
      priceCents: s.price_cents,
      priceFrom: s.price_from,
      minutes: s.service_phases.reduce((sum, p) => sum + p.duration_minutes, 0),
      bufferMinutes: s.buffer_minutes,
      onlineBookable: s.online_bookable,
      active: s.active,
    })),
    staff: staff.map((s) => ({ name: s.name, active: s.active, hasAccount: s.user_id !== null })),
    technicalNotes: notes.map((n) => ({
      clientName: n.clients?.name ?? "",
      clientPhone: n.clients?.phone ?? "",
      createdAt: n.created_at,
      body: n.body,
    })),
  };
}
