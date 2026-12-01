import { z } from "zod";

/**
 * Claves VAPID para los avisos push (RFC 8292, ADR 0022). Se generan una sola vez con
 * `pnpm --filter @cortame/web push:keys` y se guardan como variables de entorno del servidor.
 * La clave pública no es secreta, pero va con las demás para que no haya que repetirla.
 */
const vapidSchema = z.object({
  // Punto P-256 sin comprimir (65 bytes) y clave privada (32 bytes), en base64url.
  VAPID_PUBLIC_KEY: z.string().regex(/^[A-Za-z0-9_-]{86,88}$/),
  VAPID_PRIVATE_KEY: z.string().regex(/^[A-Za-z0-9_-]{42,44}$/),
  // Contacto de quien envía los avisos: mailto: o https: (RFC 8292, sección 2.1). Apple
  // rechaza un contacto con "localhost".
  VAPID_SUBJECT: z
    .string()
    .refine((value) => /^(mailto:[^\s@]+@[^\s@]+|https:\/\/[^\s/]+\.[^\s/]+.*)$/.test(value)),
});

export interface PushConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

/** Devuelve la configuración, o null si faltan las claves (los avisos quedan apagados). */
export function parsePushConfig(env: Record<string, string | undefined>): PushConfig | null {
  const parsed = vapidSchema.safeParse({
    VAPID_PUBLIC_KEY: env.VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY: env.VAPID_PRIVATE_KEY,
    VAPID_SUBJECT: env.VAPID_SUBJECT,
  });
  if (!parsed.success) return null;
  return {
    publicKey: parsed.data.VAPID_PUBLIC_KEY,
    privateKey: parsed.data.VAPID_PRIVATE_KEY,
    subject: parsed.data.VAPID_SUBJECT,
  };
}
