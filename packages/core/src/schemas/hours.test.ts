import { describe, expect, it } from "vitest";
import { DEFAULT_WEEKLY_HOURS, closureSchema, weeklyHoursSchema } from "./hours";

const day = (weekday: number, ranges: [string, string][]) => ({
  weekday,
  ranges: ranges.map(([startsAt, endsAt]) => ({ startsAt, endsAt })),
});

describe("horario semanal", () => {
  it("por defecto abre de lunes a sábado de 9:30 a 20:00 y cierra el domingo", () => {
    expect(weeklyHoursSchema.safeParse(DEFAULT_WEEKLY_HOURS).success).toBe(true);
    expect(DEFAULT_WEEKLY_HOURS.filter((d) => d.ranges.length > 0).map((d) => d.weekday)).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
    expect(DEFAULT_WEEKLY_HOURS[0]?.ranges).toEqual([{ startsAt: "09:30", endsAt: "20:00" }]);
  });

  it("acepta jornada partida con descanso a mediodía", () => {
    const result = weeklyHoursSchema.safeParse([
      day(1, [
        ["09:30", "14:00"],
        ["16:30", "20:00"],
      ]),
    ]);
    expect(result.success).toBe(true);
  });

  it("acepta tramos seguidos sin hueco", () => {
    expect(
      weeklyHoursSchema.safeParse([
        day(1, [
          ["09:00", "14:00"],
          ["14:00", "20:00"],
        ]),
      ]).success,
    ).toBe(true);
  });

  it("rechaza que cierre antes de abrir", () => {
    const result = weeklyHoursSchema.safeParse([day(2, [["20:00", "09:30"]])]);
    expect(result.error?.issues[0]?.message).toBe("order");
  });

  it("rechaza tramos que se solapan", () => {
    const result = weeklyHoursSchema.safeParse([
      day(3, [
        ["16:00", "20:00"],
        ["09:30", "17:00"],
      ]),
    ]);
    expect(result.error?.issues[0]?.message).toBe("overlap");
  });

  it("rechaza más de dos tramos por día", () => {
    const result = weeklyHoursSchema.safeParse([
      day(4, [
        ["08:00", "09:00"],
        ["10:00", "11:00"],
        ["12:00", "13:00"],
      ]),
    ]);
    expect(result.error?.issues[0]?.message).toBe("tooMany");
  });

  it("rechaza horas mal escritas, días inexistentes y días repetidos", () => {
    expect(weeklyHoursSchema.safeParse([day(1, [["9:30", "20:00"]])]).success).toBe(false);
    expect(weeklyHoursSchema.safeParse([day(0, [])]).success).toBe(false);
    expect(weeklyHoursSchema.safeParse([day(8, [])]).success).toBe(false);
    expect(weeklyHoursSchema.safeParse([day(1, []), day(1, [])]).success).toBe(false);
  });
});

describe("días de cierre", () => {
  it("acepta un festivo de un día sin nombre", () => {
    const result = closureSchema.safeParse({
      startsOn: "2026-12-25",
      endsOn: "2026-12-25",
      name: " ",
    });
    expect(result.data).toEqual({ startsOn: "2026-12-25", endsOn: "2026-12-25", name: null });
  });

  it("acepta vacaciones de varios días con nombre", () => {
    const result = closureSchema.safeParse({
      startsOn: "2027-08-01",
      endsOn: "2027-08-15",
      name: "Vacaciones",
    });
    expect(result.data?.name).toBe("Vacaciones");
  });

  it("rechaza que termine antes de empezar", () => {
    const result = closureSchema.safeParse({
      startsOn: "2026-12-26",
      endsOn: "2026-12-25",
      name: "",
    });
    expect(result.error?.issues[0]?.message).toBe("order");
  });

  it("rechaza cierres de más de un año y fechas imposibles", () => {
    expect(
      closureSchema.safeParse({ startsOn: "2026-01-01", endsOn: "2027-01-02", name: "" }).error
        ?.issues[0]?.message,
    ).toBe("tooLong");
    expect(
      closureSchema.safeParse({ startsOn: "2027-02-29", endsOn: "2027-03-01", name: "" }).success,
    ).toBe(false);
  });
});
