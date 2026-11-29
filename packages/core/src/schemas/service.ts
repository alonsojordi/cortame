import { z } from "zod";

/** Fases de un servicio (RF-14). `active` ocupa al profesional; `processing` (exposición) no. */
export const PHASE_KINDS = ["active", "processing"] as const;
export type PhaseKind = (typeof PHASE_KINDS)[number];

export const MAX_PHASES = 10;
/** Duraciones en pasos de 5 minutos, como la agenda. */
export const DURATION_STEP = 5;

const minutes = (min: number, max: number) =>
  z.coerce
    .number()
    .int()
    .min(min)
    .max(max)
    .refine((value) => value % DURATION_STEP === 0, { message: "step" });

export const servicePhaseSchema = z.object({
  kind: z.enum(PHASE_KINDS),
  durationMinutes: minutes(5, 480),
});
export type ServicePhase = z.infer<typeof servicePhaseSchema>;

/**
 * Reglas de las fases. Son las mismas que aplica public.save_service:
 * la primera y la última fase son activas y no hay dos exposiciones seguidas.
 */
export const servicePhasesSchema = z
  .array(servicePhaseSchema)
  .min(1)
  .max(MAX_PHASES)
  .superRefine((phases, ctx) => {
    if (phases[0]?.kind !== "active" || phases.at(-1)?.kind !== "active") {
      ctx.addIssue({ code: "custom", message: "edges" });
    }
    if (
      phases.some(
        (phase, i) => i > 0 && phase.kind === "processing" && phases[i - 1]?.kind === "processing",
      )
    ) {
      ctx.addIssue({ code: "custom", message: "consecutive" });
    }
  });

/**
 * Precio en euros escrito a mano ("12", "12,5", "12,50", "12.50") a céntimos.
 * Devuelve null si está vacío y NaN si no se puede leer.
 */
export function parseEuros(input: string): number | null {
  const value = input.trim().replace(/\s|€/g, "");
  if (value === "") return null;
  if (!/^\d{1,5}([.,]\d{1,2})?$/.test(value)) return Number.NaN;
  const [units = "0", cents = ""] = value.replace(",", ".").split(".");
  return Number(units) * 100 + Number(cents.padEnd(2, "0"));
}

/** Céntimos a texto para un campo de formulario: 1250 → "12,50"; 1200 → "12". */
export function formatEurosInput(cents: number | null): string {
  if (cents === null) return "";
  const units = Math.floor(cents / 100);
  const rest = cents % 100;
  return rest === 0 ? String(units) : `${units},${String(rest).padStart(2, "0")}`;
}

export const serviceSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    category: z
      .string()
      .trim()
      .max(40)
      .transform((value) => (value === "" ? null : value)),
    price: z
      .string()
      .transform((value) => parseEuros(value))
      .refine((value) => value === null || (Number.isInteger(value) && value <= 1_000_000), {
        message: "price",
      }),
    priceFrom: z.boolean(),
    bufferMinutes: minutes(0, 120),
    onlineBookable: z.boolean(),
    active: z.boolean(),
    phases: servicePhasesSchema,
  })
  .refine((service) => !service.priceFrom || service.price !== null, {
    message: "priceFrom",
    path: ["price"],
  });
export type ServiceInput = z.input<typeof serviceSchema>;
export type Service = z.output<typeof serviceSchema>;

/** Minutos que el profesional está ocupado (fases activas). */
export function activeMinutes(phases: readonly ServicePhase[]): number {
  return phases.filter((p) => p.kind === "active").reduce((sum, p) => sum + p.durationMinutes, 0);
}

/** Duración total en la agenda: todas las fases más el margen posterior (RF-13). */
export function totalMinutes(phases: readonly ServicePhase[], bufferMinutes: number): number {
  return phases.reduce((sum, p) => sum + p.durationMinutes, 0) + bufferMinutes;
}
