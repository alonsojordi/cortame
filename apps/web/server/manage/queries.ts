import "server-only";
import { manageTokenSchema, Temporal } from "@cortame/core";
import { describeItems } from "../appointments/items";
import { createSupabaseAdminClient } from "../supabase/admin";
import { repeatQuery, type RepeatQuery } from "./repeat";
import { managedState, type ManagedState } from "./state";
import { hashManageToken } from "./token";

/** Lo que ve quien abre el enlace de gestión: su cita y nada más (RF-35). */
export interface ManagedAppointment {
  id: string;
  /** Versión de la cita: sube cada vez que cambia (la usa el archivo de calendario). */
  sequence: number;
  state: ManagedState;
  startsAt: Temporal.Instant;
  endsAt: Temporal.Instant;
  serviceId: string | null;
  serviceName: string;
  /** Más de un servicio en la cita (RF-15): no se cambia de hora desde el enlace. */
  isCombo: boolean;
  /** Parámetros de la reserva para repetir esta cita (RF-39), si se puede. */
  repeat: RepeatQuery | null;
  staffId: string;
  staffName: string;
  clientName: string;
  /** El cliente ya confirmó su asistencia desde el enlace (RF-43). */
  confirmed: boolean;
  salon: {
    slug: string;
    name: string;
    address: string | null;
    phone: string | null;
    timeZone: string;
    /** Antelación mínima del salón para cambiar o cancelar (RF-35, RF-36). */
    noticeMinutes: number;
  };
}

/**
 * Busca la cita por el hash del token. La página no tiene sesión, así que se lee en el
 * servidor con la clave secreta y solo con el hash: un token mal formado ni consulta.
 * Del cliente solo se lee el nombre que se dio en esta cita, para el saludo. Nunca la
 * ficha: si alguien reservó con el móvil de otra persona, no ve sus datos (ADR 0019).
 */
export async function getManagedAppointment(
  token: string,
  now: Temporal.Instant = Temporal.Now.instant(),
): Promise<ManagedAppointment | null> {
  if (!manageTokenSchema.safeParse(token).success) return null;
  const supabase = createSupabaseAdminClient();
  if (!supabase) return null;

  const { data } = await supabase
    .from("appointments")
    .select(
      "id, status, sequence, starts_at, ends_at, confirmed_at, contact_name, salons(slug, name, address, phone, time_zone, booking_min_notice_minutes), appointment_items(position, service_id, service_name, staff_id, staff(name))",
    )
    .eq("manage_token_hash", hashManageToken(token))
    .maybeSingle();
  if (!data?.salons) return null;

  const item = [...data.appointment_items].sort((a, b) => a.position - b.position)[0];
  if (!item) return null;

  const described = describeItems(data.appointment_items);
  const startsAt = Temporal.Instant.from(data.starts_at);
  const endsAt = Temporal.Instant.from(data.ends_at);
  const state = managedState(
    data.status,
    startsAt,
    endsAt,
    now,
    data.salons.booking_min_notice_minutes,
  );

  return {
    id: data.id,
    sequence: data.sequence,
    state,
    startsAt,
    endsAt,
    serviceId: item.service_id,
    serviceName: described.serviceName,
    isCombo: described.count > 1,
    repeat: repeatQuery(data.appointment_items),
    staffId: item.staff_id,
    staffName: described.staffName,
    clientName: data.contact_name,
    confirmed: data.confirmed_at !== null,
    salon: {
      slug: data.salons.slug,
      name: data.salons.name,
      address: data.salons.address,
      phone: data.salons.phone,
      timeZone: data.salons.time_zone,
      noticeMinutes: data.salons.booking_min_notice_minutes,
    },
  };
}
