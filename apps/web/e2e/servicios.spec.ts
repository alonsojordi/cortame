import { expect, test } from "@playwright/test";
import { createOwnedSalon, expectNoA11yViolations, signIn, openSalonMenu } from "./helpers";

test.describe("servicios con fases (RF-03, RF-10, RF-13, RF-14, RF-16)", () => {
  test("añade la plantilla, crea un servicio con exposición y lo edita", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(
      page,
      `servicios-${stamp}@example.com`,
      `Barbería Servicios ${stamp}`,
    );

    await openSalonMenu(page);
    await page.getByRole("link", { name: "Servicios", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/panel/salones/${salonId}/servicios$`));
    await expect(page.getByText("Aún no hay servicios.", { exact: false })).toBeVisible();
    await expectNoA11yViolations(page);

    // RF-03: plantilla de barbería con nombres en el idioma del salón.
    await page.getByRole("button", { name: "Usar plantilla de barbería" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "Plantilla añadida. Revisa los precios y las duraciones.",
    );
    const corte = page.getByRole("listitem").filter({ hasText: "Corte de hombre" });
    // El cliente ve 30 min; los 5 de margen (RF-13) se muestran aparte.
    await expect(corte).toContainText("30 min");
    await expect(corte).toContainText("+ 5 min de margen");
    await expect(corte).toContainText(/14,00\s€/);
    await expect(page.getByRole("button", { name: /Usar plantilla/ })).toHaveCount(0);
    await expectNoA11yViolations(page);

    // RF-14: un tinte con exposición en medio.
    await page.getByRole("link", { name: "Crear servicio" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Nuevo servicio" })).toBeVisible();
    await expectNoA11yViolations(page);
    await page.getByLabel("Nombre").fill("Tinte completo");
    // La ayuda del precio está tras una «i» y no se ve hasta abrirla.
    await expect(page.getByText("Por ejemplo, 15 o 12,50.")).toBeHidden();
    await page.getByRole("button", { name: "Más información" }).click();
    await expect(page.getByText("Por ejemplo, 15 o 12,50.")).toBeVisible();
    await page.getByLabel("Precio en euros (opcional)").fill("35,5");
    await page.getByLabel("Duración de la fase 1").fill("30");
    await page.getByRole("button", { name: "Añadir fase" }).click();
    await page.getByLabel("Tipo de la fase 2").selectOption("processing");
    await page.getByLabel("Duración de la fase 2").fill("30");
    await page.getByRole("button", { name: "Añadir fase" }).click();
    await page.getByLabel("Duración de la fase 3").fill("15");
    await page.getByLabel("Margen después (limpieza o preparación)").selectOption("10");
    await expect(page.getByText("Duración total: 75 min, más 10 min de margen")).toBeVisible();
    await page.getByRole("button", { name: "Guardar servicio" }).click();

    await expect(page.getByRole("status")).toHaveText("Servicio guardado.");
    const tinte = page.getByRole("listitem").filter({ hasText: "Tinte completo" });
    await expect(tinte).toContainText("75 min, 45 contigo");
    await expect(tinte).toContainText("+ 10 min de margen");
    await expect(tinte).toContainText(/35,50\s€/);

    // RF-16: un servicio que solo se reserva desde el salón.
    await page.getByRole("link", { name: "Editar Tinte completo" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Editar servicio" })).toBeVisible();
    await expect(page.getByLabel("Precio en euros (opcional)")).toHaveValue("35,50");
    await expect(page.getByLabel("Tipo de la fase 2")).toHaveValue("processing");
    await page.getByLabel("Nombre").fill("Tinte y peinado");
    await page.getByLabel("Se puede reservar online").uncheck();
    await page.getByRole("button", { name: "Quitar la fase 3" }).click();
    await page.getByLabel("Tipo de la fase 2").selectOption("active");
    await page.getByRole("button", { name: "Guardar servicio" }).click();

    const editado = page.getByRole("listitem").filter({ hasText: "Tinte y peinado" });
    await expect(editado).toContainText("60 min");
    await expect(editado).toContainText("Solo en el salón");
    await expect(page.getByRole("listitem").filter({ hasText: "Tinte completo" })).toHaveCount(0);
  });

  test("muestra Editar y Eliminar en cada servicio y elimina con confirmación", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(
      page,
      `servicios-borrar-${stamp}@example.com`,
      `Barbería Borrar ${stamp}`,
    );
    await page.goto(`/panel/salones/${salonId}/servicios`);
    await page.getByRole("button", { name: "Usar plantilla de barbería" }).click();

    const corte = page.getByRole("listitem").filter({ hasText: "Corte de hombre" });
    await expect(corte.getByRole("link", { name: "Editar Corte de hombre" })).toBeVisible();
    await expect(corte.getByRole("link", { name: "Eliminar Corte de hombre" })).toBeVisible();
    // Lo que se ve en pantalla es solo «Editar» y «Eliminar».
    await expect(corte.getByText("Editar", { exact: true })).toBeVisible();
    await expect(corte.getByText("Eliminar", { exact: true })).toBeVisible();
    await expectNoA11yViolations(page);

    // Cancelar no borra nada.
    await page.getByRole("link", { name: "Eliminar Corte de hombre" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "¿Eliminar «Corte de hombre»?" }),
    ).toBeVisible();
    await expectNoA11yViolations(page);
    await page.getByRole("link", { name: "Cancelar" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: "Corte de hombre" })).toHaveCount(1);

    // Confirmar elimina el servicio (no tiene citas).
    await page.getByRole("link", { name: "Eliminar Corte de hombre" }).click();
    await page.getByRole("button", { name: "Sí, eliminar" }).click();
    await expect(page.getByRole("status")).toHaveText("Servicio eliminado.");
    await expect(page.getByRole("listitem").filter({ hasText: "Corte de hombre" })).toHaveCount(0);
  });

  test("marca los errores y conserva lo escrito", async ({ page }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(
      page,
      `servicios-error-${stamp}@example.com`,
      `Peluquería Errores ${stamp}`,
    );
    await page.goto(`/panel/salones/${salonId}/servicios/nuevo`);

    await page.getByLabel("Categoría (opcional)").fill("Color");
    await page.getByLabel("Es un precio «desde»", { exact: false }).check();
    await page.getByRole("button", { name: "Añadir fase" }).click();
    await page.getByLabel("Tipo de la fase 2").selectOption("processing");
    await page.getByRole("button", { name: "Guardar servicio" }).click();

    await expect(page.locator("form").getByRole("alert")).toHaveText("Revisa los campos marcados.");
    await expect(page.getByLabel("Nombre")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel("Precio en euros (opcional)")).toHaveAccessibleDescription(
      /Para un precio «desde», escribe el precio\./,
    );
    await expect(page.getByRole("group", { name: "Tiempo" })).toHaveAccessibleDescription(
      /La primera y la última fase son contigo/,
    );
    await expect(page.getByLabel("Categoría (opcional)")).toHaveValue("Color");
    await expect(page.getByLabel("Tipo de la fase 2")).toHaveValue("processing");
    await expectNoA11yViolations(page);
  });

  test("un salón ajeno o inexistente responde 404", async ({ page }, testInfo) => {
    await signIn(page, `servicios-404-${testInfo.project.name}-${Date.now()}@example.com`);
    const response = await page.goto(
      "/panel/salones/00000000-0000-4000-8000-000000000000/servicios",
    );
    expect(response?.status()).toBe(404);
  });
});
