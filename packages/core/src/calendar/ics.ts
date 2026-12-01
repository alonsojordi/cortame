import type { Temporal } from "../time";

/**
 * Archivo de calendario de una cita (RF-34), según RFC 5545
 * (https://www.rfc-editor.org/rfc/rfc5545). Las horas van en UTC con la "Z" final, así no
 * hace falta incluir la zona horaria: cada calendario la pasa a la del teléfono.
 *
 * - PUBLISH: la cita nueva o cambiada. Mismo UID y SEQUENCE mayor = el calendario
 *   actualiza el evento en lugar de crear otro.
 * - CANCEL: la cita cancelada; STATUS:CANCELLED.
 */
export interface IcsEvent {
  /** Identificador estable de la cita, p. ej. "<id>@cortame". */
  uid: string;
  sequence: number;
  method: "PUBLISH" | "CANCEL";
  start: Temporal.Instant;
  end: Temporal.Instant;
  /** Cuándo se genera el archivo (DTSTAMP). */
  stamp: Temporal.Instant;
  summary: string;
  location?: string | null;
  description?: string | null;
  url?: string | null;
}

/** 2026-12-03T09:45:00Z → 20261203T094500Z */
export function icsUtc(instant: Temporal.Instant): string {
  return instant.toString({ smallestUnit: "second" }).replace(/[-:]/g, "").replace(/\.\d+/, "");
}

/** Escapa un TEXT de RFC 5545 §3.3.11: barra invertida, punto y coma, coma y saltos de línea. */
export function icsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/** Octetos que ocupa un carácter en UTF-8. */
export function utf8Length(char: string): number {
  const code = char.codePointAt(0) ?? 0;
  return code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
}

/**
 * Pliega una línea a 75 octetos como máximo (RFC 5545 §3.1): las siguientes empiezan con un
 * espacio. Nunca parte un carácter UTF-8 por la mitad.
 */
export function foldLine(line: string): string {
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const bytes = utf8Length(char);
    const limit = parts.length === 0 ? 75 : 74;
    if (size + bytes > limit) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += char;
    size += bytes;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

export function buildIcs(event: IcsEvent): string {
  return buildIcsCalendar([event], event.method);
}

/**
 * Un calendario con varios eventos (la exportación del salón, RF-62). Todos comparten método:
 * PUBLISH para las citas futuras. Con la lista vacía devuelve un calendario válido sin eventos.
 */
export function buildIcsCalendar(
  events: IcsEvent[],
  method: IcsEvent["method"] = "PUBLISH",
): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Cortame//Reservas//ES",
    "CALSCALE:GREGORIAN",
    `METHOD:${method}`,
    ...events.flatMap((event) => [
      "BEGIN:VEVENT",
      `UID:${icsText(event.uid)}`,
      `SEQUENCE:${event.sequence}`,
      `DTSTAMP:${icsUtc(event.stamp)}`,
      `DTSTART:${icsUtc(event.start)}`,
      `DTEND:${icsUtc(event.end)}`,
      `SUMMARY:${icsText(event.summary)}`,
      ...(event.location ? [`LOCATION:${icsText(event.location)}`] : []),
      ...(event.description ? [`DESCRIPTION:${icsText(event.description)}`] : []),
      ...(event.url ? [`URL:${event.url}`] : []),
      `STATUS:${event.method === "CANCEL" ? "CANCELLED" : "CONFIRMED"}`,
      "TRANSP:OPAQUE",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
