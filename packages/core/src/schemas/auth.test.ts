import { describe, expect, it } from "vitest";
import {
  emailSchema,
  magicLinkRequestSchema,
  membershipRoleSchema,
  rememberDeviceSchema,
  totpCodeSchema,
  safeNextPathSchema,
  slugSchema,
} from "./auth";

describe("emailSchema", () => {
  it("normaliza espacios y mayúsculas", () => {
    expect(emailSchema.parse("  Toni@Ejemplo.ES ")).toBe("toni@ejemplo.es");
  });
  it("rechaza emails mal formados", () => {
    for (const valor of ["", "toni", "toni@", "@ejemplo.es", "a b@c.es"]) {
      expect(emailSchema.safeParse(valor).success).toBe(false);
    }
  });
  it("rechaza emails de más de 254 caracteres", () => {
    expect(emailSchema.safeParse(`${"a".repeat(250)}@x.es`).success).toBe(false);
  });
});

describe("magicLinkRequestSchema", () => {
  it("exige email y locale", () => {
    expect(magicLinkRequestSchema.safeParse({ email: "a@b.es" }).success).toBe(false);
    expect(magicLinkRequestSchema.parse({ email: "a@b.es", locale: "ca" })).toEqual({
      email: "a@b.es",
      locale: "ca",
    });
  });
});

describe("slugSchema", () => {
  it("acepta slugs válidos", () => {
    expect(slugSchema.safeParse("barberia-toni").success).toBe(true);
  });
  it("rechaza mayúsculas, espacios y guiones en los extremos", () => {
    for (const valor of ["Barberia", "barberia toni", "-toni", "toni-", "ab", "a--b"]) {
      expect(slugSchema.safeParse(valor).success).toBe(false);
    }
  });
});

describe("membershipRoleSchema", () => {
  it("solo admite los tres roles", () => {
    expect(membershipRoleSchema.safeParse("owner").success).toBe(true);
    expect(membershipRoleSchema.safeParse("admin").success).toBe(false);
  });
});

describe("safeNextPathSchema", () => {
  it("acepta rutas internas", () => {
    expect(safeNextPathSchema.safeParse("/panel").success).toBe(true);
    expect(safeNextPathSchema.safeParse("/ca/panel?x=1").success).toBe(true);
  });
  it("rechaza redirecciones abiertas", () => {
    for (const valor of ["https://malo.com", "//malo.com", "/\\malo.com", "panel", "/ a"]) {
      expect(safeNextPathSchema.safeParse(valor).success).toBe(false);
    }
  });
});

describe("totpCodeSchema", () => {
  it("acepta 6 cifras, con o sin espacios", () => {
    expect(totpCodeSchema.parse("123456")).toBe("123456");
    expect(totpCodeSchema.parse(" 123 456 ")).toBe("123456");
  });

  it.each(["12345", "1234567", "abcdef", ""])("rechaza %j", (value) => {
    expect(totpCodeSchema.safeParse(value).success).toBe(false);
  });
});

describe("rememberDeviceSchema", () => {
  it("solo vale la casilla marcada", () => {
    expect(rememberDeviceSchema.safeParse("on").success).toBe(true);
    expect(rememberDeviceSchema.safeParse(null).success).toBe(false);
    expect(rememberDeviceSchema.safeParse("1").success).toBe(false);
  });
});
