import { expect, test } from "@playwright/test";
import {
  adminMagicLink,
  enrollTotp,
  expectNoA11yViolations,
  signIn,
  totp,
  openAccountMenu,
  openSalonMenu,
} from "./helpers";

test.describe("verificación en dos pasos para propietarios (RNF-01)", () => {
  test("deja aplazar la MFA, la recuerda en el panel y la pide al volver cuando está activada", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const email = `mfa-${stamp}@example.com`;
    await signIn(page, email);
    await page.goto("/panel/salon/nuevo");
    await page.getByLabel("Nombre del salón").fill(`Salón MFA ${stamp}`);
    await page.getByLabel("He leído y acepto el contrato de encargo del tratamiento").check();
    await page.getByRole("button", { name: "Crear salón" }).click();
    await expect(page).toHaveURL(/\/panel\/seguridad\/activar\?creado=1$/);
    await expectNoA11yViolations(page);

    // ADR 0007: se puede configurar más tarde y usar el salón sin MFA.
    await page.getByRole("link", { name: "Configurar más tarde" }).click();
    await expect(page).toHaveURL(/\/panel$/);
    const reminder = page.getByRole("region", { name: "Protege tu cuenta" });
    await expect(reminder).toBeVisible();
    await expectNoA11yViolations(page);

    // Sin MFA activada, el propietario ya puede guardar cambios en su salón.
    await page.getByRole("link", { name: `Salón MFA ${stamp}` }).click();
    await openSalonMenu(page);
    await page.getByRole("link", { name: "Servicios", exact: true }).click();
    await page.getByRole("button", { name: "Usar plantilla de peluquería" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "Plantilla añadida. Revisa los precios y las duraciones.",
    );

    // El recordatorio lleva a la activación.
    await page.goto("/panel");
    await reminder.getByRole("link", { name: "Activar ahora" }).click();
    await expect(page).toHaveURL(/\/panel\/seguridad\/activar$/);

    // Un código incorrecto no activa nada.
    await page.getByRole("button", { name: "Empezar" }).click();
    await expect(page.getByRole("img", { name: /Código QR/ })).toBeVisible();
    await page.getByLabel("Código de 6 cifras").fill("000000");
    await page.getByRole("button", { name: "Activar" }).click();
    const code = page.getByLabel("Código de 6 cifras");
    await expect(code).toHaveAttribute("aria-invalid", "true");
    await expect(code).toHaveAccessibleDescription(/no es válido o ha caducado/);
    await expectNoA11yViolations(page);

    // La página recargada empieza de nuevo y deja activarla con un código válido.
    await page.reload();
    const secret = await enrollTotp(page);
    await expect(page.getByText(`Salón MFA ${stamp}`)).toBeVisible();
    // Con la MFA activada, el recordatorio desaparece.
    await expect(page.getByRole("region", { name: "Protege tu cuenta" })).toHaveCount(0);

    // Nuevo acceso: tras el enlace mágico, pide el código.
    await openAccountMenu(page);
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/entrar$/);
    await page.goto(await adminMagicLink(email));
    await expect(page).toHaveURL(/\/panel\/seguridad\/verificar$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Verificación en dos pasos");
    await expectNoA11yViolations(page);

    await page.getByLabel("Código de 6 cifras").fill("111111");
    await page.getByRole("button", { name: "Verificar" }).click();
    await expect(page.getByLabel("Código de 6 cifras")).toHaveAttribute("aria-invalid", "true");

    await page.getByLabel("Código de 6 cifras").fill(totp(secret));
    await page.getByRole("button", { name: "Verificar" }).click();
    await expect(page).toHaveURL(/\/panel$/);
    await expect(page.getByText(`Salón MFA ${stamp}`)).toBeVisible();
  });

  test("sin sesión, las páginas de MFA redirigen a entrar", async ({ page }) => {
    await page.goto("/panel/seguridad/activar");
    await expect(page).toHaveURL(/\/entrar$/);
    await page.goto("/panel/seguridad/verificar");
    await expect(page).toHaveURL(/\/entrar$/);
  });
});
