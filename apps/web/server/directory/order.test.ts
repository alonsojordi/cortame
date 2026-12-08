import { describe, expect, it } from "vitest";
import { slotsFirst } from "./order";

const withSlot = (name: string) => ({ name, quick: { slots: [1] } });
const without = (name: string) => ({ name, quick: { slots: [] } });
const unknown = (name: string) => ({ name, quick: null });

describe("slotsFirst", () => {
  it("pone antes los que tienen hueco y respeta el orden dentro de cada grupo", () => {
    const sorted = slotsFirst([
      without("A"),
      withSlot("B"),
      unknown("C"),
      withSlot("D"),
      without("E"),
    ]);
    expect(sorted.map((s) => s.name)).toEqual(["B", "D", "A", "C", "E"]);
  });

  it("no cambia la lista original", () => {
    const list = [without("A"), withSlot("B")];
    slotsFirst(list);
    expect(list.map((s) => s.name)).toEqual(["A", "B"]);
  });
});
