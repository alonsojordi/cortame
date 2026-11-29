import { LOCALES } from "@cortame/i18n/locales";
import { describe, expect, it } from "vitest";
import {
  bookingCalendarTexts,
  fillTemplate,
  renderBookingEmail,
  type BookingEmailData,
} from "./booking.ts";

const data: BookingEmailData = {
  kind: "confirmed",
  salonName: "Barbería <Toni>",
  serviceName: "Corte & barba",
  staffName: "Toni",
  dateLabel: "jueves, 3 de diciembre",
  timeLabel: "10:45",
  address: "Carrer Major 1",
  phone: "+34931112233",
  actionUrl: "https://cortame.test/cita/abc?x=1&y=2",
};

describe("renderBookingEmail", () => {
  it("confirma la cita con el enlace para cambiar o cancelar", () => {
    const email = renderBookingEmail("es", data);
    expect(email.subject).toBe("Cita reservada en Barbería <Toni>: jueves, 3 de diciembre, 10:45");
    expect(email.html).toContain('lang="es" dir="ltr"');
    expect(email.html).toContain("Tu cita está reservada");
    expect(email.html).toContain("jueves, 3 de diciembre a las 10:45");
    expect(email.html).toContain("Con Toni");
    expect(email.html).toContain('href="https://cortame.test/cita/abc?x=1&amp;y=2"');
    expect(email.html).toContain(">Cambiar o cancelar</a>");
    expect(email.text).toContain("Cambiar o cancelar: https://cortame.test/cita/abc?x=1&y=2");
  });

  it("escapa los textos que escribe el salón", () => {
    const email = renderBookingEmail("es", data);
    expect(email.html).toContain("Barbería &lt;Toni&gt;");
    expect(email.html).toContain("Corte &amp; barba");
    expect(email.html).not.toContain("<Toni>");
  });

  it("no carga nada de fuera: ni imágenes ni estilos remotos", () => {
    const { html } = renderBookingEmail("es", data);
    expect(html).not.toMatch(/<img|<link|url\(/i);
  });

  it("la cancelada invita a reservar otra", () => {
    const email = renderBookingEmail("es", {
      ...data,
      kind: "cancelled",
      actionUrl: "https://cortame.test/s/toni",
    });
    expect(email.subject).toBe("Cita cancelada en Barbería <Toni>");
    expect(email.html).toContain(">Reservar otra cita</a>");
    expect(email.html).not.toContain("Cambiar o cancelar");
  });

  it("omite profesional, dirección y teléfono si no los hay", () => {
    const email = renderBookingEmail("en", {
      ...data,
      kind: "changed",
      staffName: null,
      address: null,
      phone: null,
    });
    expect(email.subject).toBe(
      "Appointment changed at Barbería <Toni>: jueves, 3 de diciembre, 10:45",
    );
    expect(email.html).not.toContain("With ");
    expect(email.html).not.toContain("tel:");
  });

  it("un salto de línea en el nombre del salón no rompe el asunto", () => {
    const email = renderBookingEmail("es", { ...data, salonName: "Toni\r\nBcc: x@example.com" });
    expect(email.subject).not.toMatch(/[\r\n]/);
  });

  it("sale en árabe de derecha a izquierda, con el aviso de traducción automática", () => {
    const email = renderBookingEmail("ar", data);
    expect(email.html).toContain('dir="rtl"');
    expect(email.html).toContain("text-align:right");
  });

  it.each(LOCALES)("tiene todos los textos en %s", (locale) => {
    for (const kind of ["confirmed", "changed", "cancelled"] as const) {
      const email = renderBookingEmail(locale, { ...data, kind });
      expect(email.subject).not.toMatch(/\{\w+\}/);
      expect(email.text).not.toMatch(/\{\w+\}/);
    }
  });
});

describe("textos del calendario", () => {
  it("dan el título y la descripción del evento", () => {
    expect(bookingCalendarTexts("ca", data)).toEqual({
      summary: "Corte & barba a Barbería <Toni>",
      description: "Canviar o cancel·lar: https://cortame.test/cita/abc?x=1&y=2",
    });
  });
});

describe("fillTemplate", () => {
  it("deja las claves desconocidas tal cual", () => {
    expect(fillTemplate("{a} y {b}", { a: "1" })).toBe("1 y {b}");
  });
});

describe("modo prueba (ADR 0010)", () => {
  it('el asunto empieza por "[Prueba]" en el idioma del correo', () => {
    const normal = renderBookingEmail("es", data);
    const test = renderBookingEmail("es", data, { testMode: true });
    expect(test.subject).toBe(`[Prueba] ${normal.subject}`);
    expect(renderBookingEmail("ca", data, { testMode: true }).subject.startsWith("[Prova] ")).toBe(
      true,
    );
  });

  it("sin modo prueba, el asunto no lleva prefijo", () => {
    expect(renderBookingEmail("es", data, { testMode: false }).subject).not.toContain("[Prueba]");
  });
});
