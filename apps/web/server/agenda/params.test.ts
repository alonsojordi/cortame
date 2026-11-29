import { Temporal } from "@cortame/core";
import { describe, expect, it } from "vitest";
import { ALL_STAFF, defaultStaff, parseAgendaParams } from "./params";

const today = Temporal.PlainDate.from("2026-12-03");
const id = "a6000000-0000-4000-8000-000000000001";

describe("parseAgendaParams", () => {
  it("sin nada, hoy y sin profesional", () => {
    expect(parseAgendaParams({}, today)).toEqual({ date: today });
  });

  it("lee el día y el profesional", () => {
    const params = parseAgendaParams({ dia: "2026-12-10", profesional: id }, today);
    expect(params.date.toString()).toBe("2026-12-10");
    expect(params.staff).toBe(id);
  });

  it("ignora valores manipulados", () => {
    expect(parseAgendaParams({ dia: "2026-02-30", profesional: "x" }, today)).toEqual({
      date: today,
    });
    expect(parseAgendaParams({ dia: ["2026-12-10", "x"] }, today).date.toString()).toBe(
      "2026-12-10",
    );
  });
});

describe("defaultStaff", () => {
  it("la persona del equipo ve su agenda", () => {
    expect(
      defaultStaff([
        { id: "a", isMe: false },
        { id: "b", isMe: true },
      ]),
    ).toBe("b");
  });

  it("con un solo profesional, ese", () => {
    expect(defaultStaff([{ id: "a", isMe: false }])).toBe("a");
  });

  it("si no, todos", () => {
    expect(
      defaultStaff([
        { id: "a", isMe: false },
        { id: "b", isMe: false },
      ]),
    ).toBe(ALL_STAFF);
    expect(defaultStaff([])).toBe(ALL_STAFF);
  });
});
