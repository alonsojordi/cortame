import { describe, expect, it } from "vitest";
import { isPlatformAdmin, parseAdminEmails } from "./config";

describe("administración de la plataforma (ADR 0006)", () => {
  it("lee varios correos, sin espacios ni mayúsculas, e ignora los no válidos", () => {
    expect([...parseAdminEmails(" Ana@Example.com , no-es-correo,,beto@example.com ")]).toEqual([
      "ana@example.com",
      "beto@example.com",
    ]);
  });

  it("sin la variable no hay nadie administrador", () => {
    expect(isPlatformAdmin("ana@example.com", undefined)).toBe(false);
    expect(isPlatformAdmin("ana@example.com", "")).toBe(false);
  });

  it("compara el correo exacto, sin distinguir mayúsculas", () => {
    expect(isPlatformAdmin("ANA@example.com", "ana@example.com")).toBe(true);
    expect(isPlatformAdmin("ana@example.com.evil", "ana@example.com")).toBe(false);
    expect(isPlatformAdmin("x-ana@example.com", "ana@example.com")).toBe(false);
  });

  it("sin correo en la sesión no es administrador", () => {
    expect(isPlatformAdmin(undefined, "ana@example.com")).toBe(false);
    expect(isPlatformAdmin(42, "ana@example.com")).toBe(false);
  });
});
