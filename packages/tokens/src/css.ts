import { colors, darkColors, fontFamily, fontSize, minTarget, radius, space } from "./index.ts";

function toKebab(name: string): string {
  return name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

function declarations(prefix: string, values: Readonly<Record<string, string>>): string[] {
  return Object.entries(values).map(([key, value]) => `  --${prefix}-${toKebab(key)}: ${value};`);
}

/**
 * Devuelve las variables CSS de los tokens: bloque :root con los tokens
 * y variables semánticas en modo claro, más los valores de modo oscuro
 * bajo prefers-color-scheme.
 */
export function cssVariables(): string {
  const root = [
    ...declarations("color", colors),
    ...declarations("font-size", fontSize),
    ...declarations("space", space),
    ...declarations("radius", radius),
    `  --min-target: ${minTarget};`,
    ...declarations("font", fontFamily),
    `  --color-fondo: ${colors.toalla};`,
    `  --color-texto: ${colors.acero};`,
    `  --color-acento: ${colors.desinfectanteTexto};`,
    `  --color-error: ${colors.alerta};`,
  ];

  const dark = [
    `    --color-fondo: ${darkColors.fondo};`,
    `    --color-texto: ${darkColors.texto};`,
    `    --color-acento: ${darkColors.acento};`,
    `    --color-error: ${darkColors.error};`,
  ];

  return [
    ":root {",
    ...root,
    "}",
    "",
    "@media (prefers-color-scheme: dark) {",
    "  :root {",
    ...dark,
    "  }",
    "}",
    "",
  ].join("\n");
}
