import { describe, expect, it } from "vitest";
import { formatPhone, isMobilePhone, whatsappUrl } from "./phone";

describe("formatPhone", () => {
  it("separa los móviles y fijos de España", () => {
    expect(formatPhone("+34600123456")).toBe("600 12 34 56");
    expect(formatPhone("+34971123456")).toBe("971 12 34 56");
  });
  it("deja igual los números de otros países", () => {
    expect(formatPhone("+447911123456")).toBe("+447911123456");
  });
});

describe("isMobilePhone", () => {
  it("reconoce los móviles españoles", () => {
    expect(isMobilePhone("+34600123456")).toBe(true);
    expect(isMobilePhone("+34712345678")).toBe(true);
    expect(isMobilePhone("+34745678901")).toBe(true);
  });
  it("descarta fijos, servicios 70x y otros países", () => {
    expect(isMobilePhone("+34971123456")).toBe(false);
    expect(isMobilePhone("+34701234567")).toBe(false);
    expect(isMobilePhone("+34751234567")).toBe(false);
    expect(isMobilePhone("+447911123456")).toBe(false);
    expect(isMobilePhone("600123456")).toBe(false);
  });
});

describe("whatsappUrl", () => {
  it("construye wa.me sin el +", () => {
    expect(whatsappUrl("+34600123456")).toBe("https://wa.me/34600123456");
  });
  it("devuelve null si no es móvil", () => {
    expect(whatsappUrl("+34971123456")).toBeNull();
  });
});
