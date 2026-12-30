import { Temporal } from "@cortame/core";
import { describe, expect, it } from "vitest";
import { dayWindow } from "./day-window";

const today = Temporal.PlainDate.from("2026-12-30");

describe("dayWindow", () => {
  it("sin día elegido enseña las dos primeras semanas", () => {
    const w = dayWindow(today, undefined, 60);
    expect(w.start.toString()).toBe("2026-12-30");
    expect(w.end.toString()).toBe("2027-01-12");
    expect(w.previous).toBeNull();
    expect(w.next?.toString()).toBe("2027-01-13");
  });

  it("un día de la segunda tanda lleva a ese bloque y deja volver", () => {
    const w = dayWindow(today, "2027-01-20", 60);
    expect(w.start.toString()).toBe("2027-01-13");
    expect(w.end.toString()).toBe("2027-01-26");
    expect(w.previous?.toString()).toBe("2026-12-30");
    expect(w.next?.toString()).toBe("2027-01-27");
  });

  it("no ofrece más días que la antelación máxima del salón", () => {
    expect(dayWindow(today, undefined, 14).next).toBeNull();
    expect(dayWindow(today, undefined, 15).next?.toString()).toBe("2027-01-13");
    expect(dayWindow(today, "2027-06-01", 20).start.toString()).toBe("2027-01-13");
    expect(dayWindow(today, "2027-06-01", 20).next).toBeNull();
  });

  it("un día pasado o mal escrito vale como hoy", () => {
    for (const chosen of ["2026-12-01", "hola", "2027-13-45", ""]) {
      expect(dayWindow(today, chosen, 60).start.toString()).toBe("2026-12-30");
    }
  });
});
