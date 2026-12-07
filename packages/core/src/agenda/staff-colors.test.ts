import { describe, expect, it } from "vitest";
import { assignStaffColors, STAFF_COLOR_COUNT } from "./staff-colors";

const m = (id: string, color: number | null = null) => ({ id, color });

describe("assignStaffColors", () => {
  it("da un color distinto a cada uno, por orden", () => {
    const colors = assignStaffColors([m("a"), m("b"), m("c")]);
    expect([...colors.values()]).toEqual([0, 1, 2]);
  });

  it("respeta los colores elegidos y reparte el resto entre los que quedan", () => {
    const colors = assignStaffColors([m("a"), m("b", 0), m("c")]);
    expect(colors.get("b")).toBe(0);
    expect(colors.get("a")).toBe(1);
    expect(colors.get("c")).toBe(2);
  });

  it("repite colores cuando hay más profesionales que colores", () => {
    const team = Array.from({ length: STAFF_COLOR_COUNT + 2 }, (_, i) => m(`p${i}`));
    const colors = assignStaffColors(team);
    expect(new Set([...colors.values()]).size).toBe(STAFF_COLOR_COUNT);
    expect(colors.get(`p${STAFF_COLOR_COUNT}`)).toBe(0);
    expect(colors.get(`p${STAFF_COLOR_COUNT + 1}`)).toBe(1);
  });

  it("ignora un color fuera de la paleta", () => {
    const colors = assignStaffColors([m("a", 9), m("b", -1)]);
    expect(colors.get("a")).toBe(0);
    expect(colors.get("b")).toBe(1);
  });

  it("sin profesionales no devuelve nada", () => {
    expect(assignStaffColors([]).size).toBe(0);
  });
});
