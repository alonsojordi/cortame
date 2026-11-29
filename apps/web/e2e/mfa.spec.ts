import { expect, test } from "@playwright/test";
import { adminMagicLink, enrollTotp, expectNoA11yViolations, signIn, totp } from "./helpers";

test.describe("verificación en dos pasos para propietarios (RNF-01)", () => {
  test("activa la MFA al crear el salón y la pide en el siguiente acceso", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const email = `mfa-${stamp}@example.com`;
    await signIn(page, email);
    await page.goto("/panel/salon/nuevo");
    await page.getByLabel("Nombre del salón").fill(`Salón MFA ${stamp}`);
    await page.getByRole("button", { name: "Crear salón" }).click();
    await expect(page).toHaveURL(/\/panel\/seguridad\/activar\?creado=1$/);

    // Sin MFA, el panel no se abre: vuelve a la activación.
    await page.goto("/panel");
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

    // Nuevo acceso: tras el enlace mágico, pide el código.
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
