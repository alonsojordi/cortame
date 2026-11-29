import { describe, expect, it } from "vitest";
import {
  TIME_OPTIONS,
  Temporal,
  formatDate,
  instantToLocal,
  parseTstzRange,
  previousDay,
  intervalMinutes,
  intervalsOnDate,
  localToInstant,
  parseDate,
  parseTime,
  weekdayOf,
} from "./time";

const MADRID = "Europe/Madrid";

// En España la hora cambia el último domingo de marzo (2:00 → 3:00) y el último domingo
// de octubre (3:00 → 2:00): Directiva 2000/84/CE y Real Decreto 236/2002.
const SPRING = ["2026-03-29", "2027-03-28"] as const;
const AUTUMN = ["2026-10-25", "2027-10-31"] as const;

describe("días de cambio de hora en Europe/Madrid", () => {
  it.each([...SPRING, ...AUTUMN])("%s es el último domingo de su mes", (date) => {
    expect(weekdayOf(date)).toBe(7);
    const nextWeek = Temporal.PlainDate.from(date).add({ days: 7 });
    expect(nextWeek.month).not.toBe(Temporal.PlainDate.from(date).month);
  });

  it.each(SPRING)("%s: la hora de 2:00 a 3:00 no existe y se pasa a la siguiente", (date) => {
    expect(localToInstant(date, "02:30", MADRID).toString()).toBe(`${date}T01:30:00Z`);
    expect(localToInstant(date, "03:30", MADRID).toString()).toBe(`${date}T01:30:00Z`);
  });

  it.each(AUTUMN)("%s: la hora de 2:00 a 3:00 se repite y se toma la primera", (date) => {
    expect(localToInstant(date, "02:30", MADRID).toString()).toBe(`${date}T00:30:00Z`);
  });

  it.each([...SPRING, ...AUTUMN])(
    "%s: un día de 9:30 a 20:00 sigue durando 10 h 30 min",
    (date) => {
      const [day] = intervalsOnDate(date, [{ startsAt: "09:30", endsAt: "20:00" }], MADRID);
      expect(day && intervalMinutes(day)).toBe(630);
    },
  );

  it("en UTC, el horario pasa de 8:30-19:00 (invierno) a 7:30-18:00 (verano)", () => {
    const range = [{ startsAt: "09:30", endsAt: "20:00" }];
    const [before] = intervalsOnDate("2026-03-28", range, MADRID);
    const [after] = intervalsOnDate("2026-03-30", range, MADRID);
    expect(before?.start.toString()).toBe("2026-03-28T08:30:00Z");
    expect(before?.end.toString()).toBe("2026-03-28T19:00:00Z");
    expect(after?.start.toString()).toBe("2026-03-30T07:30:00Z");
    expect(after?.end.toString()).toBe("2026-03-30T18:00:00Z");

    const [summer] = intervalsOnDate("2026-10-24", range, MADRID);
    const [winter] = intervalsOnDate("2026-10-26", range, MADRID);
    expect(summer?.start.toString()).toBe("2026-10-24T07:30:00Z");
    expect(winter?.start.toString()).toBe("2026-10-26T08:30:00Z");
  });

  it("un turno que cruza el cambio de hora dura una hora menos en marzo y una más en octubre", () => {
    const night = [{ startsAt: "01:00", endsAt: "04:00" }];
    const [spring] = intervalsOnDate("2026-03-29", night, MADRID);
    const [autumn] = intervalsOnDate("2026-10-25", night, MADRID);
    expect(spring && intervalMinutes(spring)).toBe(120);
    expect(autumn && intervalMinutes(autumn)).toBe(240);
  });

  it("Canarias cambia a la misma hora UTC, una hora local antes", () => {
    expect(localToInstant("2026-03-29", "09:30", "Atlantic/Canary").toString()).toBe(
      "2026-03-29T08:30:00Z",
    );
  });
});

describe("lectura de horas y fechas", () => {
  it("acepta HH:MM y rechaza lo demás", () => {
    expect(parseTime("09:30")?.toString()).toBe("09:30:00");
    for (const bad of ["9:30", "24:00", "09:60", "09:30:00", ""]) {
      expect(parseTime(bad), bad).toBeNull();
    }
  });

  it("acepta fechas reales y rechaza las imposibles", () => {
    expect(parseDate("2028-02-29")?.toString()).toBe("2028-02-29");
    for (const bad of ["2027-02-29", "2026-13-01", "2026-1-1", "hoy"]) {
      expect(parseDate(bad), bad).toBeNull();
    }
  });

  it("ofrece horas de 15 en 15 minutos", () => {
    expect(TIME_OPTIONS).toHaveLength(96);
    expect(TIME_OPTIONS[0]).toBe("00:00");
    expect(TIME_OPTIONS).toContain("09:30");
    expect(TIME_OPTIONS.at(-1)).toBe("23:45");
  });

  it("formatea la fecha en el idioma de la persona", () => {
    expect(formatDate("2026-12-25", "es")).toMatch(/25.*dic.*2026/);
    expect(formatDate("2026-12-25", "ca")).toMatch(/25.*des.*2026/);
  });
});

describe("rangos de Postgres", () => {
  it("lee un tstzrange con el fin excluido", () => {
    const interval = parseTstzRange('["2026-08-02 22:00:00+00","2026-08-05 22:00:00+00")');
    expect(interval?.start.toString()).toBe("2026-08-02T22:00:00Z");
    expect(interval && instantToLocal(interval.end, "Europe/Madrid")).toEqual({
      date: "2026-08-06",
      time: "00:00",
    });
    expect(previousDay("2026-03-01")).toBe("2026-02-28");
  });

  it("rechaza lo que no es un rango cerrado-abierto", () => {
    expect(parseTstzRange("empty")).toBeNull();
    expect(parseTstzRange('["2026-08-02 22:00:00+00",)')).toBeNull();
    expect(parseTstzRange('["no","fecha")')).toBeNull();
  });
});
