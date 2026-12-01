import { loadMessages } from "@cortame/i18n";
import { describe, expect, it } from "vitest";
import { buildPushPayload } from "./payload";

const facts = {
  salonName: "Barbería Toni",
  dateLabel: "jueves, 3 de diciembre",
  timeLabel: "10:30",
  serviceName: "Corte",
  url: "/panel/salones/abc/agenda",
  tag: "cita-1",
};

describe("buildPushPayload", () => {
  it("avisa de una cita nueva en castellano", async () => {
    const payload = buildPushPayload("booked", "es", await loadMessages("es"), facts);
    expect(payload.title).toBe("Nueva cita en Barbería Toni");
    expect(payload.body).toBe("jueves, 3 de diciembre a las 10:30 · Corte");
    expect(payload.url).toBe("/panel/salones/abc/agenda");
  });

  it("avisa de una cancelación en catalán", async () => {
    const payload = buildPushPayload("cancelled", "ca", await loadMessages("ca"), facts);
    expect(payload.title).toBe("Cita cancel·lada a Barbería Toni");
    expect(payload.body).toContain("10:30");
  });

  it("el aviso de prueba no lleva datos de ninguna cita", async () => {
    const payload = buildPushPayload("test", "en", await loadMessages("en"), facts);
    expect(payload.title).toBe("Notifications on");
    expect(payload.body).not.toContain("10:30");
  });

  it("no incluye nada más que salón, día, hora y servicio", async () => {
    for (const locale of ["es", "ca", "en", "de", "ar"] as const) {
      const payload = buildPushPayload("booked", locale, await loadMessages(locale), facts);
      expect(Object.keys(payload).sort()).toEqual(["body", "tag", "title", "url"]);
    }
  });
});
