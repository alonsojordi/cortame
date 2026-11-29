import "server-only";
import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { POW_MAX_NUMBER, saltExpiry, sha256Hex, type PowChallenge } from "../../lib/proof-of-work";
import { bookingSecret, hmacHex } from "./secret";

/** Un desafío vale 10 minutos: de sobra para rellenar el formulario. */
export const POW_TTL_SECONDS = 600;

function signaturePayload(c: Pick<PowChallenge, "salt" | "challenge" | "max">): string {
  return `${c.salt}|${c.challenge}|${c.max}`;
}

export async function createPowChallenge(
  secret: Buffer,
  nowSeconds = Math.floor(Date.now() / 1000),
  max = POW_MAX_NUMBER,
): Promise<PowChallenge> {
  const salt = `${randomBytes(16).toString("hex")}.${nowSeconds + POW_TTL_SECONDS}`;
  const challenge = await sha256Hex(`${salt}${randomInt(0, max + 1)}`);
  const base = { salt, challenge, max };
  return { ...base, signature: hmacHex(secret, signaturePayload(base)) };
}

function sameHex(a: string, b: string): boolean {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && left.length > 0 && timingSafeEqual(left, right);
}

/**
 * Comprueba la solución sin tocar la base de datos: firma, caducidad y número.
 * Que no se reutilice lo comprueba quien llama, con el límite de tasa.
 */
export async function verifyPowSolution(
  secret: Buffer,
  challenge: PowChallenge,
  solution: number,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  const expiry = saltExpiry(challenge.salt);
  if (expiry === null || expiry < nowSeconds) return false;
  if (!Number.isInteger(challenge.max) || challenge.max < 1 || challenge.max > POW_MAX_NUMBER * 10)
    return false;
  if (!sameHex(challenge.signature, hmacHex(secret, signaturePayload(challenge)))) return false;
  if (!Number.isInteger(solution) || solution < 0 || solution > challenge.max) return false;
  return sameHex(await sha256Hex(`${challenge.salt}${solution}`), challenge.challenge);
}

/** Desafío nuevo para el formulario; null si el servidor no tiene el secreto configurado. */
export async function newChallenge(): Promise<PowChallenge | null> {
  const secret = bookingSecret();
  return secret ? createPowChallenge(secret) : null;
}
