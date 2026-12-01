/**
 * CSV para la exportación del salón (RF-62), según RFC 4180
 * (https://www.rfc-editor.org/rfc/rfc4180): campos separados por comas, saltos de línea CRLF y
 * comillas dobles duplicadas dentro de un campo entre comillas.
 *
 * Dos protecciones:
 * - Inyección de fórmulas (OWASP «CSV Injection»): un campo que empieza por =, +, - o @ (o por
 *   tabulador o retorno de carro) lo interpreta Excel como fórmula. Se le antepone una comilla
 *   simple. No se toca un móvil en formato E.164 («+34600111222»), que no es una fórmula.
 * - Tildes en Excel: el archivo lleva el BOM de UTF-8 al principio; sin él, Excel lo abre como
 *   ANSI y rompe las tildes.
 */
export const CSV_BOM = "﻿";

const FORMULA_START = /^[=+\-@\t\r]/;
const E164 = /^\+[0-9]{6,15}$/;

/** Neutraliza un texto que Excel o LibreOffice podrían ejecutar como fórmula. */
export function neutralizeFormula(value: string): string {
  if (!FORMULA_START.test(value) || E164.test(value)) return value;
  return `'${value}`;
}

export type CsvCell = string | number | boolean | null | undefined;

function cell(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  // Un número es un número, nunca una fórmula: no se toca.
  const text = typeof value === "number" ? String(value) : neutralizeFormula(String(value));
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Una tabla en CSV con su fila de cabecera, el BOM de UTF-8 y saltos de línea CRLF. */
export function toCsv(header: readonly string[], rows: readonly (readonly CsvCell[])[]): string {
  const lines = [header, ...rows].map((row) => row.map(cell).join(","));
  return `${CSV_BOM}${lines.join("\r\n")}\r\n`;
}
