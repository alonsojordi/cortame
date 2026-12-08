import { describe, expect, it } from "vitest";
import { parseNewAppointmentFlag } from "./new-appointment-flag";

describe("aviso de cita recién reservada (ADR 0044)", () => {
  it("solo acepta los dos valores conocidos", () => {
    expect(parseNewAppointmentFlag("con-email")).toBe("con-email");
    expect(parseNewAppointmentFlag("sin-email")).toBe("sin-email");
    expect(parseNewAppointmentFlag("1")).toBeNull();
    expect(parseNewAppointmentFlag("")).toBeNull();
    expect(parseNewAppointmentFlag(undefined)).toBeNull();
  });
});
