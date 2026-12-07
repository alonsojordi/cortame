import { describe, expect, it } from "vitest";
import { colors, darkColors, staffColors } from "./index";
import { contrastRatio, relativeLuminance } from "./contrast";

const TOLERANCE = 0.05;

describe("contrastRatio: valores documentados en 05-diseno.md sección 4", () => {
  const documented: ReadonlyArray<{
    name: string;
    a: string;
    b: string;
    expected: number;
  }> = [
    { name: "acero sobre toalla", a: colors.acero, b: colors.toalla, expected: 13.2 },
    {
      name: "desinfectante-texto sobre toalla",
      a: colors.desinfectanteTexto,
      b: colors.toalla,
      expected: 5.5,
    },
    {
      name: "blanco sobre desinfectante-texto",
      a: colors.blanco,
      b: colors.desinfectanteTexto,
      expected: 6.0,
    },
    {
      name: "desinfectante sobre toalla",
      a: colors.desinfectante,
      b: colors.toalla,
      expected: 3.1,
    },
    {
      name: "blanco sobre desinfectante",
      a: colors.blanco,
      b: colors.desinfectante,
      expected: 3.4,
    },
    { name: "acero sobre hueco", a: colors.acero, b: colors.hueco, expected: 8.1 },
    { name: "hueco sobre toalla", a: colors.hueco, b: colors.toalla, expected: 1.6 },
    { name: "alerta sobre toalla", a: colors.alerta, b: colors.toalla, expected: 6.0 },
    {
      name: "texto oscuro sobre fondo oscuro",
      a: darkColors.texto,
      b: darkColors.fondo,
      expected: 14.7,
    },
    {
      name: "acento oscuro sobre fondo oscuro",
      a: darkColors.acento,
      b: darkColors.fondo,
      expected: 8.0,
    },
    {
      name: "error oscuro sobre fondo oscuro",
      a: darkColors.error,
      b: darkColors.fondo,
      expected: 6.8,
    },
  ];

  it.each(documented)("$name ≈ $expected", ({ a, b, expected }) => {
    expect(Math.abs(contrastRatio(a, b) - expected)).toBeLessThanOrEqual(TOLERANCE);
  });
});

describe("contrastRatio: uso permitido", () => {
  it("texto principal sobre fondo claro cumple AA", () => {
    expect(contrastRatio(colors.acero, colors.toalla)).toBeGreaterThanOrEqual(4.5);
  });

  it("acento de texto sobre fondo claro cumple AA", () => {
    expect(contrastRatio(colors.desinfectanteTexto, colors.toalla)).toBeGreaterThanOrEqual(4.5);
  });

  it("botón principal (blanco sobre desinfectante-texto) cumple AA", () => {
    expect(contrastRatio(colors.blanco, colors.desinfectanteTexto)).toBeGreaterThanOrEqual(4.5);
  });

  it("desinfectante sobre toalla solo sirve para elementos no textuales (3 a 4,5)", () => {
    const ratio = contrastRatio(colors.desinfectante, colors.toalla);
    expect(ratio).toBeGreaterThanOrEqual(3);
    expect(ratio).toBeLessThan(4.5);
  });

  it("blanco sobre desinfectante solo sirve para texto grande (3 a 4,5)", () => {
    const ratio = contrastRatio(colors.blanco, colors.desinfectante);
    expect(ratio).toBeGreaterThanOrEqual(3);
    expect(ratio).toBeLessThan(4.5);
  });

  it("acero sobre hueco cumple AA", () => {
    expect(contrastRatio(colors.acero, colors.hueco)).toBeGreaterThanOrEqual(4.5);
  });

  it("hueco sobre toalla queda por debajo de 3 y no es válido como gráfico aislado", () => {
    expect(contrastRatio(colors.hueco, colors.toalla)).toBeLessThan(3);
  });

  it("mensajes de error (alerta sobre toalla) cumplen AA", () => {
    expect(contrastRatio(colors.alerta, colors.toalla)).toBeGreaterThanOrEqual(4.5);
  });

  it("texto oscuro sobre fondo oscuro cumple AA", () => {
    expect(contrastRatio(darkColors.texto, darkColors.fondo)).toBeGreaterThanOrEqual(4.5);
  });

  it("acento oscuro sobre fondo oscuro cumple AA", () => {
    expect(contrastRatio(darkColors.acento, darkColors.fondo)).toBeGreaterThanOrEqual(4.5);
  });

  it("mensajes de error en modo oscuro cumplen AA", () => {
    expect(contrastRatio(darkColors.error, darkColors.fondo)).toBeGreaterThanOrEqual(4.5);
  });

  it("es simétrico", () => {
    expect(contrastRatio(colors.acero, colors.toalla)).toBeCloseTo(
      contrastRatio(colors.toalla, colors.acero),
      10,
    );
  });

  it("blanco sobre negro es 21:1", () => {
    expect(contrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21, 10);
  });
});

describe("relativeLuminance y validación de hex", () => {
  it("negro tiene luminancia 0 y blanco 1", () => {
    expect(relativeLuminance("#000000")).toBe(0);
    expect(relativeLuminance("#FFFFFF")).toBeCloseTo(1, 10);
  });

  it("acepta minúsculas", () => {
    expect(relativeLuminance("#1d2b36")).toBe(relativeLuminance("#1D2B36"));
  });

  it.each(["", "#FFF", "#GGGGGG", "1D2B36", "#1D2B3", "#1D2B366", "rgb(0,0,0)"])(
    "lanza error con hex inválido %j",
    (invalid) => {
      expect(() => relativeLuminance(invalid)).toThrow(Error);
      expect(() => contrastRatio(invalid, "#FFFFFF")).toThrow(Error);
      expect(() => contrastRatio("#FFFFFF", invalid)).toThrow(Error);
    },
  );
});

describe("colores de profesionales (05-diseno.md, agenda)", () => {
  it("son distintos y superan 4,5:1 sobre el fondo claro", () => {
    expect(new Set(staffColors.light).size).toBe(staffColors.light.length);
    for (const hex of staffColors.light) {
      expect(contrastRatio(hex, colors.toalla), hex).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("son distintos y superan 4,5:1 sobre el fondo oscuro", () => {
    expect(new Set(staffColors.dark).size).toBe(staffColors.dark.length);
    for (const hex of staffColors.dark) {
      expect(contrastRatio(hex, darkColors.fondo), hex).toBeGreaterThanOrEqual(4.5);
    }
  });
});
