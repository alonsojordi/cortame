import { describe, expect, it } from "vitest";
import { Temporal } from "../time";
import { busyUntilInstant, busyUntilSchema } from "./busy";

const MADRID = "Europe/Madrid";
// 2026-12-09 11:00 hora de Madrid (invierno, UTC+1).
const now = Temporal.Instant.from("2026-12-09T10:00:00Z");

describe("busyUntilInstant", () => {
  it("una hora futura de hoy se convierte a UTC con la zona del salón", () => {
    const r = busyUntilInstant("13:30", now, MADRID);
    expect(r).toEqual({ ok: true, instant: Temporal.Instant.from("2026-12-09T12:30:00Z") });
  });
  it("una hora que ya pasó hoy salta a mañana y se rechaza si pasa del máximo", () => {
    expect(busyUntilInstant("09:00", now, MADRID)).toEqual({ ok: false, error: "past" });
  });
  it("de noche, marcar una hora de madrugada vale (cruza la medianoche)", () => {
    const late = Temporal.Instant.from("2026-12-09T22:30:00Z"); // 23:30 en Madrid
    const r = busyUntilInstant("00:30", late, MADRID);
    expect(r).toEqual({ ok: true, instant: Temporal.Instant.from("2026-12-09T23:30:00Z") });
  });
  it("más de 12 horas se rechaza", () => {
    expect(busyUntilInstant("23:59", now, MADRID)).toEqual({ ok: false, error: "past" });
  });
  it("la hora actual (menos de un minuto) no vale como hoy y no cabe como mañana", () => {
    expect(busyUntilInstant("11:00", now, MADRID).ok).toBe(false);
  });
  it("una hora mal escrita se rechaza", () => {
    expect(busyUntilInstant("25:00", now, MADRID)).toEqual({ ok: false, error: "time" });
    expect(busyUntilInstant("", now, MADRID)).toEqual({ ok: false, error: "time" });
  });
});

describe("busyUntilSchema", () => {
  const ids = {
    salonId: "a1000000-0000-4000-8000-00000000000a",
    staffId: "a6000000-0000-4000-8000-000000000001",
  };
  it("acepta ids y hora válidos", () => {
    expect(busyUntilSchema.safeParse({ ...ids, until: "13:30" }).success).toBe(true);
  });
  it("rechaza hora o ids no válidos", () => {
    expect(busyUntilSchema.safeParse({ ...ids, until: "1pm" }).success).toBe(false);
    expect(busyUntilSchema.safeParse({ ...ids, staffId: "x", until: "13:30" }).success).toBe(false);
  });
});
