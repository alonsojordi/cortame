import { manageTokenSchema } from "@cortame/core";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { hashManageToken, newManageToken } = await import("./token");

describe("token del enlace de gestión", () => {
  it("tiene 256 bits en base64url y cumple el esquema", () => {
    const { token } = newManageToken();
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
    expect(manageTokenSchema.safeParse(token).success).toBe(true);
  });

  it("guarda solo el SHA-256 en hexadecimal", () => {
    const { token, hash } = newManageToken();
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(hashManageToken(token));
    expect(hash).not.toContain(token);
  });

  it("no repite tokens", () => {
    const tokens = new Set(Array.from({ length: 100 }, () => newManageToken().token));
    expect(tokens.size).toBe(100);
  });

  it("da el SHA-256 conocido", () => {
    expect(hashManageToken("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});
