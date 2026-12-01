import { z } from "zod";

/**
 * Suscripción a los avisos push (RF-44, ADR 0022). Mismos límites que las restricciones de
 * public.push_subscriptions. Es lo que devuelve `PushSubscription.toJSON()` en el navegador:
 * el endpoint y las dos claves en base64url (RFC 8291, sección 3.1).
 */
const base64url = (min: number, max: number) =>
  z
    .string()
    .min(min)
    .max(max)
    .regex(/^[A-Za-z0-9_-]+$/);

/**
 * Solo servicios de avisos de navegadores (FCM, Mozilla, Apple, Windows), sin puerto ni
 * credenciales: el servidor hace una petición a esta dirección (evita SSRF). Igual que el
 * check de public.push_subscriptions.
 */
const PUSH_URL =
  /^https:\/\/(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)\/\S*$/;

export function isPushServiceUrl(value: string): boolean {
  return PUSH_URL.test(value);
}

export const pushSubscriptionSchema = z.object({
  endpoint: z.url().max(2048).refine(isPushServiceUrl),
  keys: z.object({
    // Punto P-256 sin comprimir (65 bytes) y secreto de autenticación (16 bytes).
    p256dh: base64url(86, 88),
    auth: base64url(22, 24),
  }),
});

export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;
