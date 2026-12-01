import { z } from "zod";
import { slugSchema } from "./auth";

/** Zonas horarias de España (IANA): península y Baleares, Canarias, Ceuta y Melilla. */
export const SPAIN_TIME_ZONES = ["Europe/Madrid", "Atlantic/Canary", "Africa/Ceuta"] as const;
export const DEFAULT_TIME_ZONE = "Europe/Madrid";

/** Idiomas admitidos para el salón. Deben coincidir con packages/i18n y con la restricción en BD. */
export const SALON_LOCALES = ["es", "ca", "en", "de", "ar"] as const;

/**
 * Slug público a partir del nombre: sin tildes ni eñes, minúsculas y guiones.
 * "Perruqueria L'Àngels" → "perruqueria-l-angels".
 */
export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

/**
 * Teléfono a E.164. Acepta espacios, puntos, guiones y paréntesis.
 * Sin prefijo internacional se asume España (+34) si son 9 cifras que empiezan por 6, 7, 8 o 9.
 * Devuelve null si no se puede interpretar.
 */
export function normalizePhone(input: string): string | null {
  const compact = input.replace(/[\s.\-()]/g, "");
  const withPlus = compact.startsWith("00") ? `+${compact.slice(2)}` : compact;
  // +999 no es de ningún país: Cortame lo usa para los móviles ficticios de las fichas suprimidas.
  if (withPlus.startsWith("+999")) return null;
  if (/^\+[1-9]\d{6,14}$/.test(withPlus)) return withPlus;
  if (/^[6789]\d{8}$/.test(withPlus)) return `+34${withPlus}`;
  return null;
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional()
    .transform((value) => value ?? null);

/** Alta del salón (RF-02). Los mismos límites que las restricciones de public.salons. */
export const createSalonSchema = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z.string().trim().toLowerCase().pipe(slugSchema),
  timeZone: z.enum(SPAIN_TIME_ZONES),
  defaultLocale: z.enum(SALON_LOCALES),
  phone: optionalText(30).pipe(
    z
      .string()
      .nullable()
      .transform((value, ctx) => {
        if (value === null) return null;
        const phone = normalizePhone(value);
        if (!phone) {
          ctx.addIssue({ code: "custom", message: "phone" });
          return z.NEVER;
        }
        return phone;
      }),
  ),
  address: optionalText(200),
});
export type CreateSalonInput = z.input<typeof createSalonSchema>;
export type CreateSalon = z.output<typeof createSalonSchema>;
