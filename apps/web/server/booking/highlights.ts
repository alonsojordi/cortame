import "server-only";
import { ANY_STAFF, Temporal } from "@cortame/core";
import { createSupabaseAdminClient } from "../supabase/admin";
import { getAvailability, type BookingSalon, type BookingService } from "./queries";

/**
 * Lo que enseñan la portada del salón y el buscador: servicio más pedido, primer hueco libre y
 * huecos rápidos. Separado de queries.ts (que carga el salón y calcula la disponibilidad) para
 * que cada archivo tenga un solo cometido. Sigue leyendo en servidor, sin datos personales.
 */

export interface SalonHighlights {
  /** Si hoy es día de cierre del salón. */
  closedToday: boolean;
  /** El servicio más reservado, si hay bastantes citas para decirlo. */
  popularServiceId: string | null;
  /** El primer hueco libre del servicio más pedido (o del primero) con cualquiera. */
  next: { service: BookingService; startsAt: Temporal.Instant; date: Temporal.PlainDate } | null;
}

/** Citas mínimas de un servicio para llamarlo "el más pedido". */
const POPULAR_MIN = 3;

/**
 * Lo que enseña la portada del salón (propuesta C1): si hoy cierra, el servicio más pedido
 * y el hueco libre más próximo. De las citas solo se cuenta el servicio, sin datos de nadie.
 */
export async function getSalonHighlights(
  salon: BookingSalon,
  days: number,
  now: Temporal.Instant = Temporal.Now.instant(),
): Promise<SalonHighlights> {
  const supabase = createSupabaseAdminClient();
  const empty: SalonHighlights = { closedToday: false, popularServiceId: null, next: null };
  if (!supabase || salon.services.length === 0) return empty;

  const today = now.toZonedDateTimeISO(salon.timeZone).toPlainDate().toString();
  const [closureResult, itemsResult] = await Promise.all([
    supabase
      .from("salon_closures")
      .select("starts_on")
      .eq("salon_id", salon.id)
      .lte("starts_on", today)
      .gte("ends_on", today)
      .limit(1),
    supabase
      .from("appointment_items")
      .select("service_id")
      .eq("salon_id", salon.id)
      .not("service_id", "is", null)
      .limit(2000),
  ]);

  const counts = new Map<string, number>();
  for (const row of itemsResult.data ?? []) {
    if (row.service_id) counts.set(row.service_id, (counts.get(row.service_id) ?? 0) + 1);
  }
  let popularServiceId: string | null = null;
  let best = POPULAR_MIN - 1;
  for (const service of salon.services) {
    const count = counts.get(service.id) ?? 0;
    if (count > best) {
      best = count;
      popularServiceId = service.id;
    }
  }

  const reference =
    salon.services.find((s) => s.id === popularServiceId) ?? salon.services[0] ?? null;
  let next: SalonHighlights["next"] = null;
  if (reference) {
    const from = Temporal.PlainDate.from(today);
    const availability = await getAvailability(
      salon,
      reference,
      ANY_STAFF,
      from,
      from.add({ days: days - 1 }),
      { now },
    );
    const day = availability.find((d) => d.slots.length > 0);
    const slot = day?.slots[0];
    if (day && slot) next = { service: reference, startsAt: slot.start, date: day.date };
  }

  return {
    closedToday: (closureResult.data ?? []).length > 0,
    popularServiceId: salon.services.length > 1 ? popularServiceId : null,
    next,
  };
}

export interface QuickSlots {
  service: BookingService;
  timeZone: string;
  slots: { date: Temporal.PlainDate; startsAt: Temporal.Instant }[];
}

/**
 * Vista rápida de huecos para el buscador: las próximas horas libres del primer servicio del
 * salón con cualquiera del equipo. Solo horas, sin datos de nadie. null si no hay servicio.
 */
export async function getQuickSlots(
  salon: BookingSalon,
  options: { maxSlots?: number; days?: number; now?: Temporal.Instant } = {},
): Promise<QuickSlots | null> {
  const service = salon.services[0];
  if (!service) return null;
  const now = options.now ?? Temporal.Now.instant();
  const maxSlots = options.maxSlots ?? 3;
  const from = now.toZonedDateTimeISO(salon.timeZone).toPlainDate();
  const availability = await getAvailability(
    salon,
    service,
    ANY_STAFF,
    from,
    from.add({ days: (options.days ?? 7) - 1 }),
    { now },
  );
  const slots = availability
    .flatMap((day) => day.slots.map((slot) => ({ date: day.date, startsAt: slot.start })))
    .slice(0, maxSlots);
  return { service, timeZone: salon.timeZone, slots };
}
