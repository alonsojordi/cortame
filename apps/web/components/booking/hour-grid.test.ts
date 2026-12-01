import { Temporal, type DayCell } from "@cortame/core";
import { describe, expect, it } from "vitest";
import { hourGrid } from "./hour-grid";

const zone = "Europe/Madrid";
const at = (time: string) =>
  Temporal.PlainDateTime.from(`2026-12-01T${time}`).toZonedDateTime(zone).toInstant();
const cell = (time: string, free: boolean): DayCell => ({ start: at(time), free });

describe("hourGrid", () => {
  it("reparte las franjas en filas de una hora con cuatro cuartos, en mañana y tarde", () => {
    const cells = [
      cell("09:30", true),
      cell("09:45", false),
      cell("10:00", true),
      cell("16:15", true),
    ];
    const slots = cells.filter((t) => t.free).map((t) => ({ start: t.start, staffIds: ["a"] }));
    const parts = hourGrid(cells, slots, zone);

    expect(parts.map((p) => [p.part, p.free])).toEqual([
      ["morning", 2],
      ["afternoon", 1],
    ]);
    expect(parts[0]?.rows.map((r) => r.hour)).toEqual(["09:00", "10:00"]);
    expect(parts[0]?.rows[0]?.cells.map((c) => [c.column, c.free])).toEqual([
      [2, true],
      [3, false],
    ]);
    expect(parts[1]?.rows[0]?.cells[0]?.column).toBe(1);
  });

  it("no esconde una hora libre aunque no caiga en el horario del salón", () => {
    const parts = hourGrid([cell("09:00", false)], [{ start: at("09:15"), staffIds: ["a"] }], zone);
    expect(parts[0]?.rows[0]?.cells.map((c) => [c.column, c.free])).toEqual([
      [0, false],
      [1, true],
    ]);
  });

  it("sin franjas no hay partes del día", () => {
    expect(hourGrid([], [], zone)).toEqual([]);
  });
});
