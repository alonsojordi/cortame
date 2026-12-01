import { expect, test, type Browser, type Page } from "@playwright/test";
import { expectNoA11yViolations, getMagicLinkEmail } from "./helpers";

/**
 * Entrar como cliente o como peluquería, y acceso con contraseña (ADR 0013, ADR 0015).
 * Los correos (confirmación y contraseña nueva) llegan a Mailpit por el Send Email Hook.
 */

const API = process.env["E2E_SUPABASE_URL"] ?? "http://127.0.0.1:54321";

/** Cuenta ya confirmada, sin correo enviado (así no choca con el límite de 1 correo/min). */
async function createConfirmedUser(email: string): Promise<void> {
  const secret = process.env["E2E_SUPABASE_SECRET_KEY"];
  if (!secret) throw new Error("Falta E2E_SUPABASE_SECRET_KEY (clave secreta del Supabase local)");
  const response = await fetch(`${API}/auth/v1/admin/users`, {
    method: "POST",
    headers: {
      apikey: secret,
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, email_confirm: true }),
  });
  if (!response.ok) throw new Error(`admin/users: ${response.status}`);
}

async function freshPage(browser: Browser, page: Page): Promise<Page> {
  const context = await browser.newContext({
    ...(page.viewportSize() ? { viewport: page.viewportSize() } : {}),
    locale: "es-ES",
  });
  return context.newPage();
}

async function signInWithPassword(page: Page, email: string, password: string) {
  await page.goto("/entrar/contrasena");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}

test.describe("entrar como cliente o como peluquería (ADR 0015)", () => {
  test("/entrar ofrece las dos puertas; el cliente va al buscador sin cuenta", async ({ page }) => {
    await page.goto("/entrar");
    await expect(page.getByRole("heading", { level: 1, name: "Entrar" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Soy cliente" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Soy peluquería" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Entrar con contraseña" })).toBeVisible();
    await expect(page.locator('a[href*="/admin"]')).toHaveCount(0);
    await expectNoA11yViolations(page);

    await page.getByRole("link", { name: "Buscar mi peluquería" }).click();
    await expect(page).toHaveURL(/\/buscar$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Busca tu peluquería" }),
    ).toBeVisible();
  });

  test("crea una cuenta con contraseña, la confirma y vuelve a entrar con ella", async ({
    page,
    browser,
  }, testInfo) => {
    const email = `clave-${testInfo.project.name}-${Date.now()}@example.com`;
    const password = "tijeras2026";

    await page.goto("/entrar");
    await page.getByRole("link", { name: "Crear una cuenta con contraseña" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Crea tu cuenta" })).toBeVisible();
    await expectNoA11yViolations(page);

    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña").fill("corta");
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(
      "La contraseña es débil: usa al menos 8 caracteres, con letras y números.",
    );
    await expect(page.getByLabel("Contraseña")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel("Email")).toHaveValue(email);
    await expectNoA11yViolations(page);

    await page.getByLabel("Contraseña").fill(password);
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page.getByRole("status")).toContainText("Te hemos enviado un correo");

    // Sin confirmar el email, aún no entra.
    const other = await freshPage(browser, page);
    await signInWithPassword(other, email, password);
    await expect(other.getByRole("main").getByRole("alert")).toContainText(
      "Primero confirma tu email",
    );

    const { link } = await getMagicLinkEmail(email);
    await page.goto(link);
    await expect(page).toHaveURL(/\/panel$/);

    // Con la contraseña equivocada, mismo mensaje que si la cuenta no existiera.
    await signInWithPassword(other, email, "otra2026x");
    await expect(other.getByRole("main").getByRole("alert")).toHaveText(
      "El email o la contraseña no son correctos.",
    );
    await expectNoA11yViolations(other);
    await signInWithPassword(other, `nadie-${email}`, password);
    await expect(other.getByRole("main").getByRole("alert")).toHaveText(
      "El email o la contraseña no son correctos.",
    );

    await signInWithPassword(other, email, password);
    await expect(other).toHaveURL(/\/panel$/);
  });

  test("quien entraba con enlace pide una contraseña por correo y luego entra con ella", async ({
    page,
    browser,
  }, testInfo) => {
    const email = `recupera-${testInfo.project.name}-${Date.now()}@example.com`;
    await createConfirmedUser(email);

    await page.goto("/entrar/contrasena");
    await page.getByRole("link", { name: "He olvidado la contraseña" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Crea una contraseña nueva" }),
    ).toBeVisible();
    await expectNoA11yViolations(page);
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Enviarme el enlace" }).click();
    await expect(page.getByRole("status")).toContainText("te llegará un enlace");

    const received = await getMagicLinkEmail(email);
    expect(received.subject).toContain("Crea una contraseña nueva para Cortame");
    expect(new URL(received.link).searchParams.get("type")).toBe("recovery");
    await page.goto(received.link);
    await expect(page).toHaveURL(/\/panel\/contrasena$/);
    await expect(page.getByRole("heading", { level: 1, name: "Tu contraseña" })).toBeVisible();
    await expectNoA11yViolations(page);

    await page.getByLabel("Contraseña").fill("clave2026");
    await page.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "Contraseña guardada. A partir de ahora puedes entrar con ella.",
    );

    const other = await freshPage(browser, page);
    await signInWithPassword(other, email, "clave2026");
    await expect(other).toHaveURL(/\/panel$/);
  });

  test("el enlace de contraseña nueva no se puede reutilizar ni llevar a otra web", async ({
    page,
  }) => {
    await page.goto("/auth/confirm?token_hash=aaaaaaaaaaaaaaaa&type=recovery");
    await expect(page).toHaveURL(/\/entrar\?error=enlace$/);
    await page.goto("/auth/confirm?code=aaaaaaaaaaaaaaaa&next=https://malo.example");
    await expect(page).toHaveURL(/\/entrar\?error=enlace$/);
  });
});
