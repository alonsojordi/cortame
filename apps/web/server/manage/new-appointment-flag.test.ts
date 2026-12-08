import { describe, expect, it } from "vitest";
import { isManagePagePath, parseNewAppointmentFlag } from "./new-appointment-flag";

const TOKEN = "A".repeat(43);

describe("aviso de cita recién reservada (ADR 0044)", () => {
  it("solo acepta los dos valores conocidos", () => {
    expect(parseNewAppointmentFlag("con-email")).toBe("con-email");
    expect(parseNewAppointmentFlag("sin-email")).toBe("sin-email");
    expect(parseNewAppointmentFlag("1")).toBeNull();
    expect(parseNewAppointmentFlag("")).toBeNull();
    expect(parseNewAppointmentFlag(undefined)).toBeNull();
  });

  it("reconoce la página de la cita con y sin idioma, y nada más", () => {
    expect(isManagePagePath(`/cita/${TOKEN}`)).toBe(true);
    expect(isManagePagePath(`/ca/cita/${TOKEN}`)).toBe(true);
    expect(isManagePagePath(`/cita/${TOKEN}/cambiar`)).toBe(false);
    expect(isManagePagePath(`/cita/corto`)).toBe(false);
    expect(isManagePagePath(`/panel/cita/${TOKEN}`)).toBe(false);
  });
});
