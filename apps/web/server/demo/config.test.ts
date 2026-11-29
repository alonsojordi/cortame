import { describe, expect, it } from "vitest";
import { isDemoEnabled } from "./config";

const key = "sb_secret_0123456789abcdefghij";

describe("isDemoEnabled (ADR 0012)", () => {
  it("se enciende con el modo prueba y la clave secreta", () => {
    expect(isDemoEnabled({ CORTAME_TEST_MODE: "true", SUPABASE_SECRET_KEY: key })).toBe(true);
  });

  it("nunca en producción, aunque tenga las variables", () => {
    expect(
      isDemoEnabled({
        CORTAME_TEST_MODE: "true",
        VERCEL_ENV: "production",
        SUPABASE_SECRET_KEY: key,
      }),
    ).toBe(false);
  });

  it("apagada sin modo prueba o con otro valor", () => {
    expect(isDemoEnabled({ SUPABASE_SECRET_KEY: key })).toBe(false);
    expect(isDemoEnabled({ CORTAME_TEST_MODE: "TRUE", SUPABASE_SECRET_KEY: key })).toBe(false);
    expect(isDemoEnabled({ CORTAME_TEST_MODE: "1", SUPABASE_SECRET_KEY: key })).toBe(false);
  });

  it("apagada sin la clave secreta", () => {
    expect(isDemoEnabled({ CORTAME_TEST_MODE: "true" })).toBe(false);
    expect(isDemoEnabled({ CORTAME_TEST_MODE: "true", SUPABASE_SECRET_KEY: "corta" })).toBe(false);
  });
});
