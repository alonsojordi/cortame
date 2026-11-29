import { describe, expect, it } from "vitest";
import { bookingPath } from "./paths";

describe("bookingPath", () => {
  it("el castellano va sin prefijo de idioma", () => {
    expect(bookingPath("es", "peluqueria-toni")).toBe("/s/peluqueria-toni");
  });

  it("los demás idiomas llevan su prefijo y los pasos van en la dirección", () => {
    expect(bookingPath("ca", "peluqueria-toni", { servicio: "x", dia: undefined })).toBe(
      "/ca/s/peluqueria-toni?servicio=x",
    );
  });
});
