import { Temporal, type WeeklyRange } from "@cortame/core";
import { describe, expect, it } from "vitest";
import { openState } from "./open-state";

const zone = "Europe/Madrid";
// 2026-12-01 es martes (weekday 2).
const at = (time: string) =>
  Temporal.PlainDateTime.from(`2026-12-01T${time}`).toZonedDateTime(zone).toInstant();
const hours: WeeklyRange[] = [
  { weekday: 2, startsAt: "09:00", endsAt: "13:00" },
  { weekday: 2, startsAt: "16:00", endsAt: "20:00" },
];

describe("openState", () => {
  it("abierto: hasta el final del tramo de ahora", () => {
    expect(openState(at("10:00"), hours, zone, false)).toEqual({
      kind: "open",
      until: at("13:00"),
    });
  });

  it("en el descanso de mediodía: abre a la hora del tramo siguiente", () => {
    expect(openState(at("14:00"), hours, zone, false)).toEqual({ kind: "opens", at: at("16:00") });
  });

  it("después de cerrar, un día sin horario o un día de cierre: cerrado", () => {
    expect(openState(at("21:00"), hours, zone, false)).toEqual({ kind: "closed" });
    expect(openState(at("10:00"), [], zone, false)).toEqual({ kind: "closed" });
    expect(openState(at("10:00"), hours, zone, true)).toEqual({ kind: "closed" });
  });
});
