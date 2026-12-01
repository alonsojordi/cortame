import { describe, expect, it } from "vitest";
import type { ServicePhase } from "../schemas/service";
import { Temporal } from "../time";
import { blocksSpan, serviceBlocks, type PhaseBlock } from "./blocks";
import {
  comboAssignments,
  findComboSlots,
  MAX_COMBO_ITEMS,
  placeCombo,
  type ComboAssignment,
} from "./combo";
import type { BusyInterval, WeeklyRange } from "./find-slots";

const MADRID = "Europe/Madrid";
const instant = (s: string) => Temporal.Instant.from(s);
const day = "2030-03-12"; // martes

const tint: ServicePhase[] = [
  { kind: "active", durationMinutes: 20 },
  { kind: "processing", durationMinutes: 30 },
  { kind: "active", durationMinutes: 25 },
];
const cut: ServicePhase[] = [{ kind: "active", durationMinutes: 30 }];

const allWeek = (startsAt: string, endsAt: string): WeeklyRange[] =>
  ([1, 2, 3, 4, 5, 6, 7] as const).map((weekday) => ({ weekday, startsAt, endsAt }));

function activeClash(items: readonly (readonly PhaseBlock[])[], offsets: number[]): boolean {
  const spans: [number, number][] = [];
  items.forEach((blocks, i) => {
    for (const b of blocks) {
      if (b.kind !== "active") continue;
      const o = offsets[i] ?? 0;
      spans.push([o + b.offsetMinutes, o + b.offsetMinutes + b.minutes]);
    }
  });
  return spans.some(([s1, e1], i) => spans.some(([s2, e2], j) => i < j && s1 < e2 && s2 < e1));
}

describe("placeCombo", () => {
  it("el corte se hace mientras el tinte está en exposición", () => {
    const items = [serviceBlocks(tint, 0, 0), serviceBlocks(cut, 0, 0)];
    const placement = placeCombo(items);
    expect(placement.spanMinutes).toBe(75);
    expect(placement.offsets).toEqual([0, 20]);
    expect(activeClash(items, placement.offsets)).toBe(false);
  });

  it("con servicios sin exposición, uno detrás de otro", () => {
    const items = [serviceBlocks(cut, 0, 0), serviceBlocks(cut, 0, 0)];
    const placement = placeCombo(items);
    expect(placement.spanMinutes).toBe(60);
    expect([...placement.offsets].sort((a, b) => a - b)).toEqual([0, 30]);
  });

  it("con empate de duración respeta el orden elegido por el cliente", () => {
    const items = [serviceBlocks(cut, 0, 0), serviceBlocks(cut, 0, 0)];
    expect(placeCombo(items).offsets).toEqual([0, 30]);
  });

  it("sin servicios no hay nada que colocar", () => {
    expect(placeCombo([])).toEqual({ offsets: [], spanMinutes: 0 });
  });

  it("no admite más de cuatro servicios", () => {
    const items = Array.from({ length: MAX_COMBO_ITEMS + 1 }, () => serviceBlocks(cut, 0, 0));
    expect(() => placeCombo(items)).toThrow(RangeError);
  });

  it("propiedad: nunca hay dos fases activas a la vez y no se tarda más que en secuencia", () => {
    let seed = 12345;
    const rnd = (n: number) => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed % n;
    };
    for (let run = 0; run < 300; run++) {
      const count = 1 + rnd(MAX_COMBO_ITEMS);
      const items = Array.from({ length: count }, () => {
        const phases: ServicePhase[] = [{ kind: "active", durationMinutes: 5 * (1 + rnd(8)) }];
        const middle = rnd(3);
        for (let k = 0; k < middle; k++) {
          phases.push({ kind: "processing", durationMinutes: 5 * (1 + rnd(10)) });
          phases.push({ kind: "active", durationMinutes: 5 * (1 + rnd(6)) });
        }
        return serviceBlocks(phases, 5 * rnd(3), 5 * rnd(2));
      });
      const placement = placeCombo(items);
      const sequential = items.reduce((sum, b) => sum + blocksSpan(b), 0);
      expect(activeClash(items, placement.offsets)).toBe(false);
      expect(Math.min(...placement.offsets)).toBe(0);
      expect(placement.spanMinutes).toBeLessThanOrEqual(sequential);
      const end = Math.max(...items.map((b, i) => (placement.offsets[i] ?? 0) + blocksSpan(b)));
      expect(placement.spanMinutes).toBe(end);
    }
  });
});

describe("comboAssignments", () => {
  const blocks = (phases: ServicePhase[]) => serviceBlocks(phases, 0, 0);
  const items = [
    {
      serviceId: "tinte",
      byStaff: new Map([
        ["ana", blocks(tint)],
        ["leo", blocks(tint)],
      ]),
    },
    { serviceId: "corte", byStaff: new Map([["leo", blocks(cut)]]) },
  ];

  it("prefiere que lo haga una sola persona", () => {
    const [first] = comboAssignments(items, "any");
    expect(first?.staffIds).toEqual(["leo", "leo"]);
  });

  it("también ofrece repartir las partes entre dos profesionales", () => {
    const all = comboAssignments(items, "any").map((a) => a.staffIds.join());
    expect(all).toContain("ana,leo");
  });

  it("con una persona elegida, solo ella (y nada si no hace todo)", () => {
    expect(comboAssignments(items, "leo")).toHaveLength(1);
    expect(comboAssignments(items, "ana")).toEqual([]);
  });
});

