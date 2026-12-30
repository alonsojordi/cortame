import { Temporal } from "@cortame/core";
import { describe, expect, it } from "vitest";
import { appointmentIcs } from "./calendar";
import type { ManagedAppointment } from "./queries";

const appointment: ManagedAppointment = {
  id: "3f2b8c1e-5a4d-4c7e-9b1a-0d2e6f8a7b6c",
  sequence: 2,
  state: "active",
  startsAt: Temporal.Instant.from("2026-12-10T09:00:00Z"),
  endsAt: Temporal.Instant.from("2026-12-10T09:45:00Z"),
  serviceId: null,
  serviceName: "Corte",
  isCombo: false,
  repeat: null,
  staffId: "s1",
  staffName: "Toni",
  clientName: "Eva",
  confirmed: false,
  salon: {
    slug: "toni",
    name: "Barbería Toni",
    address: "Calle Mayor 1, Palma",
    phone: "+34600111222",
    timeZone: "Europe/Madrid",
    noticeMinutes: 60,
  },
};

describe("appointmentIcs", () => {
  // Las líneas largas se pliegan (RFC 5545 §3.1): se juntan para buscar dentro.
  const raw = appointmentIcs(
    appointment,
    "t".repeat(43),
    "es",
    "https://cortame.example",
    Temporal.Instant.from("2026-12-08T10:00:00Z"),
  );
  const ics = raw.replace(/\r\n /g, "");

  it("es un evento PUBLISH con el mismo UID que el correo y su versión", () => {
    expect(ics).toContain("METHOD:PUBLISH");
    expect(ics).toContain(`UID:${appointment.id}@cortame`);
    expect(ics).toContain("SEQUENCE:2");
    expect(ics).toContain("DTSTART:20261210T090000Z");
    expect(ics).toContain("DTEND:20261210T094500Z");
  });

  it("lleva el lugar y el enlace de gestión, y nada del cliente", () => {
    expect(ics).toContain("Calle Mayor 1\\, Palma");
    expect(ics).toContain("https://cortame.example/cita/");
    expect(ics).not.toContain("Eva");
    expect(ics).not.toContain("600111222");
  });
});
