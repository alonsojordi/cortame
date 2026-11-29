import { describe, expect, it } from "vitest";
import {
  activeMinutes,
  formatEurosInput,
  parseEuros,
  serviceSchema,
  servicePhasesSchema,
  totalMinutes,
} from "./service";

const tinte = [
  { kind: "active", durationMinutes: 20 },
  { kind: "processing", durationMinutes: 30 },
  { kind: "active", durationMinutes: 15 },
] as const;

describe("parseEuros / formatEurosInput", () => {
  it.each([
    ["12", 1200],
    ["12,5", 1250],
    ["12,50", 1250],
    ["12.05", 1205],
    [" 15 € ", 1500],
    ["", null],
  ])("%j → %j", (input, expected) => {
    expect(parseEuros(input)).toBe(expected);
  });

  it.each(["12,505", "-3", "doce", "1.000,00"])("%j no es un precio", (input) => {
    expect(parseEuros(input)).toBeNaN();
  });

  it("ida y vuelta", () => {
    for (const cents of [0, 5, 1200, 1250, 99999]) {
      expect(parseEuros(formatEurosInput(cents))).toBe(cents);
    }
    expect(formatEurosInput(null)).toBe("");
  });
});

describe("servicePhasesSchema", () => {
  it("acepta un servicio simple y uno por fases", () => {
    expect(servicePhasesSchema.safeParse([{ kind: "active", durationMinutes: 30 }]).success).toBe(
      true,
    );
    expect(servicePhasesSchema.safeParse(tinte).success).toBe(true);
  });

  it.each([
    ["vacío", []],
    [
      "empieza en exposición",
      [
        { kind: "processing", durationMinutes: 10 },
        { kind: "active", durationMinutes: 10 },
      ],
    ],
    [
      "acaba en exposición",
      [
        { kind: "active", durationMinutes: 10 },
        { kind: "processing", durationMinutes: 10 },
      ],
    ],
    [
      "dos exposiciones seguidas",
      [
        { kind: "active", durationMinutes: 10 },
        { kind: "processing", durationMinutes: 10 },
        { kind: "processing", durationMinutes: 10 },
        { kind: "active", durationMinutes: 10 },
      ],
    ],
    ["duración que no es múltiplo de 5", [{ kind: "active", durationMinutes: 12 }]],
    ["más de 8 horas", [{ kind: "active", durationMinutes: 485 }]],
  ])("rechaza: %s", (_name, phases) => {
    expect(servicePhasesSchema.safeParse(phases).success).toBe(false);
  });
});

describe("duraciones", () => {
  it("la exposición no ocupa al profesional, pero sí cuenta en la duración total", () => {
    expect(activeMinutes(tinte)).toBe(35);
    expect(totalMinutes(tinte, 10)).toBe(75);
  });
});

describe("serviceSchema", () => {
  const base = {
    name: " Corte ",
    category: "",
    price: "15",
    priceFrom: false,
    bufferMinutes: "5",
    onlineBookable: true,
    active: true,
    phases: [{ kind: "active", durationMinutes: "30" }],
  };

  it("normaliza y convierte", () => {
    expect(serviceSchema.parse(base)).toMatchObject({
      name: "Corte",
      category: null,
      price: 1500,
      bufferMinutes: 5,
      phases: [{ kind: "active", durationMinutes: 30 }],
    });
  });

  it("precio vacío es «sin precio publicado»", () => {
    expect(serviceSchema.parse({ ...base, price: "" }).price).toBeNull();
  });

  it("«desde» necesita precio y el precio debe ser legible", () => {
    expect(serviceSchema.safeParse({ ...base, price: "", priceFrom: true }).success).toBe(false);
    expect(serviceSchema.safeParse({ ...base, price: "quince" }).success).toBe(false);
  });

  it("margen de 0 a 120 minutos en pasos de 5", () => {
    expect(serviceSchema.safeParse({ ...base, bufferMinutes: "7" }).success).toBe(false);
    expect(serviceSchema.safeParse({ ...base, bufferMinutes: "125" }).success).toBe(false);
  });
});
