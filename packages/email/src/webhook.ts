/**
 * Verificación de firmas Standard Webhooks, el esquema que usan los hooks HTTP de Supabase Auth.
 * Especificación: https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md
 * Supabase: https://supabase.com/docs/guides/auth/auth-hooks (apartado "Security model").
 *
 * Se implementa con Web Crypto (disponible en Deno y Node) para que la función de Supabase no
 * descargue paquetes de npm al arrancar. Contenido firmado: `${id}.${timestamp}.${cuerpo}`,
 * HMAC-SHA256 con el secreto `v1,whsec_<base64>` decodificado; tolerancia de 5 minutos.
 */
const TOLERANCE_SECONDS = 5 * 60;

export interface WebhookHeaders {
  "webhook-id"?: string | null;
  "webhook-timestamp"?: string | null;
  "webhook-signature"?: string | null;
}

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function secretKeyBytes(secret: string): Uint8Array<ArrayBuffer> | null {
  const raw = secret.replace(/^v1,/, "").replace(/^whsec_/, "");
  try {
    const bytes = base64ToBytes(raw);
    return bytes.length >= 16 ? bytes : null;
  } catch {
    return null;
  }
}

export async function signWebhook(
  secret: string,
  id: string,
  timestamp: number,
  body: string,
): Promise<string> {
  const key = secretKeyBytes(secret);
  if (!key) throw new Error("secreto no válido");
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    cryptoKey,
    new TextEncoder().encode(`${id}.${timestamp}.${body}`),
  );
  return `v1,${bytesToBase64(new Uint8Array(mac))}`;
}

/** Devuelve el cuerpo ya parseado si la firma es válida y reciente; si no, null. */
export async function verifyWebhook(
  secret: string,
  headers: WebhookHeaders,
  body: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<unknown> {
  const id = headers["webhook-id"];
  const timestampHeader = headers["webhook-timestamp"];
  const signatures = headers["webhook-signature"];
  if (!id || !timestampHeader || !signatures || !secretKeyBytes(secret)) return null;
  if (!/^\d+$/.test(timestampHeader)) return null;

  const timestamp = Number(timestampHeader);
  if (Math.abs(nowSeconds - timestamp) > TOLERANCE_SECONDS) return null;

  const expected = await signWebhook(secret, id, timestamp, body);
  const valid = signatures
    .split(" ")
    .some((candidate) => candidate.startsWith("v1,") && constantTimeEqual(candidate, expected));
  if (!valid) return null;

  try {
    return JSON.parse(body) as unknown;
  } catch {
    return null;
  }
}
