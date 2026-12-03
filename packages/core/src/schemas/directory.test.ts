import { describe, expect, it } from "vitest";
import {
  buildSuggestions,
  parseCityFilter,
  parseSalonSearch,
  salonListedSchema,
  SUGGESTIONS_MAX,
} from "./directory";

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

describe("buildSuggestions", () => {
  const cities = [
    { city: "Lleida", salons: 3 },
    { city: "Tàrrega", salons: 1 },
    { city: "Palma", salons: 5 },
    { city: "Sant Llorenç", salons: 2 },
  ];
  const salons = [
    { slug: "toni", name: "Barbería Toni", city: "Lleida" },
    { slug: "marta", name: "Marta Estilistas", city: null },
  ];

  it("no sugiere nada con menos de 2 letras", () => {
    expect(buildSuggestions("l", cities, salons)).toEqual([]);
    expect(buildSuggestions("  ", cities, salons)).toEqual([]);
  });

  it("encuentra poblaciones sin tildes ni mayúsculas, antes que las peluquerías", () => {
    expect(buildSuggestions("TARR", cities, [])).toEqual([
      { kind: "city", city: "Tàrrega", salons: 1 },
    ]);
    const result = buildSuggestions("ll", cities, salons);
    expect(result[0]).toEqual({ kind: "city", city: "Lleida", salons: 3 });
    expect(result.map((s) => s.kind)).toEqual(["city", "city", "salon", "salon"]);
  });

  it("pone antes las poblaciones que empiezan por lo escrito", () => {
    const result = buildSuggestions("ll", cities, []);
    expect(result.map((s) => (s.kind === "city" ? s.city : ""))).toEqual([
      "Lleida",
      "Sant Llorenç",
    ]);
  });

  it("limita el total y las poblaciones", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ city: `Villa ${i}`, salons: i }));
    const lots = Array.from({ length: 10 }, (_, i) => ({
      slug: `s${i}`,
      name: `Villa salón ${i}`,
      city: null,
    }));
    const result = buildSuggestions("villa", many, lots);
    expect(result).toHaveLength(SUGGESTIONS_MAX);
    expect(result.filter((s) => s.kind === "city")).toHaveLength(3);
  });
});
