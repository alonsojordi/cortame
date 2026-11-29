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
