import { Temporal } from "@cortame/core";
import { describe, expect, it } from "vitest";
import { localDate, priceLabel, timeLabel } from "./format";

describe("formato de la reserva", () => {
  it("muestra la hora local del salón en 24 h", () => {
    const instant = Temporal.Instant.from("2026-07-03T08:45:00Z");
    expect(timeLabel(instant, "Europe/Madrid")).toBe("10:45");
    expect(timeLabel(instant, "Atlantic/Canary")).toBe("09:45");
  });

  it("el día es el del calendario del salón, no el de UTC", () => {
    const instant = Temporal.Instant.from("2026-12-03T23:30:00Z");
    expect(localDate(instant, "Europe/Madrid").toString()).toBe("2026-12-04");
  });

  it("los precios enteros van sin decimales", () => {
    expect(priceLabel(1800, "es")).toBe("18\u00a0€");
    expect(priceLabel(1250, "es")).toBe("12,50\u00a0€");
  });
});
