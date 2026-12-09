import { expect, test } from "@playwright/test";
import { createOwnedSalon, expectNoA11yViolations } from "./helpers";

test.describe("horario de cada profesional y ausencias (RF-12)", () => {
  test("usa el horario del salón por defecto, se le da uno propio y se apuntan ausencias", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(
      page,
      `turnos-${stamp}@example.com`,
      `Barbería Turnos ${stamp}`,
    );

    await page.goto(`/panel/salones/${salonId}/equipo/nuevo`);
    await page.getByLabel("Nombre").fill("Laia");
    await page.getByRole("button", { name: "Guardar profesional" }).click();
    await expect(page.getByRole("status")).toHaveText("Profesional guardado.");

    await page.getByRole("link", { name: "Horario y ausencias de Laia" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Horario de Laia" })).toBeVisible();

    // Por defecto, el mismo que el salón; los días no se muestran.
    await expect(page.getByLabel("El mismo que el salón")).toBeChecked();
    await expect(page.getByLabel("El mismo que el salón")).toHaveAccessibleDescription(
      "Lunes a Sábado 09:30–20:00",
    );
    await expect(page.getByRole("group", { name: "Lunes" })).toBeHidden();
    await expectNoA11yViolations(page);

    // Otro horario: solo martes a sábado, y el martes con descanso.
    await page.getByLabel("Otro horario").check();
    const monday = page.getByRole("group", { name: "Lunes" });
    const tuesday = page.getByRole("group", { name: "Martes" });
    await expect(monday.getByLabel("Abre", { exact: true })).toHaveValue("09:30");
    await monday.getByLabel("Abierto").uncheck();
    await tuesday.getByRole("button", { name: "Editar" }).click();
    await tuesday.getByLabel("Cierra", { exact: true }).selectOption("14:00");
    await tuesday.getByLabel("Descanso a mediodía").check();
    await tuesday.getByLabel("Abre por la tarde").selectOption("13:00");
    await page.getByRole("button", { name: "Guardar horario" }).click();
    await expect(tuesday.getByLabel("Abre por la tarde")).toHaveAccessibleDescription(
      "La tarde tiene que empezar después de cerrar a mediodía.",
    );
    await expectNoA11yViolations(page);

    await tuesday.getByLabel("Abre por la tarde").selectOption("16:00");
    await page.getByRole("button", { name: "Guardar horario" }).click();
    await expect(page.getByRole("status")).toHaveText("Horario guardado.");
    await expect(page.getByLabel("Otro horario")).toBeChecked();
    await expect(monday.getByLabel("Abierto")).not.toBeChecked();
    await expect(tuesday.getByLabel("Abre por la tarde")).toHaveValue("16:00");

    // Ausencias: vacaciones de varios días y un rato de un día.
    await expect(page.getByText("No hay ninguna ausencia próxima.")).toBeVisible();
    await expect(page.getByLabel("Todo el día")).toBeChecked();
    await page.getByLabel("Desde").fill("2030-08-05");
    await page.getByLabel("Hasta").fill("2030-08-09");
    await page.getByRole("button", { name: "Apuntar ausencia" }).click();
    await expect(page.getByRole("status")).toHaveText("Ausencia apuntada.");
    await expect(page.getByRole("listitem").filter({ hasText: "Del 5 ago 2030" })).toContainText(
      "Del 5 ago 2030 al 9 ago 2030",
    );

    await page.getByLabel("Todo el día").uncheck();
    await page.getByRole("textbox", { name: "Día" }).fill("2030-09-02");
    await page.getByLabel("De", { exact: true }).selectOption("12:00");
    await page.getByLabel("A", { exact: true }).selectOption("11:00");
    await page.getByRole("button", { name: "Apuntar ausencia" }).click();
    await expect(page.getByLabel("A", { exact: true })).toHaveAccessibleDescription(
      "La hora final tiene que ser posterior a la inicial.",
    );
    await page.getByLabel("A", { exact: true }).selectOption("13:30");
    await page.getByRole("button", { name: "Apuntar ausencia" }).click();
    await expect(page.getByRole("status")).toHaveText("Ausencia apuntada.");
    await expect(page.getByText("2 sept 2030, de 12:00 a 13:30", { exact: true })).toBeVisible();
    await expectNoA11yViolations(page);

    await page
      .getByRole("button", { name: "Quitar la ausencia: 2 sept 2030, de 12:00 a 13:30" })
      .click();
    await expect(page.getByRole("status")).toHaveText("Ausencia quitada.");
    await expect(page.getByText("2 sept 2030, de 12:00 a 13:30", { exact: true })).toBeHidden();

    // Volver al horario del salón.
    await page.getByLabel("El mismo que el salón").check();
    await page.getByRole("button", { name: "Guardar horario" }).click();
    await expect(page.getByRole("status")).toHaveText("Horario guardado.");
    await expect(page.getByLabel("El mismo que el salón")).toBeChecked();

    await page.goto(`/ar/panel/salones/${salonId}/equipo`);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await page.getByRole("link", { name: "ساعات العمل والغياب لـ Laia" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Laia");
    await expectNoA11yViolations(page);
  });
});
