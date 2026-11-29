import { describe, expect, it } from "vitest";
import { DEFAULT_TEST_LOGIN_EMAIL, testLoginConfig } from "./test-login-config";

const secret = "sb_secret_0123456789abcdefghij";

describe("acceso de prueba sin correo (ADR 0005)", () => {
  it("se activa en una preview con la variable y la clave secreta", () => {
    expect(
      testLoginConfig({
        TEST_LOGIN_ENABLED: "true",
        VERCEL_ENV: "preview",
        SUPABASE_SECRET_KEY: secret,
      }),
    ).toEqual({ email: DEFAULT_TEST_LOGIN_EMAIL, secretKey: secret });
  });

  it("nunca se activa en producción, aunque tenga la variable y la clave", () => {
    expect(
      testLoginConfig({
        TEST_LOGIN_ENABLED: "true",
        VERCEL_ENV: "production",
        SUPABASE_SECRET_KEY: secret,
      }),
    ).toBeNull();
  });

  it('está apagado por defecto y solo acepta exactamente "true"', () => {
    expect(testLoginConfig({ SUPABASE_SECRET_KEY: secret })).toBeNull();
    for (const value of ["1", "TRUE", "yes", " true", ""]) {
      expect(
        testLoginConfig({ TEST_LOGIN_ENABLED: value, SUPABASE_SECRET_KEY: secret }),
      ).toBeNull();
    }
  });

  it("sin clave secreta válida no se activa", () => {
    expect(testLoginConfig({ TEST_LOGIN_ENABLED: "true" })).toBeNull();
    expect(
      testLoginConfig({ TEST_LOGIN_ENABLED: "true", SUPABASE_SECRET_KEY: "corta" }),
    ).toBeNull();
  });

  it("usa el correo de prueba configurado y rechaza uno no válido", () => {
    expect(
      testLoginConfig({
        TEST_LOGIN_ENABLED: "true",
        SUPABASE_SECRET_KEY: secret,
        TEST_LOGIN_EMAIL: "otra@example.com",
      })?.email,
    ).toBe("otra@example.com");
    expect(
      testLoginConfig({
        TEST_LOGIN_ENABLED: "true",
        SUPABASE_SECRET_KEY: secret,
        TEST_LOGIN_EMAIL: "no-es-un-correo",
      }),
    ).toBeNull();
  });
});
