import { describe, expect, it } from "vitest";
import {
  ANY_STAFF,
  bookingRequestSchema,
  bookingStepSchema,
  attendanceSchema,
  cancelAppointmentSchema,
  manageTokenSchema,
  manualAppointmentSchema,
  moveAppointmentSchema,
  rescheduleRequestSchema,
} from "./booking";

const valid = {
  serviceId: "a5000000-0000-4000-8000-000000000001",
  staffId: ANY_STAFF,
  startsAt: "2026-12-03T09:45:00Z",
  name: "  Ana López ",
  phone: "600 11 22 33",
  email: " Ana@Example.com ",
  privacy: "on",
};

describe("bookingRequestSchema", () => {
  it("normaliza nombre, móvil a E.164 y email", () => {
    expect(bookingRequestSchema.parse(valid)).toMatchObject({
      name: "Ana López",
      phone: "+34600112233",
      email: "ana@example.com",
      staffId: "any",
    });
  });

  it("acepta móviles de otros países con su prefijo", () => {
    expect(bookingRequestSchema.parse({ ...valid, phone: "+33 6 12 34 56 78" }).phone).toBe(
      "+33612345678",
    );
  });

  it.each([
    ["sin aceptar la privacidad", { privacy: undefined }],
    ["con un móvil que no lo es", { phone: "12" }],
    ["con un email mal escrito", { email: "ana@" }],
    ["sin nombre", { name: "   " }],
    ["con un nombre demasiado largo", { name: "a".repeat(81) }],
    ["con una hora sin zona", { startsAt: "2026-12-03T10:45:00" }],
    ["con un profesional que no es un id", { staffId: "toni" }],
  ])("rechaza la reserva %s", (_, change) => {
    expect(bookingRequestSchema.safeParse({ ...valid, ...change }).success).toBe(false);
  });
});

describe("bookingStepSchema", () => {
  it("ignora valores manipulados de la dirección en vez de fallar", () => {
    expect(
      bookingStepSchema.parse({ servicio: "x", profesional: "any", dia: "2026-02-30x" }),
    ).toEqual({ servicio: undefined, profesional: "any", dia: undefined, hora: undefined });
  });
});

describe("manageTokenSchema", () => {
  it("acepta 32 bytes en base64url", () => {
    expect(manageTokenSchema.safeParse("A".repeat(42) + "_").success).toBe(true);
  });

  it.each(["", "A".repeat(42), "A".repeat(44), "A".repeat(42) + "=", "A".repeat(42) + "/"])(
    "rechaza %j",
    (token) => {
      expect(manageTokenSchema.safeParse(token).success).toBe(false);
    },
  );
});

describe("rescheduleRequestSchema", () => {
  it("exige token válido y hora en UTC", () => {
    const token = "b".repeat(43);
    expect(
      rescheduleRequestSchema.safeParse({ token, startsAt: "2026-12-03T09:45:00Z" }).success,
    ).toBe(true);
    expect(
      rescheduleRequestSchema.safeParse({ token, startsAt: "2026-12-03T09:45:00+01:00" }).success,
    ).toBe(false);
    expect(
      rescheduleRequestSchema.safeParse({ token: "x", startsAt: "2026-12-03T09:45:00Z" }).success,
    ).toBe(false);
  });
});

describe("manualAppointmentSchema", () => {
  const manual = {
    salonId: "a1000000-0000-4000-8000-000000000001",
    serviceId: "a5000000-0000-4000-8000-000000000001",
    staffId: "a6000000-0000-4000-8000-000000000001",
    startsAt: "2026-12-03T09:45:00Z",
    name: " Ana ",
    phone: "600 11 22 33",
    email: "",
  };

  it("el email es opcional y el vacío no cuenta", () => {
    const parsed = manualAppointmentSchema.parse(manual);
    expect(parsed).toMatchObject({ name: "Ana", phone: "+34600112233" });
    expect(parsed.email).toBeUndefined();
    expect(parsed.walkIn).toBeUndefined();
  });

  it("normaliza el email si se da y marca si el cliente ya está en el salón", () => {
    expect(
      manualAppointmentSchema.parse({ ...manual, email: " Ana@Example.com ", walkIn: "on" }),
    ).toMatchObject({ email: "ana@example.com", walkIn: "on" });
  });

  it("rechaza un email mal escrito, un móvil roto y un profesional sin elegir", () => {
    expect(manualAppointmentSchema.safeParse({ ...manual, email: "ana@" }).success).toBe(false);
    expect(manualAppointmentSchema.safeParse({ ...manual, phone: "12" }).success).toBe(false);
    expect(manualAppointmentSchema.safeParse({ ...manual, staffId: ANY_STAFF }).success).toBe(
      false,
    );
  });
});

describe("moveAppointmentSchema y cancelAppointmentSchema", () => {
  it("piden ids válidos y una hora en UTC", () => {
    const ids = {
      salonId: "a1000000-0000-4000-8000-000000000001",
      appointmentId: "a7000000-0000-4000-8000-000000000001",
    };
    expect(cancelAppointmentSchema.safeParse(ids).success).toBe(true);
    expect(cancelAppointmentSchema.safeParse({ ...ids, appointmentId: "x" }).success).toBe(false);
    const move = { ...ids, staffId: "a6000000-0000-4000-8000-000000000001" };
    expect(
      moveAppointmentSchema.safeParse({ ...move, startsAt: "2026-12-03T09:45:00Z" }).success,
    ).toBe(true);
    expect(
      moveAppointmentSchema.safeParse({ ...move, startsAt: "2026-12-03T10:45:00+01:00" }).success,
    ).toBe(false);
  });
});

describe("attendanceSchema", () => {
  const ids = {
    salonId: "a1000000-0000-4000-8000-00000000000a",
    appointmentId: "a8000000-0000-4000-8000-0000000000a1",
  };
  it("acepta las tres acciones y las dos vueltas", () => {
    for (const action of ["arrived", "no_show", "undo"]) {
      expect(attendanceSchema.safeParse({ ...ids, action, back: "hoy" }).success).toBe(true);
    }
    expect(attendanceSchema.safeParse({ ...ids, action: "undo", back: "cita" }).success).toBe(true);
  });
  it("rechaza otras acciones, otras vueltas e ids no válidos", () => {
    expect(attendanceSchema.safeParse({ ...ids, action: "late", back: "hoy" }).success).toBe(false);
    expect(attendanceSchema.safeParse({ ...ids, action: "arrived", back: "/x" }).success).toBe(
      false,
    );
    expect(
      attendanceSchema.safeParse({ ...ids, appointmentId: "1", action: "arrived", back: "hoy" })
        .success,
    ).toBe(false);
  });
});
