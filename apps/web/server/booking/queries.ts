import "server-only";
import {
  ANY_STAFF,
  findSlots,
  findComboSlots,
  comboAssignments,
  MAX_COMBO_ITEMS,
  blocksSpan,
  parseTstzRange,
  serviceBlocks,
  Temporal,
  type PhaseBlock,
  type BusyInterval,
  type ClosedDays,
  type ComboDaySlots,
  type DaySlots,
  type StaffAvailability,
  type Weekday,
  type WeeklyRange,
} from "@cortame/core";
import { createSupabaseAdminClient } from "../supabase/admin";

/**
 * Datos públicos de la reserva (03-arquitectura.md §4). La página del cliente no tiene
 * sesión y la RLS no deja a `anon` leer nada, así que se leen aquí, en el servidor, con la
 * clave secreta. Por eso cada consulta filtra por el salón y elige solo columnas sin datos
 * personales: de las citas solo se lee qué profesional está ocupado y cuándo.
 */

export interface BookingService {
  id: string;
  name: string;
  priceCents: number | null;
  priceFrom: boolean;
  /** Minutos que ve el cliente: las fases sin el margen de limpieza. */
  minutes: number;
  /** Minutos que ocupa a cada profesional que lo hace (fases + ajuste + limpieza). */
  occupiedByStaff: Map<string, number>;
  /** Tramos del servicio con cada profesional: solo las fases activas lo ocupan (RF-14). */
  blocksByStaff: Map<string, PhaseBlock[]>;
}

export interface BookingStaff {
  id: string;
  name: string;
}

/** Imagen del salón: la ruta en Storage (con su versión) y su texto alternativo. */
export interface SalonImage {
  path: string;
  alt: string;
}

