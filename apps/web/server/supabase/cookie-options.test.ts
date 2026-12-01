import { describe, expect, it } from "vitest";
import { asSessionCookie } from "./cookie-options";

describe("asSessionCookie", () => {
  it("quita la caducidad: la cookie dura lo que el navegador abierto", () => {
    expect(asSessionCookie({ path: "/", sameSite: "lax", maxAge: 400 * 24 * 60 * 60 })).toEqual({
      path: "/",
      sameSite: "lax",
    });
    expect(asSessionCookie({ path: "/", expires: new Date("2030-01-01") })).toEqual({
      path: "/",
    });
  });

  it("deja las órdenes de borrado, para poder cerrar la sesión", () => {
    expect(asSessionCookie({ path: "/", maxAge: 0 })).toEqual({ path: "/", maxAge: 0 });
  });

  it("sin opciones no inventa ninguna", () => {
    expect(asSessionCookie(undefined)).toBeUndefined();
  });
});
