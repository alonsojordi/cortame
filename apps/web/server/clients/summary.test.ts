import { describe, expect, it } from "vitest";
import { clientSince, summarizeAppointments } from "./summary";

const NOW = "2026-12-10T10:00:00Z";

describe("summarizeAppointments", () => {
  it("sin citas, todo a cero", () => {
    expect(summarizeAppointments([], NOW)).toEqual({
      visits: 0,
      noShows: 0,
      cancellations: 0,
      nextAt: null,
    });
  });

  it("cuenta visitas, ausencias y cancelaciones por separado y encuentra la próxima", () => {
    const result = summarizeAppointments(
      [
        { status: "completed", startsAt: "2026-11-01T09:00:00Z" },
        { status: "confirmed", startsAt: "2026-11-15T09:00:00Z" },
        { status: "no_show", startsAt: "2026-11-20T09:00:00Z" },
        { status: "cancelled", startsAt: "2026-12-20T09:00:00Z" },
        { status: "confirmed", startsAt: "2026-12-30T09:00:00Z" },
        { status: "pending", startsAt: "2026-12-12T09:00:00Z" },
      ],
      NOW,
    );
    expect(result).toEqual({
      visits: 2,
      noShows: 1,
      cancellations: 1,
      nextAt: "2026-12-12T09:00:00Z",
    });
  });

  it("una cita cancelada por venir no es la próxima", () => {
    expect(
      summarizeAppointments([{ status: "cancelled", startsAt: "2026-12-20T09:00:00Z" }], NOW)
        .nextAt,
    ).toBeNull();
  });
});

describe("clientSince", () => {
  it("usa el alta si no hay citas más antiguas", () => {
    expect(clientSince("2026-12-01T09:00:00Z", ["2026-12-05T09:00:00Z"])).toBe(
      "2026-12-01T09:00:00Z",
    );
    expect(clientSince("2026-12-01T09:00:00Z", [])).toBe("2026-12-01T09:00:00Z");
  });

  it("usa la primera cita si es anterior al alta", () => {
    expect(
      clientSince("2026-12-09T09:00:00Z", ["2026-12-05T09:00:00Z", "2026-12-01T09:00:00Z"]),
    ).toBe("2026-12-01T09:00:00Z");
  });
});
