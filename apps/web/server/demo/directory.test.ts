import { describe, expect, it } from "vitest";
import { parseDemoDirectory } from "./directory";

describe("parseDemoDirectory (ADR 0012)", () => {
  it("acepta lo que devuelve la base de datos", () => {
    const value = {
      manager_email: "demo-gestor@example.com",
      admin_email: "demo-admin@example.com",
      salons: [{ name: "Barbería Toni (demo)", slug: "demo-barberia-toni" }],
    };
    expect(parseDemoDirectory(value)).toEqual(value);
  });

  it("sin demo cargada (null) o con datos raros, no hay demo", () => {
    expect(parseDemoDirectory(null)).toBeNull();
    expect(parseDemoDirectory({ manager_email: "no", admin_email: "x", salons: [] })).toBeNull();
  });
});
