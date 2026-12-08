import { describe, expect, it } from "vitest";
import { formatNumber } from "./numbers";

describe("formatNumber (formato de números por idioma)", () => {
  it("usa la coma decimal en castellano y en catalán", () => {
    expect(formatNumber("es", 13.3)).toBe("13,3");
    expect(formatNumber("ca", 12.5)).toBe("12,5");
  });

  it("usa el punto decimal en inglés", () => {
    expect(formatNumber("en", 13.3)).toBe("13.3");
  });

  it("no añade decimales a los enteros y redondea a uno por defecto", () => {
    expect(formatNumber("es", 40)).toBe("40");
    expect(formatNumber("es", 12.46)).toBe("12,5");
  });

  it("permite elegir cuántos decimales", () => {
    expect(formatNumber("es", 12.456, { maximumFractionDigits: 2 })).toBe("12,46");
  });

  it("separa los miles según el idioma", () => {
    expect(formatNumber("de", 1234.5)).toBe("1.234,5");
    expect(formatNumber("en", 1234.5)).toBe("1,234.5");
  });

  it("escribe cifras 0-9 también en árabe", () => {
    expect(formatNumber("ar", 13.3)).toMatch(/^[0-9٫.,]+$/u);
    expect(formatNumber("ar", 13.3)).toMatch(/^13/);
  });
});
