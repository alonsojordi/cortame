import { describe, expect, it } from "vitest";
import { Temporal } from "../time";
import {
  dayComb,
  findSlots,
  nearestSlots,
  parseTstzRange,
  weeklyRangesOnDate,
  type SlotQuery,
  type StaffAvailability,
  type WeeklyRange,
} from "./find-slots";

const MADRID = "Europe/Madrid";

function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("expected a value");
  return value;
}
const date = (s: string) => Temporal.PlainDate.from(s);
const instant = (s: string) => Temporal.Instant.from(s);

/** Horas locales de Madrid de cada hueco, para leer los tests fácilmente. */
const localTimes = (slots: { start: Temporal.Instant }[], tz = MADRID) =>
  slots.map((s) =>
    s.start.toZonedDateTimeISO(tz).toPlainTime().toString({ smallestUnit: "minute" }),
  );

const allWeek = (startsAt: string, endsAt: string): WeeklyRange[] =>
  ([1, 2, 3, 4, 5, 6, 7] as const).map((weekday) => ({ weekday, startsAt, endsAt }));

function staff(overrides: Partial<StaffAvailability> = {}): StaffAvailability {
  return {
    staffId: "toni",
    weeklyHours: allWeek("09:30", "11:00"),
    durationMinutes: 30,
    busy: [],
    ...overrides,
  };
}

function query(overrides: Partial<SlotQuery> = {}): SlotQuery {
  return {
    timeZone: MADRID,
    from: date("2026-12-03"),
    to: date("2026-12-03"),
    // 1 de diciembre a las 10:00 en Madrid: lejos de los días de prueba.
    now: instant("2026-12-01T09:00:00Z"),
    closures: [],
    staff: [staff()],
    ...overrides,
  };
}

