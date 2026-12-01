import { describe, expect, it } from "vitest";
import { Temporal } from "../time";
import { buildIcs, buildIcsCalendar, foldLine, icsText, icsUtc, utf8Length } from "./ics";

const at = (iso: string) => Temporal.Instant.from(iso);
const event = {
  uid: "a1000000-0000-4000-8000-000000000001@cortame",
  sequence: 0,
  method: "PUBLISH" as const,
  start: at("2026-12-03T09:45:00Z"),
  end: at("2026-12-03T10:20:00Z"),
  stamp: at("2026-11-29T13:00:00.123Z"),
  summary: "Corte · Barbería Toni",
  location: "Carrer Major 1, Girona",
  description: "Cambiar o cancelar: https://cortame.test/cita/abc",
  url: "https://cortame.test/cita/abc",
};

describe("icsUtc", () => {
  it("da la hora UTC sin separadores ni fracciones", () => {
    expect(icsUtc(at("2026-12-03T09:45:00Z"))).toBe("20261203T094500Z");
    expect(icsUtc(at("2026-11-29T13:00:00.999Z"))).toBe("20261129T130000Z");
  });
});

describe("icsText", () => {
  it("escapa lo que RFC 5545 pide escapar", () => {
    expect(icsText("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
  });
});

describe("utf8Length", () => {
  it("cuenta los octetos de UTF-8", () => {
    expect(["a", "ñ", "€", "💈"].map(utf8Length)).toEqual([1, 2, 3, 4]);
  });
});

describe("foldLine", () => {
  it("deja igual una línea corta", () => {
    expect(foldLine("SUMMARY:Corte")).toBe("SUMMARY:Corte");
  });

  it("pliega a 75 octetos sin partir caracteres", () => {
    const line = `DESCRIPTION:${"ñ".repeat(80)}`;
    const folded = foldLine(line);
    const octets = (text: string) => [...text].reduce((sum, c) => sum + utf8Length(c), 0);
    for (const part of folded.split("\r\n")) expect(octets(part)).toBeLessThanOrEqual(75);
    expect(folded.split("\r\n").length).toBeGreaterThan(2);
    expect(folded.replace(/\r\n /g, "")).toBe(line);
  });
});

describe("buildIcs", () => {
  it("crea un evento PUBLISH con CRLF y horas en UTC", () => {
    const ics = buildIcs(event);
    expect(ics.endsWith("\r\n")).toBe(true);
    expect(ics.split("\r\n").filter(Boolean)).toEqual([
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Cortame//Reservas//ES",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      "UID:a1000000-0000-4000-8000-000000000001@cortame",
      "SEQUENCE:0",
      "DTSTAMP:20261129T130000Z",
      "DTSTART:20261203T094500Z",
      "DTEND:20261203T102000Z",
      "SUMMARY:Corte · Barbería Toni",
      "LOCATION:Carrer Major 1\\, Girona",
      "DESCRIPTION:Cambiar o cancelar: https://cortame.test/cita/abc",
      "URL:https://cortame.test/cita/abc",
      "STATUS:CONFIRMED",
      "TRANSP:OPAQUE",
      "END:VEVENT",
      "END:VCALENDAR",
    ]);
  });

  it("marca la cancelación y omite lo que no hay", () => {
    const ics = buildIcs({
      ...event,
      method: "CANCEL",
      sequence: 2,
      location: null,
      description: null,
      url: null,
    });
    expect(ics).toContain("METHOD:CANCEL\r\n");
    expect(ics).toContain("SEQUENCE:2\r\n");
    expect(ics).toContain("STATUS:CANCELLED\r\n");
    expect(ics).not.toContain("LOCATION");
    expect(ics).not.toContain("URL:");
  });

  it("no deja que un texto meta líneas nuevas", () => {
    const ics = buildIcs({ ...event, summary: "Corte\r\nATTENDEE:mailto:x@example.com" });
    expect(ics).not.toContain("\r\nATTENDEE");
  });
});

describe("buildIcsCalendar", () => {
  const stamp = Temporal.Instant.from("2026-12-01T10:00:00Z");
  const numbered = (n: number) => ({
    uid: `${n}@cortame`,
    sequence: 0,
    method: "PUBLISH" as const,
    start: Temporal.Instant.from("2026-12-10T09:00:00Z"),
    end: Temporal.Instant.from("2026-12-10T09:30:00Z"),
    stamp,
    summary: `Cita ${n}`,
  });

  it("junta varios eventos en un solo calendario", () => {
    const ics = buildIcsCalendar([numbered(1), numbered(2)]);
    expect(ics.match(/BEGIN:VCALENDAR/g)).toHaveLength(1);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain("UID:1@cortame");
    expect(ics).toContain("UID:2@cortame");
  });

  it("con cero eventos sigue siendo un calendario válido", () => {
    const ics = buildIcsCalendar([]);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("END:VCALENDAR");
    expect(ics).not.toContain("BEGIN:VEVENT");
  });
});
