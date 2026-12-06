import { describe, expect, it } from "vitest";
import { cssVariables } from "./css";
import { colors, darkColors, fontSize, space } from "./index";

describe("cssVariables", () => {
  const css = cssVariables();

  it("define el bloque :root con los colores de marca en kebab-case", () => {
    expect(css).toContain(":root {");
    expect(css).toContain(`--color-toalla: ${colors.toalla};`);
    expect(css).toContain(`--color-acero: ${colors.acero};`);
    expect(css).toContain(`--color-desinfectante: ${colors.desinfectante};`);
    expect(css).toContain(`--color-desinfectante-texto: ${colors.desinfectanteTexto};`);
    expect(css).toContain(`--color-hueco: ${colors.hueco};`);
    expect(css).toContain(`--color-alerta: ${colors.alerta};`);
    expect(css).toContain(`--color-blanco: ${colors.blanco};`);
  });

  it("incluye escalas, radios, tamaño mínimo y familias", () => {
    expect(css).toContain(`--font-size-0: ${fontSize["0"]};`);
    expect(css).toContain(`--font-size--2: ${fontSize["-2"]};`);
    expect(css).toContain(`--font-size-6: ${fontSize["6"]};`);
    expect(css).toContain(`--space-4: ${space["4"]};`);
    expect(css).toContain("--radius-pequeno: 4px;");
    expect(css).toContain("--radius-pildora: 9999px;");
    expect(css).toContain("--radius-recto: 0;");
    expect(css).toContain("--min-target: 44px;");
    expect(css).toContain("--font-condensada:");
    expect(css).toContain("--font-texto:");
  });

  it("define las variables semánticas del modo claro", () => {
    expect(css).toContain(`--color-fondo: ${colors.toalla};`);
    expect(css).toContain(`--color-texto: ${colors.acero};`);
    expect(css).toContain(`--color-acento: ${colors.desinfectanteTexto};`);
    expect(css).toContain(`--color-error: ${colors.alerta};`);
  });

  it('define el modo oscuro solo cuando el usuario lo elige (data-theme="dark")', () => {
    const mediaStart = css.indexOf('[data-theme="dark"]');
    expect(mediaStart).toBeGreaterThan(-1);
    const darkBlock = css.slice(mediaStart);
    expect(css).not.toContain("prefers-color-scheme");
    expect(darkBlock).toContain(`--color-fondo: ${darkColors.fondo};`);
    expect(darkBlock).toContain(`--color-texto: ${darkColors.texto};`);
    expect(darkBlock).toContain(`--color-acento: ${darkColors.acento};`);
    expect(darkBlock).toContain(`--color-error: ${darkColors.error};`);
  });
});
