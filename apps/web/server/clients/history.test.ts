import { describe, expect, it } from "vitest";
import { decodeCursor, encodeCursor } from "./history";

const ID = "6f9619ff-8b86-4011-b42d-00c04fc964ff";

describe("cursor del historial", () => {
  it("ida y vuelta", () => {
    const cursor = { startsAt: "2026-12-01T09:00:00Z", id: ID };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
  });

  it.each([
    "",
    "basura",
    `2026-12-01T09:00:00Z|no-es-uuid`,
    `ayer|${ID}`,
    `2026-12-01T09:00:00Z|${ID}|x`,
  ])("rechaza «%s»", (raw) => {
    expect(decodeCursor(raw)).toBeNull();
  });

  it("rechaza intentos de colar filtros en la consulta", () => {
    expect(decodeCursor(`2026-12-01T09:00:00Z,id.gt.0|${ID}`)).toBeNull();
  });
});
