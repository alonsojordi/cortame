import { describe, expect, it } from "vitest";
import { lastSalonFromPath, salonsLastUsedFirst } from "./last-salon";

const ID = "3f2b8c1e-5a4d-4c7e-9b1a-0d2e6f8a7b6c";

describe("lastSalonFromPath", () => {
  it("lee el salón con y sin idioma", () => {
    expect(lastSalonFromPath(`/panel/salones/${ID}`)).toBe(ID);
    expect(lastSalonFromPath(`/ca/panel/salones/${ID}/agenda`)).toBe(ID);
  });
  it("ignora otras rutas y ids que no son uuid", () => {
    expect(lastSalonFromPath("/panel")).toBeNull();
    expect(lastSalonFromPath("/panel/salones/nuevo")).toBeNull();
    expect(lastSalonFromPath(`/s/${ID}`)).toBeNull();
  });
});

describe("salonsLastUsedFirst", () => {
  const salons = [{ id: "a" }, { id: "b" }, { id: "c" }];
  it("pone primero el último usado", () => {
    expect(salonsLastUsedFirst(salons, "c").map((s) => s.id)).toEqual(["c", "a", "b"]);
  });
  it("deja el orden si no está en la lista", () => {
    expect(salonsLastUsedFirst(salons, "z").map((s) => s.id)).toEqual(["a", "b", "c"]);
    expect(salonsLastUsedFirst(salons, undefined).map((s) => s.id)).toEqual(["a", "b", "c"]);
  });
});
