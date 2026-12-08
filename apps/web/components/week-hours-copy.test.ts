import { WEEKDAYS } from "@cortame/core";
import { describe, expect, it } from "vitest";
import { copyDayToWeek } from "./week-hours-copy";
import type { WeekFormValues } from "@/server/hours/week-form";

const closed = {
  open: false,
  split: false,
  first: { startsAt: "09:30", endsAt: "14:00" },
  second: { startsAt: "16:30", endsAt: "20:00" },
};

function week(): WeekFormValues {
  return Object.fromEntries(WEEKDAYS.map((d) => [d, { ...closed }])) as WeekFormValues;
}

describe("copyDayToWeek", () => {
  it("deja todos los días como el elegido, con descanso incluido", () => {
    const values = week();
    values[1] = {
      open: true,
      split: true,
      first: { startsAt: "10:00", endsAt: "14:00" },
      second: { startsAt: "16:00", endsAt: "20:30" },
    };
    const result = copyDayToWeek(values, 1);
    for (const day of WEEKDAYS) expect(result[day]).toEqual(values[1]);
  });

  it("copia también un día cerrado", () => {
    const values = week();
    values[2] = { ...values[2], open: true };
    const result = copyDayToWeek(values, 1);
    expect(result[2].open).toBe(false);
  });

  it("no comparte objetos entre días", () => {
    const result = copyDayToWeek(week(), 1);
    result[3].first.startsAt = "11:00";
    expect(result[4].first.startsAt).toBe("09:30");
    expect(result[1].first.startsAt).toBe("09:30");
  });
});
