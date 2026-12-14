import { z } from "zod";
import { emailSchema } from "./auth";
import { normalizePhone } from "./salon";

/** "Me da igual": cualquier profesional que tenga el hueco libre (RF-31). */
export const ANY_STAFF = "any";

const phoneSchema = z
  .string()
  .max(30)
  .transform((value, ctx) => {
    const phone = normalizePhone(value);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "phone" });
      return z.NEVER;
    }
    return phone;
  });

/** Móvil opcional: vacío cuenta como que no se dio; si se escribe, tiene que ser válido (E.164). */
const optionalPhoneSchema = z
  .string()
  .trim()
  .transform((value) => (value === "" ? undefined : value))
  .pipe(phoneSchema.optional());

/** Email opcional: vacío cuenta como que no se dio. */
const optionalEmailSchema = z
  .string()
  .trim()
  .transform((value) => (value === "" ? undefined : value))
  .pipe(emailSchema.optional());

/**
 * Hace falta al menos un medio de contacto: móvil o email (RGPD, minimización: no se pide el
 * que la persona no quiere dar). El fallo se marca en `contact`, aparte de los campos.
 */
function requireContact(
  value: { phone?: string | undefined; email?: string | undefined },
  ctx: z.RefinementCtx,
): void {
  if (value.phone === undefined && value.email === undefined) {
    ctx.addIssue({ code: "custom", path: ["contact"], message: "contact" });
  }
}

/** Instante en UTC con su "Z" final, como lo envía la página ("2026-12-03T09:45:00Z"). */
const instantSchema = z.iso.datetime({ offset: false });

/**
 * Datos de la reserva pública (RF-31, RF-33, RNF-20). Se validan siempre en el servidor;
 * los mismos límites que las restricciones de public.clients.
 */
const bookingFields = z.object({
  serviceId: z.uuid(),
  staffId: z.union([z.literal(ANY_STAFF), z.uuid()]),
  startsAt: instantSchema,
  name: z.string().trim().min(1).max(80),
  phone: optionalPhoneSchema,
  email: optionalEmailSchema,
  // La casilla de la información de privacidad: sin marcar, el navegador no envía nada.
  privacy: z.literal("on", { message: "privacy" }),
});
export const bookingRequestSchema = bookingFields.superRefine(requireContact);
export type BookingRequestInput = z.input<typeof bookingRequestSchema>;
export type BookingRequest = z.output<typeof bookingRequestSchema>;

/** Una reserva combinada lleva entre dos y cuatro servicios distintos (RF-15). */
export const MIN_COMBO_SERVICES = 2;
export const MAX_COMBO_SERVICES = 4;

/**
 * Servicios elegidos, en el orden en que se eligieron. Acepta "a,b,c" o varios valores
 * (un formulario con casillas envía uno por casilla). Descarta lo que no sea un id y los
 * repetidos; no comprueba el mínimo, que lo decide quien llama.
 */
export function parseServiceIds(value: string | readonly string[] | undefined): string[] {
  const parts = (Array.isArray(value) ? value : [value ?? ""]).flatMap((v) => String(v).split(","));
  const ids: string[] = [];
  for (const part of parts) {
    const id = part.trim().toLowerCase();
    if (z.uuid().safeParse(id).success && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** Reserva pública de varios servicios (RF-15): como `bookingRequestSchema`, con una lista. */
export const comboBookingRequestSchema = bookingFields
  .omit({ serviceId: true })
  .extend({
    serviceIds: z
      .string()
      .transform((value) => parseServiceIds(value))
      .pipe(z.array(z.uuid()).min(MIN_COMBO_SERVICES).max(MAX_COMBO_SERVICES)),
  })
  .superRefine(requireContact);
export type ComboBookingRequest = z.output<typeof comboBookingRequestSchema>;

/** Elección de los pasos de la reserva que viajan en la dirección (?servicio=…&dia=…). */
export const bookingStepSchema = z.object({
  servicio: z.uuid().optional().catch(undefined),
  /** Varios servicios en una sola reserva (RF-15): "a,b" o repetido. */
  servicios: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((value) => parseServiceIds(value).slice(0, MAX_COMBO_SERVICES + 1))
    .catch([]),
  profesional: z
    .union([z.literal(ANY_STAFF), z.uuid()])
    .optional()
    .catch(undefined),
  dia: z.iso.date().optional().catch(undefined),
  hora: instantSchema.optional().catch(undefined),
});
export type BookingStep = z.output<typeof bookingStepSchema>;

/** Token del enlace de gestión: 32 bytes aleatorios en base64url, sin relleno (43 caracteres). */
export const manageTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

/** Cambio de hora desde el enlace de gestión. */
export const rescheduleRequestSchema = z.object({
  token: manageTokenSchema,
  startsAt: instantSchema,
});
export type RescheduleRequest = z.output<typeof rescheduleRequestSchema>;

/**
 * Cita apuntada por el salón desde la agenda (RF-21, RF-28): por teléfono o en el mostrador.
 * El cliente no reserva aquí, así que no hay casilla de privacidad ni antibots; el permiso
 * lo comprueba Postgres (app.can_manage_agenda).
 */
export const manualAppointmentSchema = z
  .object({
    salonId: z.uuid(),
    serviceId: z.uuid(),
    staffId: z.uuid(),
    startsAt: instantSchema,
    name: z.string().trim().min(1).max(80),
    phone: optionalPhoneSchema,
    email: optionalEmailSchema,
    walkIn: z.literal("on").optional(),
  })
  .superRefine(requireContact);
export type ManualAppointment = z.output<typeof manualAppointmentSchema>;

/** Mover una cita desde la agenda: otra hora y, si se quiere, otro profesional (RF-21). */
export const moveAppointmentSchema = z.object({
  salonId: z.uuid(),
  appointmentId: z.uuid(),
  staffId: z.uuid(),
  startsAt: instantSchema,
});
export type MoveAppointment = z.output<typeof moveAppointmentSchema>;

/** Cancelar una cita desde la agenda (RF-21). */
export const cancelAppointmentSchema = z.object({
  salonId: z.uuid(),
  appointmentId: z.uuid(),
});

/** Cancelar las citas futuras de una serie desde la agenda (RF-29). */
export const cancelSeriesSchema = z.object({
  salonId: z.uuid(),
  seriesId: z.uuid(),
});

/** Ha llegado, no ha venido o deshacer (RF-26), y adónde volver después. */
export const ATTENDANCE_ACTIONS = ["arrived", "no_show", "undo"] as const;
export type AttendanceAction = (typeof ATTENDANCE_ACTIONS)[number];

/** «Recordar por WhatsApp» (RF-46): solo hacen falta el salón y la cita. */
export const reminderSchema = z.object({
  salonId: z.uuid(),
  appointmentId: z.uuid(),
});

export const attendanceSchema = z.object({
  salonId: z.uuid(),
  appointmentId: z.uuid(),
  action: z.enum(ATTENDANCE_ACTIONS),
  back: z.enum(["hoy", "cita"]),
});
