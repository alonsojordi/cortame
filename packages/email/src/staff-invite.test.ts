import { LOCALES } from "@cortame/i18n/locales";
import { describe, expect, it } from "vitest";
import { renderStaffInviteEmail } from "./staff-invite.ts";

const data = {
  salonName: "Barbería <Toni>\r\nBcc: x@y.z",
  staffName: "Marta",
  email: "marta@example.com",
  loginUrl: "https://cortame.test/entrar?a=1&b=2",
};

describe("renderStaffInviteEmail", () => {
  it("nombra el salón, la persona y el email con el que entrar", () => {
    const email = renderStaffInviteEmail("es", data);
    expect(email.subject).toBe("Barbería <Toni> Bcc: x@y.z te invita a Cortame");
    expect(email.text).toContain("como Marta");
    expect(email.text).toContain("marta@example.com");
    expect(email.text).toContain("https://cortame.test/entrar?a=1&b=2");
  });

  it("escapa el HTML y no deja saltos de línea en el asunto", () => {
    const email = renderStaffInviteEmail("es", data);
    expect(email.subject).not.toMatch(/[\r\n]/);
    expect(email.html).not.toContain("<Toni>");
    expect(email.html).toContain("&lt;Toni&gt;");
    expect(email.html).toContain('href="https://cortame.test/entrar?a=1&amp;b=2"');
  });

  it.each(LOCALES)("%s: idioma, dirección y prefijo de prueba", (locale) => {
    const email = renderStaffInviteEmail(locale, data, { testMode: true });
    expect(email.html).toContain(`lang="${locale}"`);
    expect(email.html).toContain(`dir="${locale === "ar" ? "rtl" : "ltr"}"`);
    expect(email.subject.startsWith("[")).toBe(true);
  });
});
