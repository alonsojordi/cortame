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

  test("cada profesional tiene su color en la agenda: se asigna solo y se puede cambiar", async ({
    page,
  }, testInfo) => {
    test.setTimeout(60_000);
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(
      page,
      `equipo-color-${stamp}@example.com`,
      `Barbería Color ${stamp}`,
    );

    // El primero recibe el primer color de la paleta; el segundo, el siguiente libre.
    await page.goto(`/panel/salones/${salonId}/equipo/nuevo`);
    await expect(page.getByRole("radio", { name: "Verde azulado" })).toBeChecked();
    await expectNoA11yViolations(page);
    await page.getByLabel("Nombre").fill("Toni");
    await page.getByRole("button", { name: "Guardar profesional" }).click();
    await expect(page.getByRole("status")).toHaveText("Profesional guardado.");

    await page.goto(`/panel/salones/${salonId}/equipo/nuevo`);
    await expect(page.getByRole("radio", { name: "Azul", exact: true })).toBeChecked();
    await page.getByLabel("Nombre").fill("Marta");
    // Marta elige naranja
    await page.getByRole("radio", { name: "Naranja" }).check();
    await page.getByRole("button", { name: "Guardar profesional" }).click();
    await expect(page.getByRole("status")).toHaveText("Profesional guardado.");

    // El color elegido se conserva al editar
    await page.getByRole("link", { name: "Editar Marta" }).click();
    await expect(page.getByRole("radio", { name: "Naranja" })).toBeChecked();
    await expectNoA11yViolations(page);

    // En la agenda, la cabecera de cada columna lleva su nombre (el color nunca va solo)
    await page.goto(`/panel/salones/${salonId}/agenda?profesional=todos`);
    await expect(page.getByRole("heading", { level: 3, name: "Toni" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 3, name: "Marta" })).toBeVisible();
    await expect(page.locator("section.agenda-column.prof-2 .agenda-head")).toHaveText("Marta");
  });
});
