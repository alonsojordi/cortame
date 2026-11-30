import { z } from "zod";

/** Lo mínimo y lo máximo que se busca. La base de datos repite el límite (ADR 0013). */
export const SALON_SEARCH_MIN = 2;
export const SALON_SEARCH_MAX = 60;

/**
 * Texto del buscador de salones (RF-3D). Quita los espacios de los lados y junta los de
 * en medio. Si no llega al mínimo, o se pasa, no se busca: el resultado es null.
 */
export const salonSearchSchema = z
  .string()
  .transform((value) => value.trim().replace(/\s+/g, " "))
  .pipe(z.string().min(SALON_SEARCH_MIN).max(SALON_SEARCH_MAX));

export function parseSalonSearch(value: unknown): string | null {
  const parsed = salonSearchSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Lo que el dueño envía al activar o quitar su salón del buscador. */
export const salonListedSchema = z.object({
  salonId: z.uuid(),
  listed: z.enum(["true", "false"]).transform((value) => value === "true"),
});
