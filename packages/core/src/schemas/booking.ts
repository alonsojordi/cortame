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

/** Instante en UTC con su "Z" final, como lo envía la página ("2026-12-03T09:45:00Z"). */
const instantSchema = z.iso.datetime({ offset: false });

/**
 * Datos de la reserva pública (RF-31, RF-33, RNF-20). Se validan siempre en el servidor;
 * los mismos límites que las restricciones de public.clients.
 */
export const bookingRequestSchema = z.object({
  serviceId: z.uuid(),
  staffId: z.union([z.literal(ANY_STAFF), z.uuid()]),
  startsAt: instantSchema,
  name: z.string().trim().min(1).max(80),
  phone: phoneSchema,
  email: emailSchema,
  // La casilla de la información de privacidad: sin marcar, el navegador no envía nada.
  privacy: z.literal("on", { message: "privacy" }),
});
export type BookingRequestInput = z.input<typeof bookingRequestSchema>;
export type BookingRequest = z.output<typeof bookingRequestSchema>;

/** Elección de los pasos de la reserva que viajan en la dirección (?servicio=…&dia=…). */
export const bookingStepSchema = z.object({
  servicio: z.uuid().optional().catch(undefined),
  profesional: z
    .union([z.literal(ANY_STAFF), z.uuid()])
    .optional()
    .catch(undefined),
  dia: z.iso.date().optional().catch(undefined),
  hora: instantSchema.optional().catch(undefined),
});
export type BookingStep = z.output<typeof bookingStepSchema>;

/**
 * Antelación mínima para cancelar o cambiar desde el enlace (RF-35). Es la misma que para
 * reservar: quien puede reservar a una hora también puede anularla hasta ese momento.
 * Será configurable por salón con RF-36.
 */
export const MANAGE_NOTICE_MINUTES = 60;

/** Token del enlace de gestión: 32 bytes aleatorios en base64url, sin relleno (43 caracteres). */
export const manageTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

/** Cambio de hora desde el enlace de gestión. */
export const rescheduleRequestSchema = z.object({
  token: manageTokenSchema,
  startsAt: instantSchema,
});
export type RescheduleRequest = z.output<typeof rescheduleRequestSchema>;

/** Email opcional: vacío cuenta como que no se dio. */
const optionalEmailSchema = z
  .string()
  .trim()
  .transform((value) => (value === "" ? undefined : value))
  .pipe(emailSchema.optional());

/**
 * Cita apuntada por el salón desde la agenda (RF-21, RF-28): por teléfono o en el mostrador.
 * El cliente no reserva aquí, así que no hay casilla de privacidad ni antibots; el permiso
 * lo comprueba Postgres (app.can_manage_agenda).
 */
export const manualAppointmentSchema = z.object({
  salonId: z.uuid(),
  serviceId: z.uuid(),
  staffId: z.uuid(),
  startsAt: instantSchema,
  name: z.string().trim().min(1).max(80),
  phone: phoneSchema,
  email: optionalEmailSchema,
  walkIn: z.literal("on").optional(),
});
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

/** Ha llegado, no ha venido o deshacer (RF-26), y adónde volver después. */
export const ATTENDANCE_ACTIONS = ["arrived", "no_show", "undo"] as const;
export type AttendanceAction = (typeof ATTENDANCE_ACTIONS)[number];

export const attendanceSchema = z.object({
  salonId: z.uuid(),
  appointmentId: z.uuid(),
  action: z.enum(ATTENDANCE_ACTIONS),
  back: z.enum(["hoy", "cita"]),
});
