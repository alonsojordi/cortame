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

/**
 * Contraseña de una cuenta de peluquería (ADR 0015). Al menos 8 caracteres, con alguna letra
 * (a-z o A-Z) y alguna cifra: lo mismo que exige Supabase Auth con `letters_digits`
 * (supabase/config.jsonc). Como mucho 72: bcrypt,
 * que usa Supabase, no tiene en cuenta lo que pase de 72 bytes.
 */
export const PASSWORD_MIN = 8;

/** Bytes en UTF-8, sin depender de TextEncoder (core no lleva las librerías del navegador). */
function utf8Length(value: string): number {
  let bytes = 0;
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

export const PASSWORD_MAX = 72;
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN)
  .refine((value) => utf8Length(value) <= PASSWORD_MAX)
  .refine((value) => /[A-Za-z]/.test(value) && /[0-9]/.test(value));

/** Entrar con email y contraseña. Aquí no se comprueba la fuerza: eso es al crearla. */
export const passwordSignInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(1024),
});

/** Crear una cuenta con contraseña. */
export const passwordSignUpSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

/** Destinos permitidos tras canjear un enlace del correo en /auth/confirm. */
export const AUTH_NEXT = ["contrasena"] as const;
export const authNextSchema = z.enum(AUTH_NEXT);

/**
 * Casilla «Recordarme en este dispositivo» (ADR 0018): solo cuenta si está marcada.
 * Marcarla es el consentimiento para la cookie de sesión persistente (LSSI-CE art. 22.2).
 */
export const rememberDeviceSchema = z.literal("on");
