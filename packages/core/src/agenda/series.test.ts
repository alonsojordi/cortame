import { describe, expect, it } from "vitest";
import { Temporal } from "../time";
import { seriesOccurrences, seriesRuleSchema } from "./series";

const MADRID = "Europe/Madrid";
const at = (s: string) => Temporal.Instant.from(s);
const local = (i: Temporal.Instant) =>
  i.toZonedDateTimeISO(MADRID).toPlainDateTime().toString({ smallestUnit: "minute" });

describe("seriesOccurrences", () => {
  it("cada semana, un número de veces", () => {
    const result = seriesOccurrences({
      first: at("2026-01-12T09:00:00Z"),
      timeZone: MADRID,
      everyWeeks: 1,
      count: 3,
    });
    expect(result.map(String)).toEqual([
      "2026-01-12T09:00:00Z",
      "2026-01-19T09:00:00Z",
      "2026-01-26T09:00:00Z",
    ]);
  });

  it("cada N semanas hasta una fecha (inclusive)", () => {
    const result = seriesOccurrences({
      first: at("2026-01-12T09:00:00Z"),
      timeZone: MADRID,
      everyWeeks: 2,
      until: "2026-02-09",
    });
    expect(result.map((i) => local(i))).toEqual([
      "2026-01-12T10:00",
      "2026-01-26T10:00",
      "2026-02-09T10:00",
    ]);
  });

  it("termina con lo que llegue antes: el número de veces o la fecha", () => {
    const byCount = seriesOccurrences({
      first: at("2026-01-12T09:00:00Z"),
      timeZone: MADRID,
      everyWeeks: 1,
      count: 2,
      until: "2026-12-31",
    });
    const byDate = seriesOccurrences({
      first: at("2026-01-12T09:00:00Z"),
      timeZone: MADRID,
      everyWeeks: 1,
      count: 10,
      until: "2026-01-19",
    });
    expect(byCount).toHaveLength(2);
    expect(byDate).toHaveLength(2);
  });

  it("con el cambio de hora de primavera la hora local no se mueve (en UTC sí)", () => {
    // El cambio a horario de verano en España es el domingo 29 de marzo de 2026.
    const result = seriesOccurrences({
      first: at("2026-03-21T09:00:00Z"), // sábado 10:00 en Madrid (CET, UTC+1)
      timeZone: MADRID,
      everyWeeks: 1,
      count: 3,
    });
    expect(result.map((i) => local(i))).toEqual([
      "2026-03-21T10:00",
      "2026-03-28T10:00",
      "2026-04-04T10:00",
    ]);
    expect(result.map(String)).toEqual([
      "2026-03-21T09:00:00Z",
      "2026-03-28T09:00:00Z",
      "2026-04-04T08:00:00Z",
    ]);
  });

  it("con el cambio de hora de otoño tampoco", () => {
    // El cambio a horario de invierno es el domingo 25 de octubre de 2026.
    const result = seriesOccurrences({
      first: at("2026-10-17T08:00:00Z"), // sábado 10:00 en Madrid (CEST, UTC+2)
      timeZone: MADRID,
      everyWeeks: 2,
      count: 3,
    });
    expect(result.map((i) => local(i))).toEqual([
      "2026-10-17T10:00",
      "2026-10-31T10:00",
      "2026-11-14T10:00",
    ]);
    expect(result.map(String)).toEqual([
      "2026-10-17T08:00:00Z",
      "2026-10-31T09:00:00Z",
      "2026-11-14T09:00:00Z",
    ]);
  });

  it("nunca pasa de 52 citas", () => {
    expect(
      seriesOccurrences({
        first: at("2026-01-12T09:00:00Z"),
        timeZone: MADRID,
        everyWeeks: 1,
        count: 99,
      }),
    ).toHaveLength(52);
  });
});

describe("seriesRuleSchema", () => {
  it("acepta intervalo y número de veces, o fecha", () => {
    expect(seriesRuleSchema.parse({ everyWeeks: "2", count: "6", until: "" })).toEqual({
      everyWeeks: 2,
      count: 6,
      until: undefined,
    });
    expect(seriesRuleSchema.parse({ everyWeeks: "4", count: "", until: "2027-01-31" })).toEqual({
      everyWeeks: 4,
      count: undefined,
      until: "2027-01-31",
    });
  });

  it.each([
    ["sin fin", { everyWeeks: "1", count: "", until: "" }],
    ["un intervalo que no se ofrece", { everyWeeks: "5", count: "4", until: "" }],
    ["menos de dos citas", { everyWeeks: "1", count: "1", until: "" }],
    ["más de 52", { everyWeeks: "1", count: "53", until: "" }],
    ["una fecha mal escrita", { everyWeeks: "1", count: "", until: "2027-13-40" }],
  ])("rechaza %s", (_, input) => {
    expect(seriesRuleSchema.safeParse(input).success).toBe(false);
  });
});
