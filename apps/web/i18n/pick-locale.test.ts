import { describe, expect, it } from "vitest";
import { pickLocale } from "./pick-locale";

describe("pickLocale (404 de rutas sin idioma)", () => {
  it("usa el castellano si no hay cabecera o no coincide ningún idioma", () => {
    expect(pickLocale(null)).toBe("es");
    expect(pickLocale("")).toBe("es");
    expect(pickLocale("fr-FR,fr;q=0.9")).toBe("es");
  });

  it("elige el primer idioma que tenemos, por orden de prioridad", () => {
    expect(pickLocale("ca-ES,ca;q=0.9,es;q=0.8")).toBe("ca");
    expect(pickLocale("fr;q=0.9,de;q=0.8,en;q=0.5")).toBe("de");
    expect(pickLocale("en;q=0.4,ca;q=0.9")).toBe("ca");
  });

  it("ignora los idiomas con q=0 y las cabeceras mal formadas", () => {
    expect(pickLocale("ca;q=0,en")).toBe("en");
    expect(pickLocale(";;,q=x")).toBe("es");
  });
});
