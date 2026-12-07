import { describe, expect, it } from "vitest";
import { activeMinutes, type ServicePhase } from "./service";
import {
  EXTRA_MINUTES_OPTIONS,
  phasesForStaff,
  staffColorSchema,
  staffInviteSchema,
  staffSchema,
} from "./staff";

const tinte: ServicePhase[] = [
  { kind: "active", durationMinutes: 20 },
  { kind: "processing", durationMinutes: 30 },
  { kind: "active", durationMinutes: 15 },
];

describe("phasesForStaff", () => {
  it("sin ajuste devuelve las mismas fases sin modificar el original", () => {
    const result = phasesForStaff(tinte, 0);
    expect(result).toEqual(tinte);
    expect(result).not.toBe(tinte);
  });

  it("suma los minutos a la primera fase activa y no toca la exposición", () => {
    const result = phasesForStaff(tinte, 10);
    expect(result.map((p) => p.durationMinutes)).toEqual([30, 30, 15]);
    expect(tinte[0]?.durationMinutes).toBe(20);
  });

  it("resta de las fases activas sin bajar ninguna de 5 minutos", () => {
    expect(phasesForStaff(tinte, -20).map((p) => p.durationMinutes)).toEqual([5, 30, 10]);
    // No se puede bajar de 5 + 5 minutos activos.
    expect(activeMinutes(phasesForStaff(tinte, -60))).toBe(10);
  });

  it("la exposición nunca cambia", () => {
    for (const extra of EXTRA_MINUTES_OPTIONS) {
      expect(phasesForStaff(tinte, extra)[1]).toEqual({ kind: "processing", durationMinutes: 30 });
    }
  });
});

describe("staffSchema", () => {
  const id = "a5000000-0000-4000-8000-0000000000a1";

  it("acepta un profesional con sus servicios", () => {
    const parsed = staffSchema.parse({
      name: " Toni ",
      active: true,
      services: [{ serviceId: id, extraMinutes: "-10" }],
    });
    expect(parsed).toEqual({
      name: "Toni",
      active: true,
      services: [{ serviceId: id, extraMinutes: -10 }],
    });
  });

  it("rechaza nombre vacío, minutos fuera de rango o sueltos y servicios repetidos", () => {
    expect(staffSchema.safeParse({ name: " ", active: true, services: [] }).success).toBe(false);
    for (const extraMinutes of [7, -65, 125]) {
      expect(
        staffSchema.safeParse({
          name: "Toni",
          active: true,
          services: [{ serviceId: id, extraMinutes }],
        }).success,
      ).toBe(false);
    }
    expect(
      staffSchema.safeParse({
        name: "Toni",
        active: true,
        services: [
          { serviceId: id, extraMinutes: 0 },
          { serviceId: id, extraMinutes: 5 },
        ],
      }).success,
    ).toBe(false);
  });

  it("ofrece los ajustes de 5 en 5 entre -60 y +120", () => {
    expect(EXTRA_MINUTES_OPTIONS[0]).toBe(-60);
    expect(EXTRA_MINUTES_OPTIONS.at(-1)).toBe(120);
    expect(EXTRA_MINUTES_OPTIONS).toContain(0);
  });
});

describe("staffInviteSchema", () => {
  const ids = {
    salonId: "a1000000-0000-4000-8000-0000000000e1",
    staffId: "a7000000-0000-4000-8000-0000000000e1",
  };

  it("normaliza el email", () => {
    expect(staffInviteSchema.parse({ ...ids, email: " Marta@Ejemplo.ES " }).email).toBe(
      "marta@ejemplo.es",
    );
  });

  it("rechaza un email o unos ids no válidos", () => {
    expect(staffInviteSchema.safeParse({ ...ids, email: "marta" }).success).toBe(false);
    expect(staffInviteSchema.safeParse({ ...ids, staffId: "1", email: "m@e.es" }).success).toBe(
      false,
    );
  });
});

describe("staffColorSchema", () => {
  it("acepta de 0 a 5, también como texto de un formulario", () => {
    expect(staffColorSchema.parse("0")).toBe(0);
    expect(staffColorSchema.parse("5")).toBe(5);
    expect(staffColorSchema.parse(3)).toBe(3);
  });
  it("rechaza lo que no es de la paleta", () => {
    for (const bad of ["6", "-1", "1.5", "azul", "", null]) {
      expect(staffColorSchema.safeParse(bad).success, String(bad)).toBe(false);
    }
  });
});
