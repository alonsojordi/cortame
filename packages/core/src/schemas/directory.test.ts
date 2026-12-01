import { describe, expect, it } from "vitest";
import { parseCityFilter, parseSalonSearch, salonListedSchema } from "./directory";

describe("parseSalonSearch", () => {
  it.each([
    ["  barbería  toni ", "barbería toni"],
    ["Lleida", "Lleida"],
    ["ab", "ab"],
  ])("%j → %j", (input, expected) => {
    expect(parseSalonSearch(input)).toBe(expected);
  });

  it.each([[""], ["   "], ["a"], [" a "], ["x".repeat(61)], [undefined], [["toni"]], [42]])(
    "no busca con %j",
    (input) => {
      expect(parseSalonSearch(input)).toBeNull();
    },
  );
});

describe("salonListedSchema", () => {
  const salonId = "a1000000-0000-4000-8000-0000000000d1";

  it("convierte el valor del formulario en booleano", () => {
    expect(salonListedSchema.parse({ salonId, listed: "true" })).toEqual({ salonId, listed: true });
    expect(salonListedSchema.parse({ salonId, listed: "false" })).toEqual({
      salonId,
      listed: false,
    });
  });

  it("rechaza un salón que no es un uuid o un valor distinto", () => {
    expect(salonListedSchema.safeParse({ salonId: "toni", listed: "true" }).success).toBe(false);
    expect(salonListedSchema.safeParse({ salonId, listed: "on" }).success).toBe(false);
  });
});

describe("parseCityFilter", () => {
  it.each([
    ["Palma", "Palma"],
    ["  Port   de  Sóller ", "Port de Sóller"],
    ["X", "X"],
  ])("%j → %j", (input, expected) => {
    expect(parseCityFilter(input)).toBe(expected);
  });

  it.each([[""], ["   "], ["x".repeat(81)], [undefined], [["Palma"]], [42]])(
    "no filtra con %j",
    (input) => {
      expect(parseCityFilter(input)).toBeNull();
    },
  );
});
