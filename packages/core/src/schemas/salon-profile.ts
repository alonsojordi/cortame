import { z } from "zod";

/**
 * Identidad pública del salón (RF-30, RF-3C) y origen de las visitas (RF-3A).
 * La base de datos repite los límites (migración salon_identity).
 */

export const CANCELLATION_POLICY_MAX = 500;
export const IMAGE_ALT_MAX = 160;

/** De dónde llega una visita a la página del salón. Lista cerrada: nada libre, nada personal. */
export const BOOKING_ORIGINS = [
  "direct",
  "instagram",
  "google",
  "poster",
  "whatsapp",
  "facebook",
  "other",
] as const;
export type BookingOrigin = (typeof BOOKING_ORIGINS)[number];

/** Lo que se escribe en `?o=`. «Directo» es la ausencia de parámetro, no un valor válido. */
const ORIGIN_PARAMS: Record<string, BookingOrigin> = {
  instagram: "instagram",
  google: "google",
  cartel: "poster",
  whatsapp: "whatsapp",
  facebook: "facebook",
};

/** Origen de una visita según `?o=`: sin valor, directo; con uno desconocido, otro. */
export function parseBookingOrigin(value: unknown): BookingOrigin {
  if (typeof value !== "string" || value.trim() === "") return "direct";
  return ORIGIN_PARAMS[value.trim().toLowerCase()] ?? "other";
}

/** Valores de `?o=` que el panel ofrece al copiar el enlace. */
export const ORIGIN_PARAM_FOR = {
  instagram: "instagram",
  google: "google",
  poster: "cartel",
  whatsapp: "whatsapp",
} as const;

/**
 * Usuario de Instagram. Acepta «usuario», «@usuario» o el enlace del perfil, y devuelve solo
 * el usuario (1 a 30 letras, números, puntos y guiones bajos). Vacío = sin Instagram (null).
 */
export function parseInstagram(value: unknown): string | null | undefined {
  if (typeof value !== "string") return undefined;
  let text = value.trim();
  if (text === "") return null;
  const url = text.match(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#\s]+)\/?(?:[?#].*)?$/i);
  if (url?.[1]) text = url[1];
  text = text.replace(/^@/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(text) ? text : undefined;
}

export const cancellationPolicySchema = z
  .string()
  .transform((value) => value.trim())
  .pipe(z.string().max(CANCELLATION_POLICY_MAX));

export const imageAltSchema = z
  .string()
  .transform((value) => value.trim().replace(/\s+/g, " "))
  .pipe(z.string().min(3).max(IMAGE_ALT_MAX));

/** Datos de texto de la identidad del salón. */
export const salonProfileSchema = z.object({
  salonId: z.uuid(),
  instagram: z.unknown().transform((value, ctx) => {
    const parsed = parseInstagram(value);
    if (parsed === undefined) ctx.addIssue({ code: "custom", message: "instagram" });
    return parsed ?? null;
  }),
  cancellationPolicy: cancellationPolicySchema,
});
