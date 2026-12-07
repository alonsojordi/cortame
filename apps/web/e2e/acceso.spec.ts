import { expect, test } from "@playwright/test";
import {
  collectConsoleErrors,
  expectNoA11yViolations,
  getMagicLink,
  getMagicLinkEmail,
  openAccountMenu,
} from "./helpers";

test.describe("acceso con enlace mágico", () => {
  test("pide el enlace, entra al panel, rechaza reutilizarlo y cierra sesión", async ({
    page,
  }, testInfo) => {
    const errors = collectConsoleErrors(page);
    const email = `e2e-${testInfo.project.name}-${Date.now()}@example.com`;

    await page.goto("/entrar");
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Enviarme el enlace" }).click();
    await expect(page.getByRole("status")).toContainText("te llegará un enlace");

    const link = await getMagicLink(email);
    await page.goto(link);
    await expect(page).toHaveURL(/\/panel$/);
    await expect(page.getByText(`Hola, ${email}`)).toBeVisible();
    await expect(page.getByText("Aún no tienes ningún salón")).toBeVisible();
    await expectNoA11yViolations(page);

    await page.goto(link);
    await expect(page).toHaveURL(/\/entrar\?error=enlace$/);

    await page.goto("/panel");
    await openAccountMenu(page);
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/entrar$/);
    await page.goto("/panel");
    await expect(page).toHaveURL(/\/entrar$/);

    expect(errors.filter((e) => e.includes("Content Security Policy"))).toEqual([]);
  });

  test("el correo llega en el idioma elegido en la web y vuelve a ese idioma", async ({
    page,
  }, testInfo) => {
    const email = `e2e-ca-${testInfo.project.name}-${Date.now()}@example.com`;

    await page.goto("/ca/entrar");
    await page.getByLabel("Correu electrònic").fill(email);
    await page.getByRole("button", { name: "Envia'm l'enllaç" }).click();
    await expect(page.getByRole("status")).toBeVisible();

    const received = await getMagicLinkEmail(email);
    // Modo prueba (ADR 0010): el asunto lleva el prefijo en el idioma del correo.
    expect(received.subject).toBe("[Prova] El teu enllaç per entrar a Cortame");
    expect(received.html).toContain('lang="ca"');
    expect(new URL(received.link).searchParams.get("locale")).toBe("ca");

    await page.goto(received.link);
    await expect(page).toHaveURL(/\/ca\/panel$/);
  });

  test("un email mal escrito muestra el error sin enviar nada", async ({ page }) => {
    await page.goto("/entrar");
    await page.getByLabel("Email").fill("no-es-un-email");
    await page.getByRole("button", { name: "Enviarme el enlace" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Revisa el email" })).toBeVisible();
  });

  test("sin sesión, el panel redirige a entrar", async ({ page }) => {
    await page.goto("/panel");
    await expect(page).toHaveURL(/\/entrar$/);
  });
});

test("las cabeceras de seguridad están presentes", async ({ request }) => {
  const response = await request.get("/");
  const headers = response.headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["content-security-policy"]).toMatch(
    /script-src 'self' 'nonce-[^']+' 'strict-dynamic'/,
  );
  expect(headers["strict-transport-security"]).toContain("max-age=");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
});

test("todos los scripts de la página llevan el nonce de la CSP", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto("/entrar");
  const sinNonce = await page.evaluate(
    () => [...document.scripts].filter((script) => !script.nonce).length,
  );
  expect(sinNonce).toBe(0);
  expect(errors.filter((e) => e.includes("Content Security Policy"))).toEqual([]);
});
