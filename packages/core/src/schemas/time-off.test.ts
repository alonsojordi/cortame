import { describe, expect, it } from "vitest";
import { instantToLocal, intervalMinutes } from "../time";
import { timeOffInterval, timeOffSchema } from "./time-off";

const MADRID = "Europe/Madrid";

describe("ausencias y bloqueos", () => {
  it("un día entero de ausencia va de medianoche a medianoche en la hora del salón", () => {
    const parsed = timeOffSchema.parse({
      allDay: true,
      startsOn: "2026-08-03",
      endsOn: "2026-08-05",
    });
    const interval = timeOffInterval(parsed, MADRID);
    expect(interval.start.toString()).toBe("2026-08-02T22:00:00Z");
    expect(interval.end.toString()).toBe("2026-08-05T22:00:00Z");
  });

  it("el día del cambio de hora de marzo dura 23 horas y el de octubre 25", () => {
    const spring = timeOffInterval(
      timeOffSchema.parse({ allDay: true, startsOn: "2026-03-29", endsOn: "2026-03-29" }),
      MADRID,
    );
    const autumn = timeOffInterval(
      timeOffSchema.parse({ allDay: true, startsOn: "2026-10-25", endsOn: "2026-10-25" }),
      MADRID,
    );
    expect(intervalMinutes(spring)).toBe(23 * 60);
    expect(intervalMinutes(autumn)).toBe(25 * 60);
  });

  it("un bloqueo de unas horas se guarda en UTC y se vuelve a mostrar igual", () => {
    const parsed = timeOffSchema.parse({
      allDay: false,
      startsOn: "2026-12-10",
      startsAt: "10:00",
      endsAt: "11:30",
    });
    const interval = timeOffInterval(parsed, MADRID);
    expect(interval.start.toString()).toBe("2026-12-10T09:00:00Z");
    expect(instantToLocal(interval.end, MADRID)).toEqual({ date: "2026-12-10", time: "11:30" });
  });

  it("rechaza fechas u horas al revés, cierres de más de un año y fechas imposibles", () => {
    expect(
      timeOffSchema.safeParse({ allDay: true, startsOn: "2026-08-05", endsOn: "2026-08-03" }).error
        ?.issues[0]?.message,
    ).toBe("order");
    expect(
      timeOffSchema.safeParse({
        allDay: false,
        startsOn: "2026-08-05",
        startsAt: "12:00",
        endsAt: "11:00",
      }).error?.issues[0]?.message,
    ).toBe("order");
    expect(
      timeOffSchema.safeParse({ allDay: true, startsOn: "2026-01-01", endsOn: "2027-06-01" }).error
        ?.issues[0]?.message,
    ).toBe("tooLong");
    expect(
      timeOffSchema.safeParse({ allDay: true, startsOn: "2027-02-30", endsOn: "2027-03-01" })
        .success,
    ).toBe(false);
  });
});
