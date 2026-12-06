import { Temporal } from "@cortame/core";
import { describe, expect, it } from "vitest";
import { splitMyAppointments } from "./my-appointments-split";

const at = (iso: string) => Temporal.Instant.from(iso);

describe("splitMyAppointments", () => {
  it("separa próximas y anteriores y las ordena", () => {
    const all = [
      { id: "late", state: "active" as const, startsAt: at("2026-12-20T10:00:00Z") },
      { id: "old", state: "past" as const, startsAt: at("2026-11-01T10:00:00Z") },
      { id: "soon", state: "locked" as const, startsAt: at("2026-12-07T10:00:00Z") },
      { id: "cancelled", state: "cancelled" as const, startsAt: at("2026-11-20T10:00:00Z") },
    ];
    const { upcoming, earlier } = splitMyAppointments(all);
    expect(upcoming.map((a) => a.id)).toEqual(["soon", "late"]);
    expect(earlier.map((a) => a.id)).toEqual(["cancelled", "old"]);
  });
});
