import { describe, expect, it } from "vitest";
import { Temporal } from "../time";
import {
  agendaRowInstant,
  agendaRows,
  agendaTimeLabels,
  agendaWindow,
  assignLanes,
  DEFAULT_AGENDA_WINDOW,
  placeOnAgenda,
  weekStart,
} from "./layout";

const TZ = "Europe/Madrid";
const day = Temporal.PlainDate.from("2026-12-03");
const at = (iso: string) => Temporal.Instant.from(iso);
const span = (start: string, end: string) => ({ start: at(start), end: at(end) });

describe("agendaWindow", () => {
  it("va de la apertura al cierre, en medias horas", () => {
    // 9:30-20:00 en Madrid (UTC+1 en diciembre)
    const w = agendaWindow(day, TZ, [span("2026-12-03T08:30:00Z", "2026-12-03T19:00:00Z")], []);
    expect(w).toEqual({ startMinute: 9 * 60 + 30, endMinute: 20 * 60 });
    expect(agendaRows(w)).toBe(42);
  });

  it("se amplía para enseñar una cita fuera de horario", () => {
    const w = agendaWindow(
      day,
      TZ,
      [span("2026-12-03T08:30:00Z", "2026-12-03T19:00:00Z")],
      [span("2026-12-03T19:10:00Z", "2026-12-03T19:45:00Z")],
    );
    expect(w).toEqual({ startMinute: 9 * 60 + 30, endMinute: 21 * 60 });
  });

  it("sin horario ni citas usa el tramo por defecto", () => {
    expect(agendaWindow(day, TZ, [], [])).toEqual(DEFAULT_AGENDA_WINDOW);
  });

  it("una cita que empieza el día anterior se recorta a la medianoche", () => {
    const w = agendaWindow(day, TZ, [], [span("2026-12-02T22:30:00Z", "2026-12-03T00:30:00Z")]);
    expect(w).toEqual({ startMinute: 0, endMinute: 90 });
  });
});

describe("placeOnAgenda", () => {
  const w = { startMinute: 9 * 60 + 30, endMinute: 20 * 60 };

  it("coloca una cita de 35 minutos en 3 filas desde su hora", () => {
    // 10:00-10:35 local
    expect(placeOnAgenda(span("2026-12-03T09:00:00Z", "2026-12-03T09:35:00Z"), day, TZ, w)).toEqual(
      {
        row: 3,
        span: 3,
      },
    );
  });

  it("una cita fuera del día no se coloca", () => {
    expect(
      placeOnAgenda(span("2026-12-04T09:00:00Z", "2026-12-04T09:30:00Z"), day, TZ, w),
    ).toBeNull();
  });

  it("recorta lo que se sale del tramo", () => {
    expect(placeOnAgenda(span("2026-12-03T07:00:00Z", "2026-12-03T09:00:00Z"), day, TZ, w)).toEqual(
      {
        row: 1,
        span: 2,
      },
    );
  });

  it("usa la hora de pared el día del cambio de hora", () => {
    const dst = Temporal.PlainDate.from("2027-03-28");
    // 10:00-10:30 en Madrid ya en horario de verano (UTC+2)
    expect(placeOnAgenda(span("2027-03-28T08:00:00Z", "2027-03-28T08:30:00Z"), dst, TZ, w)).toEqual(
      { row: 3, span: 2 },
    );
  });
});

describe("agendaTimeLabels y agendaRowInstant", () => {
  const w = { startMinute: 9 * 60 + 30, endMinute: 11 * 60 };

  it("pone una etiqueta cada media hora", () => {
    expect(agendaTimeLabels(w)).toEqual([
      { row: 1, label: "09:30" },
      { row: 3, label: "10:00" },
      { row: 5, label: "10:30" },
    ]);
  });

  it("convierte una fila en su instante", () => {
    expect(agendaRowInstant(day, TZ, w, 3).toString()).toBe("2026-12-03T09:00:00Z");
  });
});

describe("weekStart", () => {
  it("da el lunes de la semana", () => {
    expect(weekStart(Temporal.PlainDate.from("2026-12-03")).toString()).toBe("2026-11-30");
    expect(weekStart(Temporal.PlainDate.from("2026-11-30")).toString()).toBe("2026-11-30");
    expect(weekStart(Temporal.PlainDate.from("2026-12-06")).toString()).toBe("2026-11-30");
  });
});

describe("assignLanes", () => {
  it("una cita sola ocupa todo el ancho", () => {
    expect(assignLanes([span("2026-12-03T09:00:00Z", "2026-12-03T10:00:00Z")])).toEqual([
      { lane: 0, lanes: 1 },
    ]);
  });

  it("las citas seguidas, sin solape, no se parten", () => {
    expect(
      assignLanes([
        span("2026-12-03T09:00:00Z", "2026-12-03T10:00:00Z"),
        span("2026-12-03T10:00:00Z", "2026-12-03T11:00:00Z"),
      ]),
    ).toEqual([
      { lane: 0, lanes: 1 },
      { lane: 0, lanes: 1 },
    ]);
  });

  it("las que se solapan van en carriles distintos y comparten el ancho del grupo", () => {
    const lanes = assignLanes([
      span("2026-12-03T10:00:00Z", "2026-12-03T11:00:00Z"),
      span("2026-12-03T09:00:00Z", "2026-12-03T10:30:00Z"),
      span("2026-12-03T15:00:00Z", "2026-12-03T16:00:00Z"),
    ]);
    expect(lanes).toEqual([
      { lane: 1, lanes: 2 },
      { lane: 0, lanes: 2 },
      { lane: 0, lanes: 1 },
    ]);
  });
});
