import { describe, expect, it } from "vitest";
import { ANY_STAFF } from "../schemas/booking";
import { pickSlotStaff, resolveStaffChoice } from "./staff-choice";

describe("resolveStaffChoice", () => {
  it("con una sola persona posible, esa", () => {
    expect(resolveStaffChoice(["a"], undefined)).toBe("a");
    expect(resolveStaffChoice(["a"], ANY_STAFF)).toBe("a");
  });
  it("sin elegir nada, «me da igual»", () => {
    expect(resolveStaffChoice(["a", "b"], undefined)).toBe(ANY_STAFF);
  });
  it("respeta a quien se eligió si puede hacer el servicio", () => {
    expect(resolveStaffChoice(["a", "b"], "b")).toBe("b");
  });
  it("si lo elegido no está entre las opciones, «me da igual»", () => {
    expect(resolveStaffChoice(["a", "b"], "c")).toBe(ANY_STAFF);
  });
  it("sin opciones, «me da igual»", () => {
    expect(resolveStaffChoice([], "a")).toBe(ANY_STAFF);
  });
});

describe("pickSlotStaff", () => {
  it("la primera persona libre a la que se puede apuntar", () => {
    expect(pickSlotStaff(["x", "b", "a"], new Set(["a", "b"]))).toBe("b");
  });
  it("undefined si no hay ninguna", () => {
    expect(pickSlotStaff(["x"], new Set(["a"]))).toBeUndefined();
    expect(pickSlotStaff([], new Set(["a"]))).toBeUndefined();
  });
});
