import { Temporal } from "@cortame/core";
import { describe, expect, it } from "vitest";
import { buildSalonExport, type SalonExportData } from "./salon-export";

const now = Temporal.Instant.from("2026-12-03T10:00:00Z");

const data: SalonExportData = {
  salon: {
    name: "Barbería Toni",
    timeZone: "Europe/Madrid",
    address: "Calle Mayor 1, Gijón",
    phone: null,
  },
  clients: [
    {
      name: '=HYPERLINK("http://malo.example","Ángela")',
      phone: "+34600111222",
      email: null,
      locale: "es",
      notes: "Alérgica, al amoníaco\nNo usar 6%",
      createdAt: "2026-06-01T08:00:00Z",
      anonymizedAt: null,
    },
  ],
  appointments: [
    {
      id: "a8000000-0000-4000-8000-0000000000a1",
      startsAt: "2026-11-20T23:30:00Z", // 00:30 del 21 en Madrid: cruza la medianoche
      endsAt: "2026-11-21T00:00:00Z",
      status: "completed",
      source: "online",
      contactName: "Ángela",
      contactEmail: "angela@example.com",
      createdAt: "2026-11-01T10:00:00Z",
      clientPhone: "+34600111222",
      items: [
        { position: 2, serviceName: "Barba", staffName: "Toni" },
        { position: 1, serviceName: "Corte", staffName: "Toni" },
      ],
    },
    {
      id: "a8000000-0000-4000-8000-0000000000a2",
      startsAt: "2026-12-10T09:00:00Z",
      endsAt: "2026-12-10T09:30:00Z",
      status: "confirmed",
      source: "manual",
      contactName: "Berta",
      contactEmail: null,
      createdAt: "2026-12-02T10:00:00Z",
      clientPhone: "+34600111333",
      items: [{ position: 1, serviceName: "Corte", staffName: null }],
    },
    {
      id: "a8000000-0000-4000-8000-0000000000a3",
      startsAt: "2026-12-11T09:00:00Z",
      endsAt: "2026-12-11T09:30:00Z",
      status: "cancelled",
      source: "online",
      contactName: "Carla",
      contactEmail: null,
      createdAt: "2026-12-02T10:00:00Z",
      clientPhone: "+34600111444",
      items: [{ position: 1, serviceName: "Corte", staffName: null }],
    },
  ],
  services: [
    {
      name: "Corte",
      category: null,
      priceCents: 1250,
      priceFrom: false,
      minutes: 30,
      bufferMinutes: 5,
      onlineBookable: true,
      active: true,
    },
  ],
  staff: [{ name: "Toni", active: true, hasAccount: true }],
  technicalNotes: [
    {
      clientName: "Ángela",
      clientPhone: "+34600111222",
      createdAt: "2026-11-21T10:00:00Z",
      body: "6.3 + 20 vol",
    },
  ],
};

function file(name: string) {
  const found = buildSalonExport(data, now).find((f) => f.name === name);
  if (!found) throw new Error(`falta ${name}`);
  return found.data.toString("utf8");
}

describe("buildSalonExport", () => {
  it("genera todos los archivos", () => {
    expect(buildSalonExport(data, now).map((f) => f.name)).toEqual([
      "LEEME.txt",
      "clientes.csv",
      "citas.csv",
      "servicios.csv",
      "equipo.csv",
      "notas-tecnicas.csv",
      "citas-futuras.ics",
    ]);
  });

  it("los CSV llevan BOM de UTF-8 y conservan las tildes", () => {
    for (const name of [
      "clientes.csv",
      "citas.csv",
      "servicios.csv",
      "equipo.csv",
      "notas-tecnicas.csv",
    ]) {
      expect(file(name).startsWith("﻿"), name).toBe(true);
    }
    expect(file("citas.csv")).toContain("Ángela");
  });

  it("neutraliza las fórmulas y entrecomilla los saltos de línea de las notas", () => {
    const csv = file("clientes.csv");
    expect(csv).toContain(`"'=HYPERLINK(""http://malo.example"",""Ángela"")"`);
    expect(csv).toContain('"Alérgica, al amoníaco\nNo usar 6%"');
    expect(csv).toContain("+34600111222");
    expect(csv).not.toContain("'+34600111222");
  });

  it("las citas salen con fecha y horas de la zona del salón, una fila por servicio y por orden", () => {
    const rows = file("citas.csv").split("\r\n");
    expect(rows[1]).toContain("2026-11-21,00:30,01:00");
    expect(rows[1]).toContain(",Corte,Toni,");
    expect(rows[2]).toContain(",Barba,Toni,");
    expect(rows[3]).toContain("2026-12-10,10:00,10:30");
  });

  it("el .ics solo lleva las citas futuras pendientes o confirmadas", () => {
    const ics = file("citas-futuras.ics");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).toContain("UID:a8000000-0000-4000-8000-0000000000a2@cortame");
    expect(ics).not.toContain("a3@cortame");
    expect(ics).not.toContain("a1@cortame");
  });

  it("los precios van con punto decimal y sin símbolo", () => {
    expect(file("servicios.csv")).toContain("Corte,,12.50,no,30,5,sí,sí");
  });
});
