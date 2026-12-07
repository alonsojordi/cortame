import { expect, test } from "@playwright/test";
import { createOwnedSalon, expectNoA11yViolations } from "./helpers";

/**
 * Textos de ayuda escondidos tras una «i» (reducir textos): la ayuda no se ve siempre, se abre
 * al pulsar la «i» (con ratón, toque o teclado) y se cierra con Escape.
 */
test("el inicio del salón esconde la ayuda tras una «i»", async ({ page }, testInfo) => {
  const stamp = `${testInfo.project.name}-${Date.now()}`;
  await createOwnedSalon(page, `ayuda-${stamp}@example.com`, `Barberia Ayuda ${stamp}`);

  const help = page.getByText("Ponlo en Instagram, en Google o en un cartel del salón.");
  await expect(help).toBeHidden();
  // El texto de presentación que repetía el menú ya no está.
  await expect(page.getByText("Elige en el menú qué quieres hacer.")).toHaveCount(0);

  // Con el botón «Copiar enlace» no hace falta enseñar la dirección: saldría duplicada.
  await expect(page.locator(".share-url")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Copiar enlace" })).toBeVisible();

  const button = page.getByRole("button", { name: "Más información" }).first();
  await expect(button).toHaveAttribute("aria-expanded", "false");
  const box = await button.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(44);
  expect(box?.height).toBeGreaterThanOrEqual(44);

  await button.focus();
  await page.keyboard.press("Enter");
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(help).toBeVisible();
  await expectNoA11yViolations(page);

  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();
  await expect(button).toHaveAttribute("aria-expanded", "false");

  // Con toque o clic también se abre.
  await button.click();
  await expect(help).toBeVisible();
  await expectNoA11yViolations(page);
});

test("crear salón esconde la ayuda de la dirección tras una «i»", async ({ page }, testInfo) => {
  const stamp = `${testInfo.project.name}-${Date.now()}`;
  await createOwnedSalon(page, `ayuda-nuevo-${stamp}@example.com`, `Barberia Nueva ${stamp}`);
  await page.goto("/panel/salon/nuevo");
  await expect(page.getByText("Con estos datos preparamos tu página")).toHaveCount(0);

  const help = page.getByText("Solo minúsculas, números y guiones.");
  await expect(help).toBeHidden();
  const button = page.getByRole("button", { name: "Más información" }).first();
  // Si se pulsa antes de que la página esté lista, el primer clic no hace nada: se reintenta.
  await expect(async () => {
    if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
    await expect(button).toHaveAttribute("aria-expanded", "true", { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await expect(help).toBeVisible();
  await expectNoA11yViolations(page);
});
