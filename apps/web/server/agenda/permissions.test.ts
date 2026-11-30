import { describe, expect, it } from "vitest";
import { Temporal } from "@cortame/core";
import { attendanceActions, isChangeable, manageableStaff } from "./permissions";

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

describe("attendanceActions", () => {
  const now = Temporal.Instant.from("2026-12-01T10:00:00Z");
  const at = (time: string) => Temporal.Instant.from(`2026-12-01T${time}:00Z`);
  const base = { status: "confirmed", arrivedAt: null };

  it("una cita que ya ha empezado: ha llegado o no ha venido", () => {
    expect(attendanceActions({ ...base, start: at("09:50") }, now)).toEqual(["arrived", "no_show"]);
  });

  it("una cita de dentro de un rato: solo ha llegado; de dentro de horas, nada", () => {
    expect(attendanceActions({ ...base, start: at("10:45") }, now)).toEqual(["arrived"]);
    expect(attendanceActions({ ...base, start: at("13:00") }, now)).toEqual([]);
  });

  it("ya marcada: solo deshacer", () => {
    expect(attendanceActions({ ...base, arrivedAt: at("09:55"), start: at("10:00") }, now)).toEqual(
      ["undo"],
    );
    expect(
      attendanceActions({ status: "no_show", arrivedAt: null, start: at("09:00") }, now),
    ).toEqual(["undo"]);
  });

  it("cancelada o terminada: nada", () => {
    expect(
      attendanceActions({ status: "cancelled", arrivedAt: null, start: at("09:00") }, now),
    ).toEqual([]);
    expect(
      attendanceActions({ status: "completed", arrivedAt: null, start: at("09:00") }, now),
    ).toEqual([]);
  });
});
