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

export type ParsedCsv =
  { ok: true; rows: string[][] } | { ok: false; reason: "unterminated_quote" };

/** Delimitador más probable según la primera línea: Excel en español guarda con «;». */
function detectDelimiter(text: string): string {
  const counts: Record<string, number> = { ",": 0, ";": 0, "\t": 0 };
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && (ch === "\n" || ch === "\r")) break;
    else if (!quoted && ch in counts) counts[ch] = (counts[ch] ?? 0) + 1;
  }
  const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return best && best[1] > 0 ? best[0] : ",";
}

/**
 * Lee un CSV (RFC 4180): comillas dobles, comillas duplicadas dentro de un campo, saltos CRLF,
 * LF o CR dentro de un campo entre comillas, y BOM de UTF-8. Acepta «,», «;» o tabulador como
 * separador. Las filas completamente vacías se ignoran. Deshace la comilla simple que la
 * exportación antepone a un texto que empieza por =, +, - o @ (neutralizeFormula).
 */
export function parseCsv(input: string): ParsedCsv {
  const text = input.startsWith(CSV_BOM) ? input.slice(CSV_BOM.length) : input;
  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  const endField = () => {
    row.push(unneutralize(field));
    field = "";
  };
  const endRow = () => {
    endField();
    if (row.some((value) => value.trim() !== "")) rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charAt(i);
    if (quoted) {
      if (ch === '"') {
        if (text.charAt(i + 1) === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"' && field === "") {
      quoted = true;
    } else if (ch === delimiter) {
      endField();
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text.charAt(i + 1) === "\n") i += 1;
      endRow();
    } else {
      field += ch;
    }
  }
  if (quoted) return { ok: false, reason: "unterminated_quote" };
  if (field !== "" || row.length > 0) endRow();
  return { ok: true, rows };
}

const NEUTRALIZED = /^'[=+\-@\t\r]/;

/** Quita la comilla simple que neutralizeFormula puso delante de un texto. */
function unneutralize(value: string): string {
  return NEUTRALIZED.test(value) ? value.slice(1) : value;
}
