import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers";

// La CI arranca la web con TEST_LOGIN_ENABLED=true, como en las previews (ADR 0005).
// Que en producción nunca se active lo cubre server/auth/test-login-config.test.ts.
test.describe("acceso de prueba sin correo (ADR 0005)", () => {
  test("entra al panel con la cuenta de prueba sin esperar ningún correo", async ({ page }) => {
    await page.goto("/entrar");
    // Está dentro del botón "Activar modo test" (ADR 0012).
    await page.getByText("Activar modo test").click();
    const button = page.getByRole("button", { name: "Entrar como cuenta de prueba" });
    await expect(button).toBeVisible();
    await expectNoA11yViolations(page);

    await button.click();
    await expect(page).toHaveURL(/\/panel$/);
    await expect(page.getByText("pruebas@example.com")).toBeVisible();
  });

  test("funciona también en catalán y vuelve al panel en ese idioma", async ({ page }) => {
    await page.goto("/ca/entrar");
    await page.getByText("Activar el mode de prova").click();
    await page.getByRole("button", { name: "Entrar amb el compte de prova" }).click();
    await expect(page).toHaveURL(/\/ca\/panel$/);
  });
});