describe("findComboSlots", () => {
  const base = {
    timeZone: MADRID,
    from: Temporal.PlainDate.from(day),
    to: Temporal.PlainDate.from(day),
    now: instant("2030-03-01T08:00:00Z"),
    closures: [],
  };
  const one = (a: ComboAssignment[]) => a;
  const items = [
    { serviceId: "tinte", byStaff: new Map([["leo", serviceBlocks(tint, 0, 0)]]) },
    { serviceId: "corte", byStaff: new Map([["leo", serviceBlocks(cut, 0, 0)]]) },
  ];
  const times = (slots: { start: Temporal.Instant }[]) =>
    slots.map((s) =>
      s.start.toZonedDateTimeISO(MADRID).toPlainTime().toString({ smallestUnit: "minute" }),
    );

  it("ofrece horas en las que cabe todo el conjunto (75 min) dentro del turno", () => {
    const [d] = findComboSlots({
      ...base,
      assignments: one(comboAssignments(items, "any")),
      hours: new Map([["leo", allWeek("10:00", "12:00")]]),
      busy: new Map(),
    });
    expect(times(d?.slots ?? [])).toEqual(["10:00", "10:15", "10:30", "10:45"]);
  });

  it("deja pasar a otro cliente mientras el tinte está en exposición, pero no en fase activa", () => {
    // Otro cliente ocupa a Leo de 10:20 a 10:40 (en la exposición del tinte de 10:00).
    const busy: BusyInterval[] = [
      { start: instant("2030-03-12T09:20:00Z"), end: instant("2030-03-12T09:40:00Z") },
    ];
    const [d] = findComboSlots({
      ...base,
      assignments: comboAssignments(items, "any"),
      hours: new Map([["leo", allWeek("10:00", "12:00")]]),
      busy: new Map([["leo", busy]]),
    });
    // 10:00 → tinte 10:00-10:20, corte 10:20-10:50 choca; el corte debe ir tras el tinte:
    // el motor reordena (corte 10:00-10:30 y tinte 10:30) si cabe, nunca solapa.
    for (const slot of d?.slots ?? []) {
      for (const plan of slot.plans) {
        expect(plan.items).toHaveLength(2);
      }
    }
    expect(times(d?.slots ?? [])).not.toContain("10:15");
  });

  it("dos profesionales: cada uno hace su parte y cada uno necesita estar libre en la suya", () => {
    const two = [
      { serviceId: "tinte", byStaff: new Map([["ana", serviceBlocks(tint, 0, 0)]]) },
      { serviceId: "corte", byStaff: new Map([["leo", serviceBlocks(cut, 0, 0)]]) },
    ];
    const hours = new Map([
      ["ana", allWeek("10:00", "12:00")],
      ["leo", allWeek("10:00", "12:00")],
    ]);
    const free = findComboSlots({
      ...base,
      assignments: comboAssignments(two, "any"),
      hours,
      busy: new Map(),
    });
    expect(times(free[0]?.slots ?? [])).toContain("10:00");
    const busyLeo: BusyInterval[] = [
      { start: instant("2030-03-12T09:00:00Z"), end: instant("2030-03-12T09:30:00Z") },
    ];
    const taken = findComboSlots({
      ...base,
      assignments: comboAssignments(two, "any"),
      hours,
      busy: new Map([["leo", busyLeo]]),
    });
    expect(times(taken[0]?.slots ?? [])).not.toContain("10:00");
  });

  it("propiedad: ninguna hora ofrecida choca con lo ocupado y ninguna libre se pierde", () => {
    let seed = 99;
    const rnd = (n: number) => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed % n;
    };
    for (let run = 0; run < 40; run++) {
      const busy: BusyInterval[] = Array.from({ length: rnd(4) }, () => {
        const startMin = 540 + 5 * rnd(100);
        const start = instant("2030-03-12T00:00:00Z").add({ minutes: startMin });
        return { start, end: start.add({ minutes: 5 * (1 + rnd(8)) }) };
      });
      const [d] = findComboSlots({
        ...base,
        assignments: comboAssignments(items, "any"),
        hours: new Map([["leo", allWeek("10:00", "13:00")]]),
        busy: new Map([["leo", busy]]),
      });
      const offered = new Set((d?.slots ?? []).map((s) => s.start.epochMilliseconds));
      const plan = comboAssignments(items, "any")[0];
      if (!plan) throw new Error("sin plan");
      const actives = plan.items.flatMap((item, i) =>
        item.blocks
          .filter((b) => b.kind === "active")
          .map((b) => [
            (plan.placement.offsets[i] ?? 0) + b.offsetMinutes,
            (plan.placement.offsets[i] ?? 0) + b.offsetMinutes + b.minutes,
          ]),
      );
      const open = instant("2030-03-12T09:00:00Z"); // 10:00 Madrid (CET, UTC+1)
      for (let m = 0; m <= 180 - plan.placement.spanMinutes; m += 15) {
        const start = open.add({ minutes: m });
        const clash = actives.some(([s, e]) =>
          busy.some(
            (b) =>
              start.add({ minutes: s ?? 0 }).epochMilliseconds < b.end.epochMilliseconds &&
              b.start.epochMilliseconds < start.add({ minutes: e ?? 0 }).epochMilliseconds,
          ),
        );
        expect(offered.has(start.epochMilliseconds)).toBe(!clash);
      }
    }
  });
});
