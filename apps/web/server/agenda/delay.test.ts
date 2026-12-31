import { Temporal } from "@cortame/core";
import { describe, expect, it } from "vitest";
import { delayedAppointments, messageLinks, parseDelay } from "./delay";
import type { AgendaAppointment } from "./queries";

const at = (time: string) => Temporal.Instant.from(`2026-12-01T${time}:00Z`);
function appointment(
  id: string,
  start: string,
  end: string,
  extra: Partial<AgendaAppointment> = {},
) {
  const base: AgendaAppointment = {
    id,
    staffId: "toni",
    start: at(start),
    end: at(end),
    status: "confirmed",
    arrivedAt: null,
    remindedAt: null,
    confirmed: false,
    source: "manual",
    serviceName: "Corte",
    clientName: "Ana",
    clientPhone: "+34600111222",
    locale: "es",
  };
  return { ...base, ...extra };
}

describe("parseDelay", () => {
  it("solo 10, 15 o 30 minutos", () => {
    expect(parseDelay("15")).toBe(15);
    expect(parseDelay("20")).toBeNull();
    expect(parseDelay(undefined)).toBeNull();
  });
});

describe("delayedAppointments", () => {
  it("las que quedan de los profesionales elegidos, en orden y sin las que ya llegaron", () => {
    const list = [
      appointment("c", "12:00", "12:30"),
      appointment("a", "09:00", "09:30"),
      appointment("b", "10:00", "10:45"),
      appointment("d", "11:00", "11:30", { staffId: "marta" }),
      appointment("e", "11:30", "12:00", { status: "no_show" }),
      appointment("f", "10:30", "11:00", { arrivedAt: at("10:25") }),
    ];
    expect(delayedAppointments(list, new Set(["toni"]), at("10:15")).map((a) => a.id)).toEqual([
      "b",
      "c",
    ]);
  });
});

describe("messageLinks", () => {
  it("WhatsApp sin el + y SMS con el número en E.164, con el texto codificado", () => {
    const links = messageLinks("+34600111222", "Hola Ana, voy 15 min tarde & lo siento");
    expect(links.whatsapp).toBe(
      "https://wa.me/34600111222?text=Hola%20Ana%2C%20voy%2015%20min%20tarde%20%26%20lo%20siento",
    );
    expect(links.sms).toBe(
      "sms:+34600111222?body=Hola%20Ana%2C%20voy%2015%20min%20tarde%20%26%20lo%20siento",
    );
  });
});