export interface BookingSalon {
  id: string;
  slug: string;
  name: string;
  address: string | null;
  phone: string | null;
  timeZone: string;
  /** Antelación mínima y máxima de reserva del salón (RF-36). */
  minNoticeMinutes: number;
  maxDaysAhead: number;
  /** Identidad pública (RF-30, RF-3C). Todo opcional. */
  instagram: string | null;
  cancellationPolicy: string | null;
  logo: SalonImage | null;
  cover: SalonImage | null;
  services: BookingService[];
  staff: BookingStaff[];
  /** Horario del salón, para dibujar las horas del día. */
  salonHours: WeeklyRange[];
  /** Horarios propios: solo los profesionales con horario distinto al del salón. */
  staffHours: Map<string, WeeklyRange[]>;
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function toWeeklyRange(row: { weekday: number; starts_at: string; ends_at: string }): WeeklyRange {
  return {
    weekday: row.weekday as Weekday,
    startsAt: row.starts_at.slice(0, 5),
    endsAt: row.ends_at.slice(0, 5),
  };
}

/** El salón por su enlace público, con lo que se puede reservar online. null si no existe. */
export async function getBookingSalon(slug: string): Promise<BookingSalon | null> {
  if (slug.length < 3 || slug.length > 60 || !SLUG_RE.test(slug)) return null;
  return loadSalon({ column: "slug", value: slug }, true);
}

/**
 * El salón para apuntar citas desde la agenda (RF-21): también los servicios que no se
 * reservan online. Quien llama ya ha comprobado que la persona es miembro del salón.
 */
export async function getAgendaBookingSalon(salonId: string): Promise<BookingSalon | null> {
  return loadSalon({ column: "id", value: salonId }, false);
}

async function loadSalon(
  by: { column: "slug" | "id"; value: string },
  onlineOnly: boolean,
): Promise<BookingSalon | null> {
  const supabase = createSupabaseAdminClient();
  if (!supabase) return null;

  const { data: salon } = await supabase
    .from("salons")
    .select(
      "id, slug, name, address, phone, time_zone, booking_min_notice_minutes, booking_max_days_ahead, instagram, cancellation_policy, logo_path, logo_alt, cover_path, cover_alt",
    )
    .eq(by.column, by.value)
    .maybeSingle();
  if (!salon) return null;

  const servicesQuery = supabase
    .from("services")
    .select(
      "id, name, price_cents, price_from, buffer_minutes, service_phases(position, kind, duration_minutes)",
    )
    .eq("salon_id", salon.id)
    .eq("active", true);
  const [servicesResult, staffResult, hoursResult] = await Promise.all([
    (onlineOnly ? servicesQuery.eq("online_bookable", true) : servicesQuery)
      .order("sort_order")
      .order("name"),
    supabase
      .from("staff")
      .select("id, name, custom_hours, staff_services(service_id, extra_minutes)")
      .eq("salon_id", salon.id)
      .eq("active", true)
      .order("sort_order")
      .order("name"),
    supabase
      .from("working_hours")
      .select("staff_id, weekday, starts_at, ends_at")
      .eq("salon_id", salon.id),
  ]);

  const hours = hoursResult.data ?? [];
  const salonHours = hours.filter((h) => h.staff_id === null).map(toWeeklyRange);
  const staffRows = staffResult.data ?? [];
  const staffHours = new Map<string, WeeklyRange[]>();
  for (const member of staffRows) {
    if (!member.custom_hours) continue;
    staffHours.set(member.id, hours.filter((h) => h.staff_id === member.id).map(toWeeklyRange));
  }

  const services: BookingService[] = [];
  for (const row of servicesResult.data ?? []) {
    const phases = [...row.service_phases]
      .sort((a, b) => a.position - b.position)
      .map((p) => ({ kind: p.kind, durationMinutes: p.duration_minutes }));
    const minutes = phases.reduce((sum, p) => sum + p.durationMinutes, 0);
    if (minutes <= 0) continue;
    const occupiedByStaff = new Map<string, number>();
    const blocksByStaff = new Map<string, PhaseBlock[]>();
    for (const member of staffRows) {
      const link = member.staff_services.find((s) => s.service_id === row.id);
      if (!link) continue;
      const blocks = serviceBlocks(phases, link.extra_minutes, row.buffer_minutes);
      blocksByStaff.set(member.id, blocks);
      occupiedByStaff.set(member.id, blocksSpan(blocks));
    }
    // Un servicio que no hace nadie no se puede reservar: no se enseña.
    if (occupiedByStaff.size === 0) continue;
    services.push({
      id: row.id,
      name: row.name,
      priceCents: row.price_cents,
      priceFrom: row.price_from,
      minutes,
      occupiedByStaff,
      blocksByStaff,
    });
  }

  return {
    id: salon.id,
    slug: salon.slug,
    name: salon.name,
    address: salon.address,
    phone: salon.phone,
    timeZone: salon.time_zone,
    minNoticeMinutes: salon.booking_min_notice_minutes,
    maxDaysAhead: salon.booking_max_days_ahead,
    instagram: salon.instagram,
    cancellationPolicy: salon.cancellation_policy,
    logo: salon.logo_path && salon.logo_alt ? { path: salon.logo_path, alt: salon.logo_alt } : null,
    cover:
      salon.cover_path && salon.cover_alt ? { path: salon.cover_path, alt: salon.cover_alt } : null,
    services,
    staff: staffRows.map((s) => ({ id: s.id, name: s.name })),
    salonHours,
    staffHours,
  };
}

/** Profesionales que hacen el servicio, en el orden del salón. */
export function staffForService(salon: BookingSalon, service: BookingService): BookingStaff[] {
  return salon.staff.filter((s) => service.occupiedByStaff.has(s.id));
}

function rangeLiteral(from: Temporal.Instant, to: Temporal.Instant): string {
  return `[${from.toString()},${to.toString()})`;
}

interface LoadedBusy {
  closures: ClosedDays[];
  busyByStaff: Map<string, BusyInterval[]>;
}

/** Cierres del salón y tiempo ocupado (ausencias y fases activas) de varios profesionales. */
async function loadBusy(
  salon: BookingSalon,
  staffIds: string[],
  from: Temporal.PlainDate,
  to: Temporal.PlainDate,
  ignoreAppointmentId: string | undefined,
): Promise<LoadedBusy | null> {
  const supabase = createSupabaseAdminClient();
  if (!supabase) return null;

  // Un día de margen a cada lado cubre cualquier diferencia entre la zona del salón y UTC.
  const windowStart = from.subtract({ days: 1 }).toZonedDateTime("UTC").toInstant();
  const windowEnd = to.add({ days: 2 }).toZonedDateTime("UTC").toInstant();
  const window = rangeLiteral(windowStart, windowEnd);

  const [closuresResult, timeOffResult, segmentsResult] = await Promise.all([
    supabase
      .from("salon_closures")
      .select("starts_on, ends_on")
      .eq("salon_id", salon.id)
      .lte("starts_on", to.toString())
      .gte("ends_on", from.toString()),
    supabase
      .from("time_off")
      .select("staff_id, during")
      .eq("salon_id", salon.id)
      .in("staff_id", staffIds)
      .overlaps("during", window),
    supabase
      .from("appointment_segments")
      .select("appointment_id, staff_id, during")
      .eq("salon_id", salon.id)
      .eq("kind", "active")
      .eq("is_blocking", true)
      .in("staff_id", staffIds)
      .overlaps("during", window),
  ]);

  const closures: ClosedDays[] = (closuresResult.data ?? []).map((c) => ({
    startsOn: Temporal.PlainDate.from(c.starts_on),
    endsOn: Temporal.PlainDate.from(c.ends_on),
  }));

  const busyByStaff = new Map<string, BusyInterval[]>();
  const segments = (segmentsResult.data ?? []).filter(
    (row) => row.appointment_id !== ignoreAppointmentId,
  );
  for (const row of [...(timeOffResult.data ?? []), ...segments]) {
    const interval = typeof row.during === "string" ? parseTstzRange(row.during) : null;
    if (!interval) continue;
    const list = busyByStaff.get(row.staff_id) ?? [];
    list.push(interval);
    busyByStaff.set(row.staff_id, list);
  }
  return { closures, busyByStaff };
}

export interface AvailabilityOptions {
  now?: Temporal.Instant;
  /** Al cambiar una cita de hora, su propio tiempo cuenta como libre. */
  ignoreAppointmentId?: string;
  /** Antelación mínima. La reserva online usa la del salón; la agenda del salón, 0. */
  minLeadMinutes?: number;
  /** Días por delante. La reserva online usa los del salón; la agenda, los de siempre. */
  maxDaysAhead?: number;
  /** Solo estos profesionales (la agenda: aquellos a quienes la persona puede apuntar citas). */
  onlyStaff?: ReadonlySet<string>;
}

/**
 * Horas libres de un servicio entre dos días del calendario del salón (RF-32). Se calcula
 * siempre con datos frescos: también justo antes de reservar.
 */
export async function getAvailability(
  salon: BookingSalon,
  service: BookingService,
  staffChoice: string,
  from: Temporal.PlainDate,
  to: Temporal.PlainDate,
  options: AvailabilityOptions = {},
): Promise<DaySlots[]> {
  const now = options.now ?? Temporal.Now.instant();
  const ignoreAppointmentId = options.ignoreAppointmentId;
  const candidates = staffForService(salon, service).filter(
    (s) =>
      (staffChoice === ANY_STAFF || s.id === staffChoice) &&
      (!options.onlyStaff || options.onlyStaff.has(s.id)),
  );
  if (candidates.length === 0) return [];
  const loaded = await loadBusy(
    salon,
    candidates.map((s) => s.id),
    from,
    to,
    ignoreAppointmentId,
  );
  if (!loaded) return [];
  const { closures, busyByStaff } = loaded;

  const staff: StaffAvailability[] = candidates.map((s) => ({
    staffId: s.id,
    weeklyHours: salon.staffHours.get(s.id) ?? salon.salonHours,
    durationMinutes: service.occupiedByStaff.get(s.id) ?? 0,
    ...(service.blocksByStaff.has(s.id) ? { blocks: service.blocksByStaff.get(s.id) } : {}),
    busy: busyByStaff.get(s.id) ?? [],
  }));

  return findSlots({
    timeZone: salon.timeZone,
    from,
    to,
    now,
    closures,
    staff,
    minLeadMinutes: options.minLeadMinutes ?? salon.minNoticeMinutes,
    maxDaysAhead: options.maxDaysAhead ?? salon.maxDaysAhead,
  });
}

/** Profesionales que pueden hacer todos los servicios de la reserva, en el orden del salón. */
export function staffForServices(
  salon: BookingSalon,
  services: readonly BookingService[],
): BookingStaff[] {
  return salon.staff.filter((s) => services.every((svc) => svc.occupiedByStaff.has(s.id)));
}

/** Minutos totales (sin margen) y precio total de varios servicios, para enseñarlos antes de confirmar. */
export function comboTotals(services: readonly BookingService[]): {
  minutes: number;
  priceCents: number | null;
  priceFrom: boolean;
} {
  const priced = services.filter((s) => s.priceCents !== null);
  return {
    minutes: services.reduce((sum, s) => sum + s.minutes, 0),
    priceCents:
      priced.length === 0 ? null : priced.reduce((sum, s) => sum + (s.priceCents ?? 0), 0),
    priceFrom: services.some((s) => s.priceFrom || s.priceCents === null),
  };
}

/**
 * Horas libres de una reserva con varios servicios (RF-15, RF-11, RF-32). Se elige el orden
 * óptimo y, con "me da igual", se admite repartir las partes entre dos profesionales.
 */
export async function getComboAvailability(
  salon: BookingSalon,
  services: readonly BookingService[],
  staffChoice: string,
  from: Temporal.PlainDate,
  to: Temporal.PlainDate,
  options: AvailabilityOptions = {},
): Promise<ComboDaySlots[]> {
  const now = options.now ?? Temporal.Now.instant();
  if (services.length < 2 || services.length > MAX_COMBO_ITEMS) return [];

  const items = services.map((service) => ({
    serviceId: service.id,
    byStaff: service.blocksByStaff as ReadonlyMap<string, readonly PhaseBlock[]>,
  }));
  const assignments = comboAssignments(items, staffChoice);
  if (assignments.length === 0) return [];

  const staffIds = [...new Set(assignments.flatMap((a) => a.staffIds))];
  const loaded = await loadBusy(salon, staffIds, from, to, options.ignoreAppointmentId);
  if (!loaded) return [];

  const hours = new Map<string, readonly WeeklyRange[]>(
    staffIds.map((id) => [id, salon.staffHours.get(id) ?? salon.salonHours]),
  );
  return findComboSlots({
    timeZone: salon.timeZone,
    from,
    to,
    now,
    closures: loaded.closures,
    assignments,
    hours,
    busy: loaded.busyByStaff,
    minLeadMinutes: options.minLeadMinutes ?? salon.minNoticeMinutes,
    maxDaysAhead: options.maxDaysAhead ?? salon.maxDaysAhead,
  });
}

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
