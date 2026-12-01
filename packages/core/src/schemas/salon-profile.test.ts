import { describe, expect, it } from "vitest";
import {
  imageAltSchema,
  parseBookingOrigin,
  parseInstagram,
  salonProfileSchema,
} from "./salon-profile";

describe("parseBookingOrigin", () => {
  it("sin valor es directo", () => {
    expect(parseBookingOrigin(undefined)).toBe("direct");
    expect(parseBookingOrigin("  ")).toBe("direct");
  });
  it("reconoce los orígenes de la lista, sin importar mayúsculas", () => {
    expect(parseBookingOrigin("Instagram")).toBe("instagram");
    expect(parseBookingOrigin("cartel")).toBe("poster");
  });
  it("lo desconocido cuenta como otro y nunca se guarda tal cual", () => {
    expect(parseBookingOrigin("juan@correo.com")).toBe("other");
    expect(parseBookingOrigin("x".repeat(500))).toBe("other");
  });
});

describe("parseInstagram", () => {
  it("acepta usuario, @usuario y enlace", () => {
    expect(parseInstagram("barberia_toni")).toBe("barberia_toni");
    expect(parseInstagram("@barberia.toni")).toBe("barberia.toni");
    expect(parseInstagram("https://www.instagram.com/barberia_toni/?hl=es")).toBe("barberia_toni");
  });
  it("vacío quita el enlace", () => {
    expect(parseInstagram("  ")).toBeNull();
  });
  it("rechaza lo que no es un usuario", () => {
    expect(parseInstagram("hola que tal")).toBeUndefined();
    expect(parseInstagram("https://evil.example/x")).toBeUndefined();
    expect(parseInstagram("a".repeat(31))).toBeUndefined();
    expect(parseInstagram(5)).toBeUndefined();
  });
});

describe("imageAltSchema y salonProfileSchema", () => {
  it("el texto alternativo es obligatorio", () => {
    expect(imageAltSchema.safeParse("   ").success).toBe(false);
    expect(imageAltSchema.parse("  Fachada   del salón ")).toBe("Fachada del salón");
  });
  it("valida el perfil", () => {
    const id = "aaaa1111-0000-4000-8000-000000000001";
    const ok = salonProfileSchema.safeParse({
      salonId: id,
      instagram: "@toni",
      cancellationPolicy: " Avisa con 24 h ",
    });
    expect(ok.success && ok.data.instagram).toBe("toni");
    expect(ok.success && ok.data.cancellationPolicy).toBe("Avisa con 24 h");
    expect(
      salonProfileSchema.safeParse({ salonId: id, instagram: "no valido!", cancellationPolicy: "" })
        .success,
    ).toBe(false);
    expect(
      salonProfileSchema.safeParse({
        salonId: id,
        instagram: "",
        cancellationPolicy: "x".repeat(501),
      }).success,
    ).toBe(false);
  });
});
