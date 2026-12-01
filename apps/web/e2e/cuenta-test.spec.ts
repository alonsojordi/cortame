import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers";

/**
 * Cuenta de prueba test/test (ADR 0017). El seed la crea con app.demo_reset(), como staging.
 * Esta web tiene el modo prueba; la que no lo tiene está en e2e/sin-modo-prueba/.
 */
test.describe("cuenta de prueba test/test (ADR 0017)", () => {
  test("la pantalla de contraseña explica la cuenta de prueba y se entra con test/test", async ({
    page,
  }) => {
    await page.goto("/entrar/contrasena");
    await expect(
      page.getByText("En la versión de prueba: usuario test, contraseña test."),
    ).toBeVisible();
    await expectNoA11yViolations(page);

    await page.getByLabel("Email").fill("test");
    await page.getByLabel("Contraseña").fill("test");
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(page).toHaveURL(/\/panel$/);
    const main = page.getByRole("main");
    await expect(main.getByRole("link", { name: "Barbería Toni (demo)" })).toBeVisible();
    await expect(main.getByRole("link", { name: "Perruqueria Montse (demo)" })).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test("una contraseña equivocada no entra", async ({ page }) => {
    await page.goto("/entrar/contrasena");
    await page.getByLabel("Email").fill("test");
    await page.getByLabel("Contraseña").fill("otra");
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(page.getByText("El email o la contraseña no son correctos.")).toBeVisible();
    await expect(page).toHaveURL(/\/entrar\/contrasena/);
  });

  test("también en catalán", async ({ page }) => {
    await page.goto("/ca/entrar/contrasena");
    await page.getByLabel("Correu electrònic").fill("test");
    await page.getByLabel("Contrasenya").fill("test");
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(page).toHaveURL(/\/ca\/panel$/);
  });

  test("la página de entrar ya no ofrece accesos de demostración ni administración", async ({
    page,
  }) => {
    await page.goto("/entrar");
    await expect(page.getByText("Activar modo test")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Entrar como/ })).toHaveCount(0);
    await expectNoA11yViolations(page);
  });
});
