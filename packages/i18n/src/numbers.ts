/**
 * Formato de números según el idioma de la interfaz (Intl.NumberFormat, ECMA-402): coma decimal
 * en es y ca, punto en en. Es el único sitio que da formato a números con decimales; los textos
 * reciben el resultado ya escrito y no hacen la cuenta ellos.
 * «latn» fuerza cifras 0-9 también en árabe, igual que el resto de la interfaz.
 */
export function formatNumber(
  locale: string,
  value: number,
  options: { maximumFractionDigits?: number } = {},
): string {
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: options.maximumFractionDigits ?? 1,
    numberingSystem: "latn",
  }).format(value);
}
