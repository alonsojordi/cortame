import { expect, test } from "@playwright/test";
import { createOwnedSalon, expectNoA11yViolations, openSalonMenu } from "./helpers";

test.describe("equipo del salón (RF-11)", () => {
  test("da de alta un profesional con sus servicios y su tiempo propio, y lo edita", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(
      page,
      `equipo-${stamp}@example.com`,
      `Barbería Equipo ${stamp}`,
    );
    await page.goto(`/panel/salones/${salonId}/servicios`);
    await page.getByRole("button", { name: "Usar plantilla de barbería" }).click();
    await expect(page.getByRole("status")).toBeVisible();

    await page.goto(`/panel/salones/${salonId}`);
    await openSalonMenu(page);
    await page.getByRole("link", { name: "Equipo", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Equipo" })).toBeVisible();
    await expect(page.getByText("Aún no hay nadie en el equipo.", { exact: false })).toBeVisible();
    await expectNoA11yViolations(page);

    await page.getByRole("link", { name: "Añadir profesional" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Nuevo profesional" })).toBeVisible();
    // Por defecto hace todos los servicios del salón.
    await expect(page.getByLabel("Afeitado a navaja", { exact: true })).toBeChecked();
    await expectNoA11yViolations(page);

    // Sin nombre: error, y lo marcado se conserva.
    await page.getByLabel("Afeitado a navaja", { exact: true }).uncheck();
    await page.getByRole("button", { name: "Guardar profesional" }).click();
    await expect(page.locator("form").getByRole("alert")).toHaveText("Revisa los campos marcados.");
    await expect(page.getByLabel("Nombre")).toHaveAccessibleDescription("Escribe el nombre.");
    await expect(page.getByLabel("Afeitado a navaja", { exact: true })).not.toBeChecked();
    await expectNoA11yViolations(page);

    await page.getByLabel("Nombre").fill("Toni");
    await page.getByLabel("Ajuste de tiempo para Corte de hombre").selectOption("10");
    await page.getByRole("button", { name: "Guardar profesional" }).click();

    await expect(page.getByRole("status")).toHaveText("Profesional guardado.");
    const toni = page.getByRole("listitem").filter({ hasText: "Toni" });
    await expect(toni).toContainText("Servicios: 4");

    await page.getByRole("link", { name: "Editar Toni" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Editar profesional" })).toBeVisible();
    await expect(page.getByLabel("Ajuste de tiempo para Corte de hombre")).toHaveValue("10");
    await expect(page.getByLabel("Afeitado a navaja", { exact: true })).not.toBeChecked();
    await page.getByLabel("Activo", { exact: false }).uncheck();
    await page.getByRole("button", { name: "Guardar profesional" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: "Toni" })).toContainText(
      "Desactivado",
    );
  });
});
