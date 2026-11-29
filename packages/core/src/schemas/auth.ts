import { z } from "zod";

/** Email normalizado: sin espacios y en minúsculas. Límite de 254 caracteres (RFC 5321). */
export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

/** Entrada del formulario de acceso con enlace mágico (RF-01, RNF-02). */
export const magicLinkRequestSchema = z.object({
  email: emailSchema,
  locale: z.string().min(2).max(10),
});
export type MagicLinkRequest = z.infer<typeof magicLinkRequestSchema>;

/** Slug público del salón: minúsculas, números y guiones; sin guion al principio ni al final. */
export const slugSchema = z
  .string()
  .min(3)
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const MEMBERSHIP_ROLES = ["owner", "staff", "reception"] as const;
export const membershipRoleSchema = z.enum(MEMBERSHIP_ROLES);
export type MembershipRole = z.infer<typeof membershipRoleSchema>;

/**
 * Ruta interna segura para redirigir tras el login: debe empezar por "/" y no por "//" ni "/\",
 * para evitar redirecciones abiertas a otro dominio.
 */
export const safeNextPathSchema = z
  .string()
  .max(512)
  .regex(/^\/(?![/\\])[^\s]*$/);

/** Código TOTP de 6 cifras (RFC 6238). Admite espacios entre cifras, como lo muestran las apps. */
export const totpCodeSchema = z
  .string()
  .transform((value) => value.replace(/\s/g, ""))
  .pipe(z.string().regex(/^\d{6}$/));