describe("findSlots", () => {
  it("da huecos cada 15 minutos que caben enteros en el horario", () => {
    const [day] = findSlots(query());
    expect(localTimes(must(day).slots)).toEqual(["09:30", "09:45", "10:00", "10:15", "10:30"]);
  });

  it("un servicio que no cabe al final del día no se ofrece", () => {
    const [day] = findSlots(query({ staff: [staff({ durationMinutes: 75 })] }));
    expect(localTimes(must(day).slots)).toEqual(["09:30", "09:45"]);
  });

  it("respeta el horario partido de mañana y tarde", () => {
    const [day] = findSlots(
      query({
        staff: [
          staff({
            weeklyHours: [
              { weekday: 4, startsAt: "09:30", endsAt: "10:00" },
              { weekday: 4, startsAt: "17:00", endsAt: "17:30" },
            ],
          }),
        ],
      }),
    );
    expect(localTimes(must(day).slots)).toEqual(["09:30", "17:00"]);
  });

  it("no ofrece horas que se cruzan con una cita o una ausencia", () => {
    const [day] = findSlots(
      query({
        staff: [
          staff({
            busy: [
              // Cita de 10:00 a 10:30 (hora de Madrid, UTC+1 en diciembre).
              { start: instant("2026-12-03T09:00:00Z"), end: instant("2026-12-03T09:30:00Z") },
            ],
          }),
        ],
      }),
    );
    // 09:30 termina justo cuando empieza la cita (tramos medio abiertos): vale.
    expect(localTimes(must(day).slots)).toEqual(["09:30", "10:30"]);
  });

  it("un día de cierre no tiene huecos, aunque dure varios días", () => {
    const days = findSlots(
      query({
        from: date("2026-12-03"),
        to: date("2026-12-05"),
        closures: [{ startsOn: date("2026-12-03"), endsOn: date("2026-12-04") }],
      }),
    );
    expect(days.map((d) => [d.date.toString(), d.slots.length])).toEqual([
      ["2026-12-03", 0],
      ["2026-12-04", 0],
      ["2026-12-05", 5],
    ]);
  });

  it("el día que el profesional no trabaja no tiene huecos", () => {
    const [day] = findSlots(
      query({
        staff: [staff({ weeklyHours: [{ weekday: 1, startsAt: "09:30", endsAt: "20:00" }] })],
      }),
    );
    expect(must(day).slots).toEqual([]);
  });

  it("aplica la antelación mínima de 1 hora por defecto", () => {
    // Ahora: 3 de diciembre a las 09:40 de Madrid.
    const [day] = findSlots(query({ now: instant("2026-12-03T08:40:00Z") }));
    // El primer inicio posible sería las 10:45, pero el servicio (30 min) acabaría tras las 11:00.
    expect(must(day).slots).toEqual([]);
    const [later] = findSlots(query({ now: instant("2026-12-03T08:40:00Z"), minLeadMinutes: 45 }));
    expect(localTimes(must(later).slots)).toEqual(["10:30"]);
  });

  it("no calcula días pasados ni más allá de la antelación máxima", () => {
    const days = findSlots(
      query({
        now: instant("2026-12-01T09:00:00Z"),
        from: date("2026-11-30"),
        to: date("2026-12-10"),
        maxDaysAhead: 3,
      }),
    );
    expect(days.map((d) => d.date.toString())).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
    ]);
  });

  it("con varios profesionales junta los huecos y dice quién puede", () => {
    const [day] = findSlots(
      query({
        staff: [
          staff({ staffId: "toni", weeklyHours: allWeek("09:30", "10:00") }),
          staff({ staffId: "marta", weeklyHours: allWeek("09:45", "10:15"), durationMinutes: 30 }),
        ],
      }),
    );
    expect(must(day).slots.map((s) => [localTimes([s])[0], s.staffIds])).toEqual([
      ["09:30", ["toni"]],
      ["09:45", ["marta"]],
    ]);
  });

  it("cada profesional usa su propia duración del servicio", () => {
    const [day] = findSlots(
      query({
        staff: [
          staff({ staffId: "rapido", durationMinutes: 60 }),
          staff({ staffId: "lento", durationMinutes: 90 }),
        ],
      }),
    );
    expect(must(day).slots.map((s) => [localTimes([s])[0], s.staffIds])).toEqual([
      ["09:30", ["rapido", "lento"]],
      ["09:45", ["rapido"]],
      ["10:00", ["rapido"]],
    ]);
  });

  it("funciona con otra zona horaria (Canarias)", () => {
    const [day] = findSlots(query({ timeZone: "Atlantic/Canary" }));
    expect(must(must(day).slots[0]).start.toString()).toBe("2026-12-03T09:30:00Z");
    expect(localTimes(must(day).slots, "Atlantic/Canary")[0]).toBe("09:30");
  });
});

describe("días de cambio de hora en Europe/Madrid", () => {
  // Último domingo de marzo: a las 2:00 pasan a ser las 3:00 (Real Decreto 236/2002).
  // Último domingo de octubre: a las 3:00 vuelven a ser las 2:00.
  it.each(["2026-03-29", "2027-03-28"])("%s (marzo): el horario sigue en hora local", (day) => {
    const [result] = findSlots(
      query({
        from: date(day),
        to: date(day),
        now: instant(`${day}T00:00:00Z`).subtract({ hours: 48 }),
      }),
    );
    expect(localTimes(must(result).slots)).toEqual(["09:30", "09:45", "10:00", "10:15", "10:30"]);
    // En verano Madrid va a UTC+2: las 9:30 son las 7:30 UTC.
    expect(must(must(result).slots[0]).start.toString()).toBe(`${day}T07:30:00Z`);
  });

  it.each(["2026-10-25", "2027-10-31"])("%s (octubre): el horario sigue en hora local", (day) => {
    const [result] = findSlots(
      query({
        from: date(day),
        to: date(day),
        now: instant(`${day}T00:00:00Z`).subtract({ hours: 48 }),
      }),
    );
    expect(localTimes(must(result).slots)).toEqual(["09:30", "09:45", "10:00", "10:15", "10:30"]);
    // En invierno Madrid va a UTC+1.
    expect(must(must(result).slots[0]).start.toString()).toBe(`${day}T08:30:00Z`);
  });

  it("un horario que cruza la hora que no existe dura una hora menos en tiempo real", () => {
    // 01:00 a 04:00 locales el 29-3-2026 son solo 2 horas reales.
    const [result] = findSlots(
      query({
        from: date("2026-03-29"),
        to: date("2026-03-29"),
        now: instant("2026-03-27T00:00:00Z"),
        staff: [staff({ weeklyHours: allWeek("01:00", "04:00"), durationMinutes: 60 })],
      }),
    );
    expect(localTimes(must(result).slots)).toEqual([
      "01:00",
      "01:15",
      "01:30",
      "01:45",
      "03:00", // 02:00 no existe: después de 01:45 viene 03:00
    ]);
  });

  it("un horario que cruza la hora repetida dura una hora más en tiempo real", () => {
    // 01:00 a 04:00 locales el 25-10-2026 son 4 horas reales.
    const [result] = findSlots(
      query({
        from: date("2026-10-25"),
        to: date("2026-10-25"),
        now: instant("2026-10-23T00:00:00Z"),
        staff: [staff({ weeklyHours: allWeek("01:00", "04:00"), durationMinutes: 180 })],
      }),
    );
    // De 01:00 a 04:00 hay 240 minutos reales: caben inicios en los primeros 60.
    expect(must(result).slots).toHaveLength(5);
    expect(must(must(result).slots[0]).start.toString()).toBe("2026-10-24T23:00:00Z");
  });
});

