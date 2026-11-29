import "server-only";
import { createHmac } from "node:crypto";

/**
 * Secreto de la reserva pública: firma los desafíos antibots y convierte la IP en un hash
 * que no se puede revertir. Se deriva de SUPABASE_SECRET_KEY (solo servidor) para no pedir
 * otra variable; si se cambia esa clave, solo caducan los desafíos en curso.
 */
export function bookingSecret(key: string = process.env.SUPABASE_SECRET_KEY ?? ""): Buffer | null {
  if (key.length < 20) return null;
  return createHmac("sha256", key).update("cortame:reserva-publica:v1").digest();
}

export function hmacHex(secret: Buffer, value: string): string {
  return createHmac("sha256", secret).update(value).digest("hex");
}
