/**
 * Antibots sin rompecabezas (RNF-23): prueba de trabajo al estilo de ALTCHA
 * (https://altcha.org/docs/), sin dependencias ni servicios de terceros.
 *
 * El servidor elige un número secreto `n` entre 0 y `max` y publica
 * `challenge = SHA-256(salt + n)`. El navegador prueba números hasta dar con él: le cuesta
 * de media `max / 2` hashes (menos de un segundo en un móvil), mientras que a un bot que
 * envía miles de reservas le cuesta miles de veces eso. El servidor firma el desafío con
 * HMAC para que nadie pueda inventarse uno fácil, y cada desafío vale una sola vez.
 *
 * Este archivo lo usan el navegador y el servidor, y solo usa Web Crypto.
 */

export interface PowChallenge {
  /** Aleatorio + caducidad: "<hex>.<epoch en segundos>". */
  salt: string;
  /** SHA-256 en hexadecimal de salt + número secreto. */
  challenge: string;
  max: number;
  /** HMAC del servidor sobre salt, challenge y max. */
  signature: string;
}

export const POW_MAX_NUMBER = 50_000;

const encoder = new TextEncoder();

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sha256Hex(text: string): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", encoder.encode(text)));
}

/** Busca el número del desafío. Devuelve null si no lo encuentra (desafío falso). */
export async function solveChallenge(
  challenge: Pick<PowChallenge, "salt" | "challenge" | "max">,
): Promise<number | null> {
  for (let n = 0; n <= challenge.max; n++) {
    if ((await sha256Hex(`${challenge.salt}${n}`)) === challenge.challenge) return n;
  }
  return null;
}

/** Caducidad que lleva el salt, en segundos desde 1970, o null si está mal formado. */
export function saltExpiry(salt: string): number | null {
  const match = /^[0-9a-f]{32}\.(\d{10})$/.exec(salt);
  return match ? Number(match[1]) : null;
}
