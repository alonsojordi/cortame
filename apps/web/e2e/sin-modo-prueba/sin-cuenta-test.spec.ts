import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "../helpers";

/**
 * Sin modo prueba en la web (como producción), "test" no es un usuario especial (ADR 0017):
 * no aparece la ayuda y, aunque la base de datos tenga la cuenta, no se puede entrar con ella.
 */
test("sin modo prueba, test/test no entra y no hay ayuda", async ({ page }) => {
  await page.goto("/entrar/contrasena");
  await expect(page.getByText("usuario test", { exact: false })).toHaveCount(0);
  await expectNoA11yViolations(page);

  await page.getByLabel("Email").fill("test");
  await page.getByLabel("Contraseña").fill("test");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByText("El email o la contraseña no son correctos.")).toBeVisible();
  await expect(page).toHaveURL(/\/entrar\/contrasena/);
});
