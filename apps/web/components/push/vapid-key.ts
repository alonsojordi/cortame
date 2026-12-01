/**
 * Convierte la clave pública VAPID (base64url) en los bytes que pide PushManager.subscribe
 * como applicationServerKey (MDN: PushManager.subscribe, Push API).
 */
export function urlBase64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const padded = value
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(value.length / 4) * 4, "=");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
