import { expect, test } from "@playwright/test";
import { createOwnedSalon, expectNoA11yViolations, openInfoTip, openSalonMenu } from "./helpers";

test.describe("horario del salón y días de cierre (RF-05)", () => {
  test("viene con L-S de 9:30 a 20:00, se cambia con descanso a mediodía y se añaden cierres", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(
      page,
      `horario-${stamp}@example.com`,
      `Peluquería Horario ${stamp}`,
    );

    await openSalonMenu(page);
    await page.getByRole("link", { name: "Horario", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Horario" })).toBeVisible();

    // Las ayudas están tras una «i»: no se ven hasta abrirla.
    const weekHelp = page.getByText("Marca los días que abres y a qué hora.");
    await expect(weekHelp).toBeHidden();
    await openInfoTip(page, "Marca los días que abres y a qué hora.");

    // Horario por defecto: de lunes a sábado, de 9:30 a 20:00; domingo cerrado.
    const monday = page.getByRole("group", { name: "Lunes" });
    const tuesday = page.getByRole("group", { name: "Martes" });
    const sunday = page.getByRole("group", { name: "Domingo" });
    await expect(monday.getByLabel("Abierto")).toBeChecked();
    await expect(monday.getByLabel("Abre", { exact: true })).toHaveValue("09:30");
    await expect(monday.getByLabel("Cierra", { exact: true })).toHaveValue("20:00");
    await expect(page.getByRole("group", { name: "Sábado" }).getByLabel("Abierto")).toBeChecked();
    await expect(sunday.getByLabel("Abierto")).not.toBeChecked();
    await expect(sunday).toContainText("Cerrado");
    await expectNoA11yViolations(page);

    // Lunes con descanso a mediodía; martes mal (cierra antes de abrir).
    // Los selectores de hora están plegados: «Editar» abre solo los de ese día.
    await expect(monday.getByLabel("Cierra", { exact: true })).toBeHidden();
    await monday.getByRole("button", { name: "Editar" }).click();
    await tuesday.getByRole("button", { name: "Editar" }).click();
    await monday.getByLabel("Cierra", { exact: true }).selectOption("14:00");
    await monday.getByLabel("Descanso a mediodía").check();
    await monday.getByLabel("Abre por la tarde").selectOption("16:30");
    await monday.getByLabel("Cierra por la tarde").selectOption("20:00");
    await tuesday.getByLabel("Cierra", { exact: true }).selectOption("09:00");
    await page.getByRole("button", { name: "Guardar horario" }).click();

    await expect(page.locator("form").getByRole("alert")).toHaveText("Revisa los días marcados.");
    await expect(tuesday.getByLabel("Cierra", { exact: true })).toHaveAccessibleDescription(
      "La hora de cierre tiene que ser posterior a la de apertura.",
    );
    // Lo marcado se conserva tras el error.
    await expect(monday.getByLabel("Abre por la tarde")).toHaveValue("16:30");
    await expectNoA11yViolations(page);

    await tuesday.getByLabel("Cierra", { exact: true }).selectOption("19:00");
    await page.getByRole("button", { name: "Guardar horario" }).click();
    await expect(page.getByRole("status")).toHaveText("Horario guardado.");
    await expect(monday.getByLabel("Cierra", { exact: true })).toHaveValue("14:00");
    await expect(monday.getByLabel("Abre por la tarde")).toHaveValue("16:30");
    await expect(tuesday.getByLabel("Cierra", { exact: true })).toHaveValue("19:00");

    // Días de cierre
    await expect(page.getByText("No hay ningún día de cierre próximo.")).toBeVisible();
    await page.getByLabel("Desde").fill("2030-12-24");
    await page.getByLabel("Hasta").fill("2030-12-23");
    await page.getByRole("button", { name: "Añadir día de cierre" }).click();
    await expect(page.getByLabel("Hasta")).toHaveAccessibleDescription(
      "El último día no puede ser anterior al primero.",
    );
    await expectNoA11yViolations(page);

    await page.getByLabel("Hasta").fill("2030-12-26");
    await page.getByLabel("Nombre (opcional)").fill("Navidad");
    await page.getByRole("button", { name: "Añadir día de cierre" }).click();
    await expect(page.getByRole("status")).toHaveText("Día de cierre añadido.");
    const navidad = page.getByRole("listitem").filter({ hasText: "Navidad" });
    await expect(navidad).toContainText("Del 24 dic 2030 al 26 dic 2030");
    await expectNoA11yViolations(page);

    await page.getByRole("button", { name: "Quitar Navidad" }).click();
    await expect(page.getByRole("status")).toHaveText("Día de cierre quitado.");
    await expect(page.getByText("No hay ningún día de cierre próximo.")).toBeVisible();

    // En árabe, de derecha a izquierda, también pasa axe.
    await page.goto(`/ar/panel/salones/${salonId}/horario`);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1, name: "ساعات العمل" })).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test("una fila por día con los tramos en una línea, y copiar a todos los días", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(
      page,
      `horario-copia-${stamp}@example.com`,
      `Peluquería Copia ${stamp}`,
    );
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto(`/panel/salones/${salonId}/horario`);

    // En el móvil la semana ya no mide más de 2.000 px: una fila compacta por día (medido: 1.291 px)
    const week = page.locator(".week");
    // La semana entera cabe en pantalla y media de móvil (800 px de alto).
    expect((await week.boundingBox())?.height ?? 0).toBeLessThan(900);
    const monday = page.getByRole("group", { name: "Lunes" });
    expect((await monday.boundingBox())?.height ?? 0).toBeLessThan(120);
    await expect(monday).toContainText("09:30–20:00");
    await expectNoA11yViolations(page);
    await monday.getByRole("button", { name: "Editar" }).click();

    // Lunes con descanso a mediodía y copiar a todos los días
    await monday.getByLabel("Abre", { exact: true }).selectOption("10:00");
    await monday.getByLabel("Cierra", { exact: true }).selectOption("14:00");
    await monday.getByLabel("Descanso a mediodía").check();
    // La casilla del descanso va antes del tramo de tarde que controla
    const rest = await monday.getByLabel("Descanso a mediodía").boundingBox();
    const afternoon = await monday.getByLabel("Abre por la tarde").boundingBox();
    expect(rest?.y ?? 1e6).toBeLessThan(afternoon?.y ?? 0);
    await monday.getByLabel("Abre por la tarde").selectOption("16:00");
    await monday.getByLabel("Cierra por la tarde").selectOption("20:00");
    await monday.getByRole("button", { name: "Copiar a todos los días" }).click();
    await expect(page.getByRole("group", { name: "Domingo" })).toContainText(
      "10:00–14:00 · 16:00–20:00",
    );

    const sunday = page.getByRole("group", { name: "Domingo" });
    await expect(sunday.getByLabel("Abierto")).toBeChecked();
    await expect(sunday.getByLabel("Abre", { exact: true })).toHaveValue("10:00");
    await expect(sunday.getByLabel("Cierra por la tarde")).toHaveValue("20:00");
    await expectNoA11yViolations(page);

    await page.getByRole("button", { name: "Guardar horario" }).click();
    await expect(page.getByRole("status")).toHaveText("Horario guardado.");
    await page.reload();
    const saturday = page.getByRole("group", { name: "Sábado" });
    await expect(saturday.getByLabel("Descanso a mediodía")).toBeChecked();
    await expect(saturday.getByLabel("Abre por la tarde")).toHaveValue("16:00");
    await expect(page.getByRole("group", { name: "Domingo" }).getByLabel("Abierto")).toBeChecked();
  });
});
