import { describe, expect, it } from "vitest";
import {
  REMEMBER_MAX_AGE,
  REMEMBER_PENDING,
  REMEMBER_PENDING_MAX_AGE,
  asSessionCookie,
  authCookieOptions,
  rememberCookieOptions,
  rememberPending,
  wantsRemember,
} from "./cookie-options";

const persistent = { path: "/", sameSite: "lax", maxAge: 400 * 24 * 60 * 60 };

describe("asSessionCookie", () => {
  it("quita la caducidad: la cookie dura lo que el navegador abierto", () => {
    expect(asSessionCookie(persistent)).toEqual({ path: "/", sameSite: "lax" });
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

describe("Recordarme en este dispositivo", () => {
  it("sin la casilla, la sesión se borra al cerrar el navegador", () => {
    expect(authCookieOptions(persistent, false)).toEqual({ path: "/", sameSite: "lax" });
  });

  it("con la casilla, la sesión dura 400 días", () => {
    expect(authCookieOptions(persistent, true)).toEqual(persistent);
  });

  it("solo cuenta el valor exacto de la cookie", () => {
    expect(wantsRemember("1")).toBe(true);
    for (const value of [undefined, "", "0", "true", "11"])
      expect(wantsRemember(value)).toBe(false);
  });

  it("la cookie de la preferencia no se lee desde JavaScript y dura lo mismo", () => {
    expect(rememberCookieOptions(true)).toEqual({
      path: "/",
      sameSite: "lax",
      httpOnly: true,
      secure: true,
      maxAge: REMEMBER_MAX_AGE,
    });
  });
});

describe("rememberPending", () => {
  it("solo vale si la casilla se marcó en este navegador al pedir el enlace", () => {
    expect(rememberPending(REMEMBER_PENDING)).toBe(true);
    expect(rememberPending("1")).toBe(false);
    expect(rememberPending(undefined)).toBe(false);
    expect(rememberPending("")).toBe(false);
  });

  it("mientras espera el enlace dura poco, y no hace persistente la sesión", () => {
    expect(rememberCookieOptions(true, REMEMBER_PENDING_MAX_AGE).maxAge).toBe(15 * 60);
    expect(wantsRemember(REMEMBER_PENDING)).toBe(false);
  });
});
