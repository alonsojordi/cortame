import { z } from "zod";
import { emailSchema } from "./auth";
import { DURATION_STEP, type ServicePhase } from "./service";

/** Ajuste de duración por profesional (RF-11): de -60 a +120 minutos, de 5 en 5. */
export const MIN_EXTRA_MINUTES = -60;
export const MAX_EXTRA_MINUTES = 120;
export const EXTRA_MINUTES_OPTIONS: readonly number[] = Array.from(
  { length: (MAX_EXTRA_MINUTES - MIN_EXTRA_MINUTES) / DURATION_STEP + 1 },
  (_, i) => MIN_EXTRA_MINUTES + i * DURATION_STEP,
);

const extraMinutes = z.coerce
  .number()
  .int()
  .min(MIN_EXTRA_MINUTES)
  .max(MAX_EXTRA_MINUTES)
  .refine((value) => value % DURATION_STEP === 0, { message: "step" });

export const staffServiceSchema = z.object({
  serviceId: z.uuid(),
  extraMinutes,
});

/** Color del profesional en la agenda: número de la paleta, de 0 a 5 (RF-20). */
export const staffColorSchema = z.union([
  z.number().int().min(0).max(5),
  z
    .string()
    .regex(/^[0-5]$/)
    .transform(Number),
]);

export const staffSchema = z.object({
  name: z.string().trim().min(1).max(60),
  active: z.boolean(),
  services: z
    .array(staffServiceSchema)
    .max(200)
    .refine((items) => new Set(items.map((i) => i.serviceId)).size === items.length, {
      message: "duplicate",
    }),
});
export type StaffInput = z.input<typeof staffSchema>;
export type Staff = z.output<typeof staffSchema>;

/** Mínimo que puede durar una fase activa tras restar minutos. */
const MIN_PHASE_MINUTES = 5;

/**
 * Fases de un servicio para un profesional concreto (RF-11). Los minutos de más o de menos
 * solo cambian el tiempo activo (contigo); la exposición depende del producto y no cambia.
 * Se suman a la primera fase activa; si se restan más de los que tiene, se sigue por las
 * siguientes fases activas, sin dejar ninguna por debajo de 5 minutos.
 */
export function phasesForStaff(
  phases: readonly ServicePhase[],
  extraMinutes: number,
): ServicePhase[] {
  const result = phases.map((p) => ({ ...p }));
  if (extraMinutes > 0) {
    const first = result.find((p) => p.kind === "active");
    if (first) first.durationMinutes += extraMinutes;
    return result;
  }
  let remaining = -extraMinutes;
  for (const phase of result) {
    if (remaining === 0) break;
    if (phase.kind !== "active") continue;
    const take = Math.min(remaining, phase.durationMinutes - MIN_PHASE_MINUTES);
    phase.durationMinutes -= take;
    remaining -= take;
  }
  return result;
}

/** Invitar a un profesional con su email (RF-06, ADR 0016). */
export const staffInviteSchema = z.object({
  salonId: z.uuid(),
  staffId: z.uuid(),
  email: emailSchema,
});
