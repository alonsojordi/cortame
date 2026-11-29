import "server-only";
import { createHash, randomBytes } from "node:crypto";

/**
 * Token del enlace para gestionar la cita sin cuenta (RF-35). 256 bits aleatorios; en la
 * base de datos solo se guarda su SHA-256, así que ni quien lea la base de datos puede
 * rehacer el enlace (CLAUDE.md, seguridad).
 */
export function newManageToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashManageToken(token) };
}

export function hashManageToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
