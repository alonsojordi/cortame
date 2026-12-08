import "server-only";
import { formatEurosInput, type PhaseKind } from "@cortame/core";
import type { PanelSession } from "../auth/guard";
import { uuidSchema } from "../salons/queries";
import type { ServiceFormValues } from "./actions";

export interface ServiceRow {
  id: string;
  name: string;
  category: string | null;
  priceCents: number | null;
  priceFrom: boolean;
  bufferMinutes: number;
  onlineBookable: boolean;
  active: boolean;
  phases: { kind: PhaseKind; durationMinutes: number }[];
}

const SERVICE_COLUMNS =
  "id, name, category, price_cents, price_from, buffer_minutes, online_bookable, active, service_phases(position, kind, duration_minutes)";

interface ServiceRecord {
  id: string;
  name: string;
  category: string | null;
  price_cents: number | null;
  price_from: boolean;
  buffer_minutes: number;
  online_bookable: boolean;
  active: boolean;
  service_phases: { position: number; kind: PhaseKind; duration_minutes: number }[];
}

function toRow(record: ServiceRecord): ServiceRow {
  return {
    id: record.id,
    name: record.name,
    category: record.category,
    priceCents: record.price_cents,
    priceFrom: record.price_from,
    bufferMinutes: record.buffer_minutes,
    onlineBookable: record.online_bookable,
    active: record.active,
    phases: [...record.service_phases]
      .sort((a, b) => a.position - b.position)
      .map((p) => ({ kind: p.kind, durationMinutes: p.duration_minutes })),
  };
}

/** Servicios del salón con sus fases. La RLS limita el resultado a salones de la persona. */
export async function listServices(session: PanelSession, salonId: string): Promise<ServiceRow[]> {
  const { data } = await session.supabase
    .from("services")
    .select(SERVICE_COLUMNS)
    .eq("salon_id", salonId)
    .order("sort_order")
    .order("created_at");
  return (data ?? []).map(toRow);
}

export async function getService(
  session: PanelSession,
  salonId: string,
  serviceId: string,
): Promise<ServiceRow | null> {
  if (!uuidSchema.safeParse(serviceId).success) return null;
  const { data } = await session.supabase
    .from("services")
    .select(SERVICE_COLUMNS)
    .eq("salon_id", salonId)
    .eq("id", serviceId)
    .maybeSingle();
  return data ? toRow(data) : null;
}

/** Valores iniciales del formulario a partir de un servicio guardado. */
export function toFormValues(service: ServiceRow): ServiceFormValues {
  return {
    name: service.name,
    category: service.category ?? "",
    price: formatEurosInput(service.priceCents),
    priceFrom: service.priceFrom,
    bufferMinutes: String(service.bufferMinutes),
    onlineBookable: service.onlineBookable,
    active: service.active,
    phases: service.phases.map((p) => ({
      kind: p.kind,
      durationMinutes: String(p.durationMinutes),
    })),
  };
}

/**
 * Citas reservadas de un servicio de hoy en adelante (sin contar las canceladas). Con alguna,
 * el servicio no se puede eliminar, solo desactivar.
 */
export async function countUpcomingAppointments(
  session: PanelSession,
  salonId: string,
  serviceId: string,
): Promise<number> {
  if (!uuidSchema.safeParse(serviceId).success) return 0;
  const { count } = await session.supabase
    .from("appointments")
    .select("id, appointment_items!inner(service_id)", { count: "exact", head: true })
    .eq("salon_id", salonId)
    .neq("status", "cancelled")
    .gt("ends_at", new Date().toISOString())
    .eq("appointment_items.service_id", serviceId);
  return count ?? 0;
}
