import { Temporal } from "@cortame/core";
import { describe, expect, it } from "vitest";
import type { AgendaAppointment, AgendaStaff } from "./queries";
import { tomorrowReminders } from "./reminders";

const zone = "Europe/Madrid";
const tomorrow = Temporal.PlainDate.from("2026-12-15");
const at = (time: string, day = "2026-12-15") =>
  Temporal.PlainDateTime.from(`${day}T${time}`).toZonedDateTime(zone).toInstant();

const staff: AgendaStaff[] = [
  { id: "s1", name: "Toni", color: 0, open: [], timeOff: [], isMe: true },
];

function appointment(overrides: Partial<AgendaAppointment> & { id: string }): AgendaAppointment {
  return {
    staffId: "s1",
    start: at("10:00"),
    end: at("10:30"),
    status: "confirmed",
    arrivedAt: null,
    remindedAt: null,
    confirmed: false,
    source: "manual",
    serviceName: "Corte",
    clientName: "Ana",
    clientPhone: "+34600000001",
    locale: "es",
    ...overrides,
  };
}

describe("tomorrowReminders", () => {
  it("lista las citas activas de mañana con móvil, por hora", () => {
    const rows = tomorrowReminders(
      [
        appointment({ id: "b", start: at("12:00"), end: at("12:30"), clientName: "Berta" }),
        appointment({ id: "a" }),
      ],
      staff,
      tomorrow,
      zone,
    );
    expect(rows.map((r) => [r.id, r.staffName, r.reminded])).toEqual([
      ["a", "Toni", false],
      ["b", "Toni", false],
    ]);
  });

  it("deja fuera las que no tienen móvil, están anuladas, son de otro día o de otro profesional", () => {
    const rows = tomorrowReminders(
      [
        appointment({ id: "sin-movil", clientPhone: "" }),
        appointment({ id: "no-vino", status: "no_show" }),
        appointment({
          id: "hoy",
          start: at("10:00", "2026-12-14"),
          end: at("10:30", "2026-12-14"),
        }),
        appointment({ id: "otra", staffId: "s2" }),
        appointment({ id: "ok" }),
      ],
      staff,
      tomorrow,
      zone,
    );
    expect(rows.map((r) => r.id)).toEqual(["ok"]);
  });

  it("marca las ya recordadas", () => {
    const rows = tomorrowReminders(
      [appointment({ id: "a", remindedAt: at("09:00", "2026-12-14") })],
      staff,
      tomorrow,
      zone,
    );
    expect(rows[0]?.reminded).toBe(true);
  });

  it("marca las que el cliente ya confirmó desde el enlace", () => {
    const rows = tomorrowReminders(
      [
        appointment({ id: "a", remindedAt: at("09:00", "2026-12-14"), confirmed: true }),
        appointment({ id: "b", start: at("12:00"), end: at("12:30") }),
      ],
      staff,
      tomorrow,
      zone,
    );
    expect(rows.map((r) => [r.id, r.confirmed])).toEqual([
      ["a", true],
      ["b", false],
    ]);
  });

  it("usa el día local del salón, no UTC", () => {
    // 00:30 locales de mañana son las 23:30 UTC de hoy.
    const rows = tomorrowReminders(
      [appointment({ id: "a", start: at("00:30"), end: at("01:00") })],
      staff,
      tomorrow,
      zone,
    );
    expect(rows).toHaveLength(1);
  });
});
