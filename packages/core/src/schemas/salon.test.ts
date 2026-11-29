import { describe, expect, it } from "vitest";
import { createSalonSchema, normalizePhone, slugify } from "./salon";

describe("slugify", () => {
  it.each([
    ["Barbería Toni", "barberia-toni"],
    ["Perruqueria L'Àngels", "perruqueria-l-angels"],
    ["  Peluquería  Ñandú & Co.  ", "peluqueria-nandu-co"],
    ["---", ""],
  ])("%s → %s", (input, expected) => {
    expect(slugify(input)).toBe(expected);
  });

  it("no supera 60 caracteres ni acaba en guion", () => {
    const slug = slugify(`${"a".repeat(59)} b`);
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(slug.endsWith("-")).toBe(false);
  });
});

describe("normalizePhone", () => {
  it.each([
    ["600 111 222", "+34600111222"],
    ["(93) 412.34.56", "+34934123456"],
    ["+34 600-111-222", "+34600111222"],
    ["0033 1 23 45 67 89", "+33123456789"],
  ])("%s → %s", (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each(["12345", "500111222", "+0123456789", "abc"])("rechaza %s", (input) => {
    expect(normalizePhone(input)).toBeNull();
  });
});

describe("createSalonSchema", () => {
  const valid = {
    name: "  Barbería Toni ",
    slug: "Barberia-Toni",
    timeZone: "Europe/Madrid",
    defaultLocale: "es",
    phone: "600 111 222",
    address: "",
  };

  it("normaliza nombre, slug, teléfono y campos vacíos", () => {
    expect(createSalonSchema.parse(valid)).toEqual({
      name: "Barbería Toni",
      slug: "barberia-toni",
      timeZone: "Europe/Madrid",
      defaultLocale: "es",
      phone: "+34600111222",
      address: null,
    });
  });

  it("teléfono y dirección son opcionales", () => {
    const rest = {
      name: valid.name,
      slug: valid.slug,
      timeZone: valid.timeZone,
      defaultLocale: "ca",
    };
    expect(createSalonSchema.parse(rest)).toMatchObject({ phone: null, address: null });
  });

  it.each([
    ["name", ""],
    ["slug", "a"],
    ["slug", "con espacios"],
    ["timeZone", "America/New_York"],
    ["defaultLocale", "fr"],
    ["phone", "123"],
    ["address", "x".repeat(201)],
  ])("rechaza %s = %j", (field, value) => {
    const result = createSalonSchema.safeParse({ ...valid, [field]: value });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]?.path[0]).toBe(field);
  });
});
