import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "../helpers";

/**
 * Sin modo prueba en la web (como producción), la demo no se ofrece aunque la base de datos
 * la tenga cargada (ADR 0012): ni los accesos por rol ni el aviso del salón demo.
 */
test("sin modo prueba no se ofrece la demo", async ({ page }) => {
  await page.goto("/entrar");
  await expect(page.getByLabel("Email")).toBeVisible();
  // La CI tiene TEST_LOGIN_ENABLED también en esta web (ADR 0005): el botón aparece por la
  // cuenta de prueba, pero dentro no está la demo.
  await page.getByText("Activar modo test").click();
  await expect(page.getByRole("button", { name: "Entrar como cuenta de prueba" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Prueba Cortame sin registrarte" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Entrar como gestor" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Entrar como administrador" })).toHaveCount(0);
  await expectNoA11yViolations(page);

  await page.goto("/s/demo-barberia-toni");
  await expect(page.getByRole("heading", { level: 1, name: "Elige servicio" })).toBeVisible();
  await expect(page.getByText("Salón de demostración", { exact: false })).toHaveCount(0);
});

test("sin modo prueba, el buscador no muestra las peluquerías de la demo", async ({ page }) => {
  await page.goto("/buscar?q=demo");
  await expect(page.getByRole("region", { name: "Resultados" })).toBeVisible();
  await expect(page.getByRole("link", { name: /\(demo\)/ })).toHaveCount(0);
});
