import { describe, expect, it } from "vitest";
import { isChangeable, manageableStaff } from "./permissions";

const staff = [
  { id: "toni", isMe: false },
  { id: "marta", isMe: true },
];

describe("manageableStaff", () => {
  it("propietario y recepción gestionan a todo el equipo", () => {
    expect(manageableStaff("owner", staff)).toEqual(staff);
    expect(manageableStaff("reception", staff)).toEqual(staff);
  });

  it("un profesional solo su propia agenda", () => {
    expect(manageableStaff("staff", staff).map((s) => s.id)).toEqual(["marta"]);
    expect(manageableStaff("staff", [{ id: "toni", isMe: false }])).toEqual([]);
  });
});

describe("isChangeable", () => {
  it("solo citas activas que no han terminado", () => {
    expect(isChangeable("confirmed", 2_000, 1_000)).toBe(true);
    expect(isChangeable("pending", 2_000, 1_000)).toBe(true);
    expect(isChangeable("confirmed", 1_000, 1_000)).toBe(false);
    expect(isChangeable("cancelled", 2_000, 1_000)).toBe(false);
    expect(isChangeable("completed", 2_000, 1_000)).toBe(false);
  });
});
