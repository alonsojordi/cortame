import { describe, expect, it } from "vitest";
import { authNextSchema, passwordSchema, passwordSignInSchema, passwordSignUpSchema } from "./auth";

describe("passwordSchema", () => {
  it.each(["corte2026", "Peluqueria1", "ñandú 2 tijeras", "a1234567"])("acepta %j", (value) => {
    expect(passwordSchema.safeParse(value).success).toBe(true);
  });

  it.each([
    ["corta", "demasiado corta"],
    ["12345678", "sin letras"],
    ["peluqueria", "sin cifras"],
    ["ñññññññ1", "sin letras a-z (Supabase solo cuenta esas)"],
    [`a1${"x".repeat(71)}`, "más de 72 bytes"],
    [`a1${"ñ".repeat(36)}`, "más de 72 bytes con letras de dos bytes"],
  ])("rechaza %j (%s)", (value) => {
    expect(passwordSchema.safeParse(value).success).toBe(false);
  });
});

describe("passwordSignInSchema", () => {
  it("normaliza el email y no exige fuerza a la contraseña", () => {
    expect(passwordSignInSchema.parse({ email: " Ana@Ejemplo.ES ", password: "x" })).toEqual({
      email: "ana@ejemplo.es",
      password: "x",
    });
  });

  it("rechaza una contraseña vacía", () => {
    expect(passwordSignInSchema.safeParse({ email: "a@b.es", password: "" }).success).toBe(false);
  });
});

describe("passwordSignUpSchema", () => {
  it("exige una contraseña fuerte", () => {
    expect(passwordSignUpSchema.safeParse({ email: "a@b.es", password: "corte" }).success).toBe(
      false,
    );
    expect(passwordSignUpSchema.safeParse({ email: "a@b.es", password: "corte2026" }).success).toBe(
      true,
    );
  });
});

describe("authNextSchema", () => {
  it("solo admite destinos conocidos", () => {
    expect(authNextSchema.safeParse("contrasena").success).toBe(true);
    expect(authNextSchema.safeParse("//malo.example").success).toBe(false);
  });
});
