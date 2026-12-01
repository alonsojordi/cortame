import { describe, expect, it } from "vitest";
import { Temporal } from "../time";
import {
  buildImportPlan,
  type ImportContext,
  parseImportDate,
  parseImportTime,
  suggestMapping,
} from "./plan";

const NOW = Temporal.Instant.from("2026-12-01T10:00:00Z");

const context: ImportContext = {
  timeZone: "Europe/Madrid",
  now: NOW,
  services: [
    { id: "svc-corte", name: "Corte" },
    { id: "svc-tinte", name: "Tinte y mechas" },
  ],
  staff: [
    { id: "st-ana", name: "Ana" },
    { id: "st-luis", name: "Luis" },
  ],
  existingPhones: new Set(["+34600000001"]),
  defaultServiceId: null,
  defaultStaffId: null,
};

describe("parseImportDate y parseImportTime", () => {
  it("entiende los formatos habituales y rechaza fechas que no existen", () => {
    expect(parseImportDate("2026-12-31")).toBe("2026-12-31");
    expect(parseImportDate("31/12/2026")).toBe("2026-12-31");
    expect(parseImportDate("1-2-26")).toBe("2026-02-01");
    expect(parseImportDate("31.12.2026")).toBe("2026-12-31");
    expect(parseImportDate("31/02/2026")).toBeNull();
    expect(parseImportDate("mañana")).toBeNull();
    expect(parseImportTime("9:30")).toBe("09:30");
    expect(parseImportTime("09.30")).toBe("09:30");
    expect(parseImportTime("10:30:00")).toBe("10:30");
    expect(parseImportTime("24:00")).toBeNull();
    expect(parseImportTime("10")).toBeNull();
  });
});

describe("suggestMapping", () => {
  it("reconoce las columnas de la exportación de Cortame", () => {
    const header = ["nombre", "movil", "email", "idioma", "notas_privadas"];
    expect(suggestMapping(header, "clients")).toEqual({ name: 0, phone: 1, email: 2 });
    const citas = [
      "id_cita",
      "fecha",
      "hora_inicio",
      "hora_fin",
      "cliente",
      "movil",
      "email_contacto",
      "servicio",
      "profesional",
    ];
    expect(suggestMapping(citas, "appointments")).toEqual({
      name: 4,
      phone: 5,
      email: 6,
      date: 1,
      time: 2,
      service: 7,
      staff: 8,
    });
  });

  it("reconoce nombres de otras agendas, con tildes y mayúsculas", () => {
    expect(
      suggestMapping(["Nombre completo", "Teléfono", "Correo electrónico"], "clients"),
    ).toEqual({
      name: 0,
      phone: 1,
      email: 2,
    });
  });

  it("deja sin columna lo que no reconoce", () => {
    expect(suggestMapping(["a", "b"], "clients")).toEqual({ name: null, phone: null, email: null });
  });
});

describe("buildImportPlan de clientes", () => {
  const mapping = { name: 0, phone: 1, email: 2 };

  it("normaliza móviles y emails, y salta duplicados del archivo y clientes existentes", () => {
    const plan = buildImportPlan(
      "clients",
      [
        ["Ana Pérez", "600 111 222", "ANA@Example.com"],
        ["Ana otra vez", "+34600111222", ""],
        ["Luis", "600000001", ""],
        ["Marta", "12345", ""],
      ],
      mapping,
      context,
    );
    expect(plan).toMatchObject({
      ok: true,
      rows: 4,
      duplicatesInFile: 1,
      existingClients: 1,
      newClients: 1,
      errors: [{ row: 5, code: "phone_invalid" }],
    });
    if (!plan.ok) return;
    expect(plan.clients.map((c) => [c.row, c.phone, c.email])).toEqual([
      [2, "+34600111222", "ana@example.com"],
      [4, "+34600000001", null],
    ]);
  });

  it("lista cada error con su fila y no pierde las filas buenas", () => {
    const plan = buildImportPlan(
      "clients",
      [
        ["", "600111222", ""],
        ["Ana", "no es un móvil", ""],
        ["Ana", "600111222", "sin-arroba"],
        ["x".repeat(81), "600111222", ""],
        ["Bien", "600111223", ""],
      ],
      mapping,
      context,
    );
    expect(plan.ok && plan.errors).toEqual([
      { row: 2, code: "name_missing" },
      { row: 3, code: "phone_invalid" },
      { row: 4, code: "email_invalid" },
      { row: 5, code: "name_too_long" },
    ]);
    expect(plan.ok && plan.clients).toHaveLength(1);
  });

  it("pide las columnas obligatorias", () => {
    expect(buildImportPlan("clients", [], { name: 0 }, context)).toEqual({
      ok: false,
      reason: "missing_mapping",
      fields: ["phone"],
    });
  });

  it("no ejecuta una fórmula: la guarda como texto", () => {
    const plan = buildImportPlan(
      "clients",
      [['=HYPERLINK("x")', "600111222", ""]],
      mapping,
      context,
    );
    expect(plan.ok && plan.clients[0]?.name).toBe('=HYPERLINK("x")');
  });

  it("aguanta un volumen grande", () => {
    const rows = Array.from({ length: 2000 }, (_, i) => [
      `Cliente ${i}`,
      `+3461${String(1000000 + i)}`,
      "",
    ]);
    const plan = buildImportPlan("clients", rows, mapping, context);
    expect(plan.ok && plan.clients).toHaveLength(2000);
  });
});

