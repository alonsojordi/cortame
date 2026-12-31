import { Temporal } from "@cortame/core";
import { describe, expect, it } from "vitest";
import type { AgendaAppointment } from "./queries";
import { todaySummary } from "./today";

const at = (time: string) => Temporal.Instant.from(`2026-12-01T${time}:00Z`);
function appointment(
  id: string,
  start: string,
  end: string,
  extra: Partial<AgendaAppointment> = {},
): AgendaAppointment {
  return {
    id,
    staffId: "toni",
    start: at(start),
    end: at(end),
    status: "confirmed",
    arrivedAt: null,
    remindedAt: null,
    confirmed: false,
    source: "manual",
    serviceName: "Corte",
    clientName: "Cliente",
    clientPhone: "+34600000000",
    locale: "es",
    ...extra,
  };
}

describe("todaySummary", () => {
  const list = [
    appointment("a", "09:00", "09:30", { status: "completed" }),
    appointment("b", "10:00", "10:45", { source: "online" }),
    appointment("c", "11:30", "12:00"),
    appointment("d", "12:00", "12:30", { staffId: "marta" }),
    appointment("e", "13:00", "13:30", { status: "no_show" }),
  ];

  it("la cita de ahora, la siguiente y las cifras del día", () => {
    const summary = todaySummary(list, [{ id: "toni" }, { id: "marta" }], at("10:15"));
    expect(summary.now.map((a) => a.id)).toEqual(["b"]);
    expect(summary.next?.id).toBe("c");
    expect(summary).toMatchObject({ total: 5, pending: 2, online: 1 });
  });

  it("solo cuenta los profesionales que se enseñan", () => {
    const summary = todaySummary(list, [{ id: "marta" }], at("10:15"));
    expect(summary.now).toEqual([]);
    expect(summary.next?.id).toBe("d");
    expect(summary).toMatchObject({ total: 1, pending: 1, online: 0 });
  });

  it("al final del día no hay ni ahora ni siguiente", () => {
    const summary = todaySummary(list, [{ id: "toni" }, { id: "marta" }], at("20:00"));
    expect(summary.now).toEqual([]);
    expect(summary.next).toBeNull();
    expect(summary.pending).toBe(0);
  });
});