describe("weeklyRangesOnDate", () => {
  it("solo devuelve los tramos de ese día de la semana, ordenados", () => {
    const ranges = weeklyRangesOnDate(
      date("2026-12-03"),
      [
        { weekday: 4, startsAt: "16:00", endsAt: "20:00" },
        { weekday: 4, startsAt: "09:30", endsAt: "14:00" },
        { weekday: 5, startsAt: "09:30", endsAt: "14:00" },
      ],
      MADRID,
    );
    expect(ranges.map((r) => r.start.toString())).toEqual([
      "2026-12-03T08:30:00Z",
      "2026-12-03T15:00:00Z",
    ]);
  });

  it("rechaza horas mal escritas", () => {
    expect(() =>
      weeklyRangesOnDate(
        date("2026-12-03"),
        [{ weekday: 4, startsAt: "9:30", endsAt: "14:00" }],
        MADRID,
      ),
    ).toThrow(RangeError);
  });
});

describe("nearestSlots", () => {
  it("devuelve los 3 huecos más cercanos a la hora pedida, en orden", () => {
    const days = findSlots(query({ staff: [staff({ weeklyHours: allWeek("09:00", "13:00") })] }));
    const target = instant("2026-12-03T10:00:00Z"); // 11:00 en Madrid
    expect(localTimes(nearestSlots(days, target))).toEqual(["10:30", "10:45", "11:15"]);
  });
});

describe("dayComb", () => {
  it("pone una púa por cada 15 minutos del horario del salón y marca las libres", () => {
    const salonHours = allWeek("09:30", "10:30");
    const [day] = findSlots(
      query({
        staff: [
          staff({
            weeklyHours: salonHours,
            // Ocupado de 09:30 a 09:45.
            busy: [
              { start: instant("2026-12-03T08:30:00Z"), end: instant("2026-12-03T08:45:00Z") },
            ],
          }),
        ],
      }),
    );
    const comb = dayComb(date("2026-12-03"), salonHours, MADRID, must(day).slots);
    expect(comb.map((t) => t.free)).toEqual([false, true, true, false]);
  });
});

describe("parseTstzRange", () => {
  it("lee el formato de Postgres", () => {
    const range = parseTstzRange('["2026-12-03 09:00:00+00","2026-12-03 09:45:00+00")');
    expect(range?.start.toString()).toBe("2026-12-03T09:00:00Z");
    expect(range?.end.toString()).toBe("2026-12-03T09:45:00Z");
  });

  it("rechaza rangos abiertos o mal formados", () => {
    expect(parseTstzRange('["2026-12-03 09:00:00+00",)')).toBeNull();
    expect(parseTstzRange("empty")).toBeNull();
    expect(parseTstzRange('["x","y")')).toBeNull();
  });
});
