import { DEFAULT_WEEKLY_HOURS } from "@cortame/core";
import { describe, expect, it } from "vitest";
import {
  fromRows,
  parseWeekForm,
  readWeekForm,
  summarizeWeek,
  toRpcHours,
  toWeekFormValues,
} from "./week-form";

function form(entries: Record<string, string>): FormData {
  const data = new FormData();
  for (const [k, v] of Object.entries(entries)) data.append(k, v);
  return data;
}

describe("formulario de horario semanal", () => {
  it("el horario por defecto se abre como lunes a sábado sin descanso", () => {
    const values = toWeekFormValues(DEFAULT_WEEKLY_HOURS);
    expect(values[1]).toEqual({
      open: true,
      split: false,
      first: { startsAt: "09:30", endsAt: "20:00" },
      second: { startsAt: "16:30", endsAt: "20:00" },
    });
    expect(values[7].open).toBe(false);
  });

  it("lee una jornada partida y un día cerrado", () => {
    const values = readWeekForm(
      form({
        "open-1": "on",
        "start-1-1": "09:30",
        "end-1-1": "14:00",
        "split-1": "on",
        "start-1-2": "16:30",
        "end-1-2": "20:00",
      }),
    );
    const parsed = parseWeekForm(values);
    expect(parsed.ok && toRpcHours(parsed.hours)).toEqual([
      { weekday: 1, starts_at: "09:30", ends_at: "14:00" },
      { weekday: 1, starts_at: "16:30", ends_at: "20:00" },
    ]);
  });

  it("ignora las horas de la tarde si no hay descanso", () => {
    const values = readWeekForm(
      form({ "open-2": "on", "start-2-1": "10:00", "end-2-1": "19:00", "start-2-2": "08:00" }),
    );
    const parsed = parseWeekForm(values);
    expect(parsed.ok && toRpcHours(parsed.hours)).toEqual([
      { weekday: 2, starts_at: "10:00", ends_at: "19:00" },
    ]);
  });

  it("marca el día que cierra antes de abrir y el que se solapa", () => {
    const values = readWeekForm(
      form({
        "open-3": "on",
        "start-3-1": "20:00",
        "end-3-1": "09:00",
        "open-4": "on",
        "start-4-1": "09:00",
        "end-4-1": "15:00",
        "split-4": "on",
        "start-4-2": "14:00",
        "end-4-2": "20:00",
      }),
    );
    expect(parseWeekForm(values)).toEqual({ ok: false, errors: { 3: "order", 4: "overlap" } });
  });

  it("agrupa las filas de la base de datos por día y en orden", () => {
    const days = fromRows([
      { weekday: 5, starts_at: "16:30:00", ends_at: "20:00:00" },
      { weekday: 5, starts_at: "09:30:00", ends_at: "14:00:00" },
    ]);
    expect(days[4]).toEqual({
      weekday: 5,
      ranges: [
        { startsAt: "09:30", endsAt: "14:00" },
        { startsAt: "16:30", endsAt: "20:00" },
      ],
    });
    expect(days[0]?.ranges).toEqual([]);
  });

  it("resume el horario agrupando los días seguidos con las mismas horas", () => {
    const names = ["", "L", "M", "X", "J", "V", "S", "D"];
    const days = fromRows([
      ...[1, 2, 3, 4, 5].map((weekday) => ({ weekday, starts_at: "09:30", ends_at: "20:00" })),
      { weekday: 6, starts_at: "09:00", ends_at: "14:00" },
    ]);
    expect(
      summarizeWeek(
        days,
        (d) => names[d] ?? "",
        (from, to) => `${from} a ${to}`,
      ),
    ).toEqual(["L a V 09:30–20:00", "S 09:00–14:00"]);
  });
});