describe("buildImportPlan de citas", () => {
  const mapping = { name: 0, phone: 1, email: null, date: 2, time: 3, service: 4, staff: 5 };

  it("pasa la hora local del salón a UTC, con horario de invierno y de verano", () => {
    const plan = buildImportPlan(
      "appointments",
      [
        ["Ana", "600111222", "15/12/2026", "10:30", "corte", "ANA"],
        ["Luis", "600111223", "2027-07-15", "10:30", "Tinte y mechas", "Luis"],
      ],
      mapping,
      context,
    );
    expect(plan.ok && plan.appointments.map((a) => [a.startsAt, a.serviceId, a.staffId])).toEqual([
      ["2026-12-15T09:30:00Z", "svc-corte", "st-ana"],
      ["2027-07-15T08:30:00Z", "svc-tinte", "st-luis"],
    ]);
  });

  it("acepta fecha y hora en la misma celda", () => {
    const plan = buildImportPlan(
      "appointments",
      [["Ana", "600111222", "15/12/2026 10:30", "", "Corte", "Ana"]],
      mapping,
      context,
    );
    expect(plan.ok && plan.appointments[0]?.startsAt).toBe("2026-12-15T09:30:00Z");
  });

  it("rechaza lo pasado, lo desconocido y lo mal escrito, con su fila", () => {
    const plan = buildImportPlan(
      "appointments",
      [
        ["Ana", "600111222", "01/11/2026", "10:00", "Corte", "Ana"],
        ["Ana", "600111222", "15/12/2026", "10:00", "Masaje", "Ana"],
        ["Ana", "600111222", "15/12/2026", "10:00", "Corte", "Nadie"],
        ["Ana", "600111222", "32/12/2026", "10:00", "Corte", "Ana"],
        ["Ana", "600111222", "15/12/2026", "tarde", "Corte", "Ana"],
      ],
      mapping,
      context,
    );
    expect(plan.ok && plan.errors).toEqual([
      { row: 2, code: "past" },
      { row: 3, code: "service_unknown" },
      { row: 4, code: "staff_unknown" },
      { row: 5, code: "date_invalid" },
      { row: 6, code: "time_invalid" },
    ]);
  });

  it("usa el servicio y el profesional por defecto si no hay columna o está vacía", () => {
    const plan = buildImportPlan(
      "appointments",
      [["Ana", "600111222", "15/12/2026", "10:00"]],
      { name: 0, phone: 1, date: 2, time: 3 },
      { ...context, defaultServiceId: "svc-corte", defaultStaffId: "st-luis" },
    );
    expect(plan.ok && plan.appointments[0]).toMatchObject({
      serviceId: "svc-corte",
      staffId: "st-luis",
    });
  });

  it("pide servicio y profesional si no hay columna ni valor por defecto", () => {
    expect(buildImportPlan("appointments", [], { name: 0, phone: 1, date: 2 }, context)).toEqual({
      ok: false,
      reason: "missing_mapping",
      fields: ["service", "staff"],
    });
  });

  it("cuenta una vez al cliente que tiene varias citas", () => {
    const plan = buildImportPlan(
      "appointments",
      [
        ["Ana", "600111222", "15/12/2026", "10:00", "Corte", "Ana"],
        ["Ana", "600111222", "22/12/2026", "10:00", "Corte", "Ana"],
        ["Luis", "600000001", "22/12/2026", "11:00", "Corte", "Ana"],
      ],
      mapping,
      context,
    );
    expect(plan).toMatchObject({ ok: true, newClients: 1, existingClients: 1 });
    expect(plan.ok && plan.appointments).toHaveLength(3);
  });

  it("no se atasca con una celda de fecha enorme", () => {
    const started = Date.now();
    const plan = buildImportPlan(
      "appointments",
      [["Ana", "600111222", `1${"T".repeat(500_000)}`, "", "Corte", "Ana"]],
      mapping,
      context,
    );
    expect(plan.ok && plan.errors).toEqual([{ row: 2, code: "date_invalid" }]);
    expect(Date.now() - started).toBeLessThan(1000);
  });
});
