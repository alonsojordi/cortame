import { describe, expect, it } from "vitest";
import { saltExpiry, sha256Hex, solveChallenge } from "./proof-of-work";

describe("prueba de trabajo", () => {
  it("encuentra el número secreto del desafío", async () => {
    const salt = `${"a".repeat(32)}.1999999999`;
    const challenge = await sha256Hex(`${salt}1234`);
    expect(await solveChallenge({ salt, challenge, max: 5000 })).toBe(1234);
  });

  it("devuelve null si el número no está en el rango", async () => {
    const salt = `${"b".repeat(32)}.1999999999`;
    const challenge = await sha256Hex(`${salt}90`);
    expect(await solveChallenge({ salt, challenge, max: 50 })).toBeNull();
  });

  it("lee la caducidad del salt y rechaza los mal formados", () => {
    expect(saltExpiry(`${"c".repeat(32)}.1999999999`)).toBe(1999999999);
    expect(saltExpiry("corto.1999999999")).toBeNull();
    expect(saltExpiry(`${"c".repeat(32)}`)).toBeNull();
  });
});
