import { Temporal } from "@cortame/core";
import { describe, expect, it } from "vitest";
import { managedState } from "./state";

const start = Temporal.Instant.from("2026-12-03T10:00:00Z");
const end = Temporal.Instant.from("2026-12-03T10:35:00Z");
const at = (iso: string) => Temporal.Instant.from(iso);

describe("managedState", () => {
  it("deja cambiar y cancelar hasta una hora antes", () => {
    expect(managedState("confirmed", start, end, at("2026-12-03T08:59:00Z"))).toBe("active");
    expect(managedState("pending", start, end, at("2026-12-03T09:00:00Z"))).toBe("active");
  });

  it("bloquea con menos de una hora", () => {
    expect(managedState("confirmed", start, end, at("2026-12-03T09:00:01Z"))).toBe("locked");
    expect(managedState("confirmed", start, end, at("2026-12-03T10:10:00Z"))).toBe("locked");
  });

  it("da la cita por pasada al terminar o si el salón la cerró", () => {
    expect(managedState("confirmed", start, end, at("2026-12-03T10:35:00Z"))).toBe("past");
    expect(managedState("completed", start, end, at("2026-12-01T10:00:00Z"))).toBe("past");
    expect(managedState("no_show", start, end, at("2026-12-01T10:00:00Z"))).toBe("past");
  });

  it("una cancelada sigue cancelada aunque ya haya pasado", () => {
    expect(managedState("cancelled", start, end, at("2026-12-01T10:00:00Z"))).toBe("cancelled");
    expect(managedState("cancelled", start, end, at("2026-12-04T10:00:00Z"))).toBe("cancelled");
  });

  it("acepta otra antelación", () => {
    expect(managedState("confirmed", start, end, at("2026-12-02T11:00:00Z"), 24 * 60)).toBe(
      "locked",
    );
  });
});
