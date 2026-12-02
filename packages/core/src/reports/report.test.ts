import { describe, expect, it } from "vitest";
import { Temporal } from "../time";
import {
  occupancyPercent,
  parseLapsedWeeks,
  parseReportPeriod,
  reportRange,
  salonReportSchema,
} from "./report";

const d = (s: string) => Temporal.PlainDate.from(s);

describe("reportRange", () => {
  it("la semana va de lunes a domingo", () => {
    // 2026-12-02 es miércoles
    expect(reportRange("semana", d("2026-12-02"))).toEqual({
      from: d("2026-11-30"),
      to: d("2026-12-06"),
    });
    // un domingo sigue siendo de su semana
    expect(reportRange("semana", d("2026-12-06")).from).toEqual(d("2026-11-30"));
    // un lunes empieza su semana
    expect(reportRange("semana", d("2026-11-30")).from).toEqual(d("2026-11-30"));
  });

  it("el mes es el mes natural, también febrero bisiesto", () => {
    expect(reportRange("mes", d("2028-02-10"))).toEqual({
      from: d("2028-02-01"),
      to: d("2028-02-29"),
    });
    expect(reportRange("mes", d("2026-12-31"))).toEqual({
      from: d("2026-12-01"),
      to: d("2026-12-31"),
    });
  });

  it("los últimos tres meses acaban hoy e incluyen el día de hoy", () => {
    expect(reportRange("trimestre", d("2026-12-02"))).toEqual({
      from: d("2026-09-03"),
      to: d("2026-12-02"),
    });
    // 31 de mayo menos tres meses cae en febrero, que se ajusta a su último día
    expect(reportRange("trimestre", d("2026-05-31")).from).toEqual(d("2026-03-01"));
  });
});

describe("parámetros de la URL", () => {
  it("un periodo desconocido vuelve a la semana", () => {
    expect(parseReportPeriod("mes")).toBe("mes");
    expect(parseReportPeriod("año")).toBe("semana");
    expect(parseReportPeriod(undefined)).toBe("semana");
  });
  it("solo se aceptan las semanas ofrecidas", () => {
    expect(parseLapsedWeeks("12")).toBe(12);
    expect(parseLapsedWeeks("7")).toBe(8);
    expect(parseLapsedWeeks("-1")).toBe(8);
    expect(parseLapsedWeeks(undefined)).toBe(8);
  });
});

describe("occupancyPercent", () => {
  it("redondea y nunca pasa de 100", () => {
    expect(occupancyPercent(120, 240)).toBe(50);
    expect(occupancyPercent(1, 3)).toBe(33);
    expect(occupancyPercent(300, 240)).toBe(100);
  });
  it("sin horas disponibles no hay porcentaje (no se inventa)", () => {
    expect(occupancyPercent(0, 0)).toBeNull();
    expect(occupancyPercent(30, 0)).toBeNull();
  });
});

describe("salonReportSchema", () => {
  it("acepta un salón sin datos", () => {
    const parsed = salonReportSchema.parse({
      occupancy: [],
      absences: { base: 0, no_show: 0, late_cancellations: 0, percent: null },
      services: [],
      lapsed_clients: [],
    });
    expect(parsed.absences.percent).toBeNull();
  });
  it("rechaza cifras negativas", () => {
    expect(
      salonReportSchema.safeParse({
        occupancy: [],
        absences: { base: -1, no_show: 0, late_cancellations: 0, percent: null },
        services: [],
        lapsed_clients: [],
      }).success,
    ).toBe(false);
  });
});
