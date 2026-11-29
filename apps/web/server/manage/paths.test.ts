import { describe, expect, it } from "vitest";
import { managePath } from "./paths";

describe("managePath", () => {
  const token = "t".repeat(43);

  it("deja el castellano sin prefijo", () => {
    expect(managePath("es", token)).toBe(`/cita/${token}`);
  });

  it("añade el idioma, el resto de la ruta y la consulta", () => {
    expect(managePath("ca", token, "/cambiar", { dia: "2026-12-03", hora: undefined })).toBe(
      `/ca/cita/${token}/cambiar?dia=2026-12-03`,
    );
  });
});
