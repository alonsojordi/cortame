import { LOCALES } from "@cortame/i18n/locales";
import { describe, expect, it } from "vitest";
import {
  buildAuthEmail,
  escapeHtml,
  renderLoginEmail,
  type SendEmailHookPayload,
} from "./index.ts";

function payload(overrides: {
  redirect_to?: string;
  site_url?: string;
  action?: string;
  metadata?: Record<string, unknown>;
}): SendEmailHookPayload {
  return {
    user: { email: "toni@example.com", user_metadata: overrides.metadata ?? {} },
    email_data: {
      token_hash: "a".repeat(56),
      redirect_to: overrides.redirect_to ?? "https://cortame.test/auth/confirm?locale=ca",
      email_action_type: overrides.action ?? "magiclink",
      site_url: overrides.site_url ?? "https://cortame.test",
    },
  };
}

function built(p: unknown) {
  const result = buildAuthEmail(p);
  if (!result.ok) throw new Error(result.reason);
  return result.email;
}

describe("buildAuthEmail", () => {
  it("usa el idioma elegido en la web (locale de redirect_to)", () => {
    const email = built(payload({ metadata: { locale: "de" } }));
    expect(email.subject).toBe("El teu enllaç per entrar a Cortame");
    expect(email.html).toContain('lang="ca"');
  });

  it("si redirect_to no trae idioma, usa el de la cuenta y si no, es", () => {
    expect(
      built(
        payload({ redirect_to: "https://cortame.test/auth/confirm", metadata: { locale: "en" } }),
      ).subject,
    ).toBe("Your link to sign in to Cortame");
    expect(
      built(payload({ redirect_to: "https://cortame.test/auth/confirm?locale=fr" })).subject,
    ).toBe("Tu enlace para entrar en Cortame");
  });

  it("el enlace apunta a /auth/confirm con token_hash y type=email, conservando el idioma", () => {
    const email = built(payload({}));
    const url = new URL(email.text.match(/https:\S+/)?.[0] ?? "");
    expect(url.origin + url.pathname).toBe("https://cortame.test/auth/confirm");
    expect(url.searchParams.get("token_hash")).toBe("a".repeat(56));
    expect(url.searchParams.get("type")).toBe("email");
    expect(url.searchParams.get("locale")).toBe("ca");
  });

  it("sin redirect_to válido usa site_url", () => {
    const email = built(payload({ redirect_to: "javascript:alert(1)" }));
    expect(email.text).toContain("https://cortame.test/auth/confirm?token_hash=");
    expect(email.html).not.toContain("javascript:");
  });

  it("rechaza cargas no válidas, tipos no soportados y URL imposibles", () => {
    expect(buildAuthEmail({})).toEqual({ ok: false, reason: "invalid_payload" });
    expect(buildAuthEmail(payload({ action: "email_change" }))).toEqual({
      ok: false,
      reason: "unsupported_action",
    });
    expect(buildAuthEmail(payload({ redirect_to: "", site_url: "nada" }))).toEqual({
      ok: false,
      reason: "invalid_link",
    });
  });

  it("acepta signup (primer acceso) igual que magiclink", () => {
    expect(buildAuthEmail(payload({ action: "signup" })).ok).toBe(true);
  });

  it("recovery: correo para crear una contraseña nueva, con type=recovery (ADR 0014)", () => {
    const email = built(payload({ action: "recovery" }));
    expect(email.subject).toBe("Crea una contrasenya nova per a Cortame");
    const url = new URL(email.text.match(/https:\S+/)?.[0] ?? "");
    expect(url.searchParams.get("type")).toBe("recovery");
    expect(url.searchParams.get("locale")).toBe("ca");
    expect(
      built(payload({ action: "recovery", redirect_to: "https://cortame.test/auth/confirm" }))
        .subject,
    ).toBe("Crea una contraseña nueva para Cortame");
  });
});

describe("renderLoginEmail", () => {
  it.each(LOCALES)("%s: html con idioma, dirección, enlace y versión de texto", (locale) => {
    const email = renderLoginEmail(
      locale,
      "https://cortame.test/auth/confirm?token_hash=x&type=email",
    );
    expect(email.html).toContain(`lang="${locale}"`);
    expect(email.html).toContain(`dir="${locale === "ar" ? "rtl" : "ltr"}"`);
    expect(email.html).toContain(
      'href="https://cortame.test/auth/confirm?token_hash=x&amp;type=email"',
    );
    expect(email.text).toContain("https://cortame.test/auth/confirm?token_hash=x&type=email");
    expect(email.html).not.toMatch(/<img|https?:\/\/(?!cortame\.test)/);
  });

  it("avisa de traducción automática solo en los idiomas automáticos", () => {
    expect(renderLoginEmail("en", "https://x.test").text).toContain("Machine translation");
    expect(renderLoginEmail("es", "https://x.test").text).not.toContain("Traducción automática");
    expect(renderLoginEmail("ca", "https://x.test").text).not.toContain("Traducció automàtica");
  });

  it("escapa el HTML", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;",
    );
  });
});

describe("modo prueba en el correo de acceso (ADR 0010)", () => {
  it("con testMode, el asunto lleva el prefijo en el idioma del correo", () => {
    const result = buildAuthEmail(payload({}), { testMode: true });
    if (!result.ok) throw new Error(result.reason);
    expect(result.email.subject).toBe("[Prova] El teu enllaç per entrar a Cortame");
    expect(renderLoginEmail("es", "https://cortame.test", { testMode: true }).subject).toBe(
      "[Prueba] Tu enlace para entrar en Cortame",
    );
  });

  it("sin testMode, el asunto no cambia", () => {
    expect(renderLoginEmail("es", "https://cortame.test").subject).toBe(
      "Tu enlace para entrar en Cortame",
    );
  });
});
