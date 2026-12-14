import { describe, expect, it } from "vitest";
import {
  ANY_STAFF,
  bookingRequestSchema,
  bookingStepSchema,
  comboBookingRequestSchema,
  attendanceSchema,
  reminderSchema,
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

  it("basta con el móvil: el email vacío no cuenta", () => {
    const parsed = bookingRequestSchema.parse({ ...valid, email: "  " });
    expect(parsed.phone).toBe("+34600112233");
    expect(parsed.email).toBeUndefined();
  });

  it("basta con el email: el móvil vacío no cuenta", () => {
    const parsed = bookingRequestSchema.parse({ ...valid, phone: "" });
    expect(parsed.email).toBe("ana@example.com");
    expect(parsed.phone).toBeUndefined();
  });

  it("sin móvil ni email falla en `contact`, no en los campos", () => {
    const result = bookingRequestSchema.safeParse({ ...valid, phone: "", email: "" });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path[0])).toEqual(["contact"]);
  });

  it("un móvil o un email mal escritos siguen fallando aunque el otro sea válido", () => {
    expect(bookingRequestSchema.safeParse({ ...valid, email: "ana@" }).success).toBe(false);
    expect(bookingRequestSchema.safeParse({ ...valid, phone: "12" }).success).toBe(false);
  });

  it("la reserva combinada pide lo mismo: uno de los dos", () => {
    const { serviceId: _unused, ...single } = valid;
    void _unused;
    const rest = {
      ...single,
      serviceIds: [
        "a5000000-0000-4000-8000-000000000001",
        "a5000000-0000-4000-8000-000000000002",
      ].join(","),
    };
    expect(comboBookingRequestSchema.safeParse({ ...rest, email: "" }).success).toBe(true);
    expect(comboBookingRequestSchema.safeParse({ ...rest, phone: "" }).success).toBe(true);
    expect(comboBookingRequestSchema.safeParse({ ...rest, phone: "", email: "" }).success).toBe(
      false,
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
    ).toEqual({
      servicio: undefined,
      servicios: [],
      profesional: "any",
      dia: undefined,
      hora: undefined,
    });
  });

  it("lee varios servicios en una lista o repetidos, sin repetidos ni ids falsos", () => {
    const a = "11111111-1111-4111-8111-111111111111";
    const b = "22222222-2222-4222-8222-222222222222";
    expect(bookingStepSchema.parse({ servicios: `${a},${b},${a},x` }).servicios).toEqual([a, b]);
    expect(bookingStepSchema.parse({ servicios: [a, b] }).servicios).toEqual([a, b]);
    expect(bookingStepSchema.parse({}).servicios).toEqual([]);
  });
});

describe("comboBookingRequestSchema", () => {
  const ids = [1, 2, 3, 4, 5].map(
    (n) => `${n}${n}${n}${n}${n}${n}${n}${n}-1111-4111-8111-111111111111`,
  );
  const base = {
    staffId: "any",
    startsAt: "2026-12-03T09:45:00Z",
    name: "Ana",
    phone: "600 11 22 33",
    email: "ana@example.com",
    privacy: "on",
  };
  it("acepta de dos a cuatro servicios distintos", () => {
    expect(
      comboBookingRequestSchema.safeParse({ ...base, serviceIds: ids.slice(0, 2).join(",") })
        .success,
    ).toBe(true);
    expect(
      comboBookingRequestSchema.safeParse({ ...base, serviceIds: ids.slice(0, 4).join(",") })
        .success,
    ).toBe(true);
  });
  it.each([
    ["uno solo", ids.slice(0, 1).join(",")],
    ["cinco", ids.join(",")],
    ["repetidos", `${ids[0]},${ids[0]}`],
    ["vacío", ""],
  ])("rechaza %s", (_, serviceIds) => {
    expect(comboBookingRequestSchema.safeParse({ ...base, serviceIds }).success).toBe(false);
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

  it("la cita apuntada también admite solo el email, pero no ningún contacto", () => {
    const onlyEmail = manualAppointmentSchema.parse({ ...manual, phone: "", email: "a@b.es" });
    expect(onlyEmail.phone).toBeUndefined();
    expect(manualAppointmentSchema.safeParse({ ...manual, phone: "", email: "" }).success).toBe(
      false,
    );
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

describe("reminderSchema", () => {
  const ids = {
    salonId: "a1000000-0000-4000-8000-00000000000a",
    appointmentId: "a8000000-0000-4000-8000-0000000000a1",
  };
  it("acepta un salón y una cita", () => {
    expect(reminderSchema.safeParse(ids).success).toBe(true);
  });
  it("rechaza ids que no son uuid o que faltan", () => {
    expect(reminderSchema.safeParse({ ...ids, appointmentId: "1" }).success).toBe(false);
    expect(reminderSchema.safeParse({ salonId: ids.salonId }).success).toBe(false);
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
