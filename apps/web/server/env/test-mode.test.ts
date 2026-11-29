import { describe, expect, it } from "vitest";
import { isTestMode } from "./test-mode";

describe("modo prueba (ADR 0010)", () => {
  it('se enciende con CORTAME_TEST_MODE="true" fuera de producción', () => {
    expect(isTestMode({ CORTAME_TEST_MODE: "true", VERCEL_ENV: "preview" })).toBe(true);
    expect(isTestMode({ CORTAME_TEST_MODE: "true" })).toBe(true);
  });

  it("nunca se enciende en producción", () => {
    expect(isTestMode({ CORTAME_TEST_MODE: "true", VERCEL_ENV: "production" })).toBe(false);
  });

  it('está apagado por defecto y solo acepta exactamente "true"', () => {
    expect(isTestMode({})).toBe(false);
    for (const value of ["1", "TRUE", "yes", " true", "true ", "", "false"]) {
      expect(isTestMode({ CORTAME_TEST_MODE: value, VERCEL_ENV: "preview" })).toBe(false);
    }
  });
});
