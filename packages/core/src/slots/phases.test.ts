import { describe, expect, it } from "vitest";
import type { ServicePhase } from "../schemas/service";
import { Temporal, type Weekday } from "../time";
import { serviceBlocks } from "./blocks";
import {
  findSlots,
  type BusyInterval,
  type StaffAvailability,
  type WeeklyRange,
} from "./find-slots";

const MADRID = "Europe/Madrid";
const DAY = Temporal.PlainDate.from("2026-12-03");
const NOW = Temporal.Instant.from("2026-12-01T09:00:00Z");

const week = (startsAt: string, endsAt: string): WeeklyRange[] =>
  ([1, 2, 3, 4, 5, 6, 7] as Weekday[]).map((weekday) => ({ weekday, startsAt, endsAt }));

const at = (time: string) =>
  Temporal.ZonedDateTime.from(`2026-12-03T${time}[${MADRID}]`).toInstant();
const local = (i: Temporal.Instant) =>
  i.toZonedDateTimeISO(MADRID).toPlainTime().toString({ smallestUnit: "minute" });

function staffFor(
  phases: ServicePhase[],
  busy: BusyInterval[],
  hours: WeeklyRange[],
  extra = 0,
  buffer = 0,
): StaffAvailability {
  const blocks = serviceBlocks(phases, extra, buffer);
  const span = blocks.reduce((end, b) => Math.max(end, b.offsetMinutes + b.minutes), 0);
  return { staffId: "toni", weeklyHours: hours, durationMinutes: span, blocks, busy };
}

function times(staff: StaffAvailability): string[] {
  const [day] = findSlots({
    timeZone: MADRID,
    from: DAY,
    to: DAY,
    now: NOW,
    closures: [],
    staff: [staff],
  });
  return (day?.slots ?? []).map((s) => local(s.start));
}

// Tinte: 15 min de aplicación, 30 de exposición y 30 de acabado (75 en total).
const tint: ServicePhase[] = [
  { kind: "active", durationMinutes: 15 },
  { kind: "processing", durationMinutes: 30 },
  { kind: "active", durationMinutes: 30 },
];
const cut: ServicePhase[] = [{ kind: "active", durationMinutes: 30 }];

// Otro tinte reservado a las 10:00: activo 10:00-10:15 y 10:45-11:15; libre de 10:15 a 10:45.
const otherTint: BusyInterval[] = [
  { start: at("10:00"), end: at("10:15") },
  { start: at("10:45"), end: at("11:15") },
];

describe("huecos con fases (RF-14)", () => {
  it("durante la exposición del tinte el profesional puede cortar a otra persona", () => {
    const slots = times(staffFor(cut, otherTint, week("09:00", "13:00")));
    expect(slots).toContain("10:15");
    expect(slots).not.toContain("10:00");
    expect(slots).not.toContain("10:30");
    expect(slots).toContain("11:15");
  });

  it("un tinte nuevo cabe durante la exposición de otro si sus fases activas no chocan", () => {
    const slots = times(staffFor(tint, otherTint, week("09:00", "13:00")));
    // A las 10:30 su aplicación (10:30-10:45) cabe entre las dos fases del otro y su
    // acabado (11:15-11:45) empieza justo cuando acaba el del otro: dos clientes a la vez.
    expect(slots).toContain("10:30");
    // A las 10:00 la aplicación choca con la del otro.
    expect(slots).not.toContain("10:00");
    // A las 10:15 su acabado (11:00-11:30) choca con el acabado del otro (10:45-11:15).
    expect(slots).not.toContain("10:15");
  });

  it("la cita entera tiene que caber en el horario, aunque la exposición no ocupe", () => {
    const slots = times(staffFor(tint, [], week("09:00", "10:30")));
    // 75 minutos de principio a fin: el último inicio posible es 09:15.
    expect(slots).toEqual(["09:00", "09:15"]);
  });

  it("la limpieza se aplica tras la última fase", () => {
    // Con 15 min de limpieza el acabado dura 45 (10:30 + 45 = 11:15): otro cliente no puede
    // empezar en 09:00 y acabar en 10:30 sin que choque con él.
    const busy: BusyInterval[] = [{ start: at("09:00"), end: at("09:15") }];
    const slots = times(staffFor(tint, busy, week("09:00", "13:00"), 0, 15));
    expect(slots).not.toContain("09:00");
    expect(slots).toContain("09:15");
  });

  it("sin tramos el servicio ocupa todo el tiempo, como antes", () => {
    const busy: BusyInterval[] = [{ start: at("10:00"), end: at("10:15") }];
    const [day] = findSlots({
      timeZone: MADRID,
      from: DAY,
      to: DAY,
      now: NOW,
      closures: [],
      staff: [{ staffId: "toni", weeklyHours: week("09:00", "12:00"), durationMinutes: 75, busy }],
    });
    expect((day?.slots ?? []).map((s) => local(s.start))).not.toContain("09:30");
  });
});

/** Generador pseudoaleatorio con semilla (mulberry32): los tests de propiedades no cambian. */
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("propiedades del motor", () => {
  it("nunca ofrece un hueco que choque y nunca pierde uno libre (300 casos)", () => {
    for (let seed = 1; seed <= 300; seed += 1) {
      const rnd = random(seed);
      const pick = (n: number) => Math.floor(rnd() * n);
      // Fases aleatorias: activa, (exposición, activa)*; duraciones de 5 en 5.
      const phases: ServicePhase[] = [{ kind: "active", durationMinutes: 5 * (1 + pick(8)) }];
      for (let i = pick(3); i > 0; i -= 1) {
        phases.push({ kind: "processing", durationMinutes: 5 * (1 + pick(10)) });
        phases.push({ kind: "active", durationMinutes: 5 * (1 + pick(8)) });
      }
      const extra = 5 * (pick(5) - 2);
      const buffer = 5 * pick(4);
      const busy: BusyInterval[] = [];
      for (let i = pick(6); i > 0; i -= 1) {
        const startMin = 9 * 60 + 5 * pick(90);
        const len = 5 * (1 + pick(14));
        busy.push({
          start: at("00:00").add({ minutes: startMin }),
          end: at("00:00").add({ minutes: startMin + len }),
        });
      }
      const hours =
        rnd() < 0.5
          ? week("09:00", "17:00")
          : [...week("09:00", "13:00"), ...week("15:00", "19:00")];
      const staff = staffFor(phases, busy, hours, extra, buffer);
      const offered = new Set(times(staff));

      // Oráculo: se recorre el día minuto a minuto, sin usar el motor.
      const blocks = staff.blocks ?? [];
      const span = staff.durationMinutes;
      const ranges =
        hours.length === 7
          ? [[9 * 60, 17 * 60]]
          : [
              [9 * 60, 13 * 60],
              [15 * 60, 19 * 60],
            ];
      const expected = new Set<string>();
      for (const [from = 0, to = 0] of ranges) {
        for (let m = from; m + span <= to; m += 15) {
          const start = at("00:00").add({ minutes: m });
          const clash = blocks
            .filter((b) => b.kind === "active")
            .some((b) =>
              busy.some(
                (iv) =>
                  Temporal.Instant.compare(start.add({ minutes: b.offsetMinutes }), iv.end) < 0 &&
                  Temporal.Instant.compare(
                    iv.start,
                    start.add({ minutes: b.offsetMinutes + b.minutes }),
                  ) < 0,
              ),
            );
          if (!clash) expected.add(local(start));
        }
      }
      expect([...offered].sort(), `semilla ${seed}`).toEqual([...expected].sort());
    }
  });
});
