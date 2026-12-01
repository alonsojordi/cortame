import { describe, expect, it } from "vitest";
import { bookingWindowSchema, describeNotice } from "./booking-window";

describe("bookingWindowSchema", () => {
  it("acepta los valores del formulario (también como texto)", () => {
    expect(bookingWindowSchema.parse({ minNoticeMinutes: "120", maxDaysAhead: "30" })).toEqual({
      minNoticeMinutes: 120,
      maxDaysAhead: 30,
    });
    expect(bookingWindowSchema.parse({ minNoticeMinutes: 0, maxDaysAhead: 365 })).toEqual({
      minNoticeMinutes: 0,
      maxDaysAhead: 365,
    });
  });

  it("rechaza lo que no es una opción", () => {
    expect(bookingWindowSchema.safeParse({ minNoticeMinutes: 45, maxDaysAhead: 30 }).success).toBe(
      false,
    );
    expect(bookingWindowSchema.safeParse({ minNoticeMinutes: 60, maxDaysAhead: 0 }).success).toBe(
      false,
    );
    expect(bookingWindowSchema.safeParse({ minNoticeMinutes: "", maxDaysAhead: 30 }).success).toBe(
      false,
    );
    expect(bookingWindowSchema.safeParse({ minNoticeMinutes: -60, maxDaysAhead: 30 }).success).toBe(
      false,
    );
  });
});

describe("describeNotice", () => {
  it("elige la unidad más natural", () => {
    expect(describeNotice(0)).toEqual({ unit: "none" });
    expect(describeNotice(30)).toEqual({ unit: "minutes", value: 30 });
    expect(describeNotice(60)).toEqual({ unit: "hours", value: 1 });
    expect(describeNotice(720)).toEqual({ unit: "hours", value: 12 });
    expect(describeNotice(1440)).toEqual({ unit: "days", value: 1 });
    expect(describeNotice(2880)).toEqual({ unit: "days", value: 2 });
  });
});
