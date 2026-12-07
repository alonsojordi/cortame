import {
  colors,
  darkColors,
  fontFamily,
  fontSize,
  minTarget,
  radius,
  space,
  staffColors,
} from "./index.ts";

function toKebab(name: string): string {
  return name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

function declarations(prefix: string, values: Readonly<Record<string, string>>): string[] {
  return Object.entries(values).map(([key, value]) => `  --${prefix}-${toKebab(key)}: ${value};`);
}

/**
 * Devuelve las variables CSS de los tokens: bloque :root con los tokens
 * y variables semánticas en modo claro (el de por defecto para todos), más los
 * valores de modo oscuro bajo [data-theme="dark"], que el usuario elige con el botón de tema.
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
    ...staffColors.light.map((hex, i) => `  --color-prof-${i}: ${hex};`),
  ];

  const dark = [
    `  --color-fondo: ${darkColors.fondo};`,
    `  --color-texto: ${darkColors.texto};`,
    `  --color-acento: ${darkColors.acento};`,
    `  --color-error: ${darkColors.error};`,
    ...staffColors.dark.map((hex, i) => `  --color-prof-${i}: ${hex};`),
  ];

  return [":root {", ...root, "}", "", ':root[data-theme="dark"] {', ...dark, "}", ""].join("\n");
}
