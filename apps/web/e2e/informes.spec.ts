import { expect, test } from "@playwright/test";
import { seedBookableSalon } from "./booking-helpers";
import { createOwnedSalon, expectNoA11yViolations, openSalonMenu } from "./helpers";

/**
 * «Cómo va el salón» (RF-72): el propietario ve de un vistazo ocupación, ausencias, servicios
 * y clientes que no vuelven. Un salón sin citas no muestra cifras inventadas. Los cálculos
 * con datos se prueban en pgTAP (supabase/tests/salon_report.test.sql).
 */
test.describe("informes sencillos (RF-72)", () => {
  test("un salón sin citas no inventa cifras y los periodos se cambian con enlaces", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Informes ${stamp}`;
    const salonId = await createOwnedSalon(page, `informes-${stamp}@example.com`, salonName);
    await seedBookableSalon({ salonId, name: salonName, staff: ["Toni", "Bea"] });

    await page.goto(`/panel/salones/${salonId}`);
    await openSalonMenu(page);
    await page
      .getByRole("navigation", { name: "Secciones del salón" })
      .getByRole("link", { name: "Cómo va el salón" })
      .click();
    await expect(page.getByRole("heading", { level: 1, name: "Cómo va el salón" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Esta semana" })).toHaveAttribute(
      "aria-current",
      "true",
    );

    // Ocupación: una fila por profesional, con el porcentaje escrito y una tabla equivalente.
    const occupancy = page.getByRole("region", { name: "Cuánto se ha llenado la agenda" });
    await expect(occupancy.getByText("Toni").first()).toBeVisible();
    await expect(occupancy.getByText("0 %").first()).toBeVisible();
    await expect(occupancy.getByRole("table")).toBeAttached();
    await expect(occupancy.getByRole("row")).toHaveCount(3);

    // Sin citas: ni porcentaje, ni servicios, ni clientes que llamar.
    await expect(page.getByText("Todavía no hay citas que contar en este periodo.")).toBeVisible();
    await expect(page.getByTestId("absences-summary")).toHaveCount(0);
    await expect(page.getByText("Todavía no hay citas en este periodo.")).toBeVisible();
    await expect(page.getByText("Nadie ha dejado de venir. ¡Bien!")).toBeVisible();
    await expect(page.getByText(/No aparecen ingresos ni propinas/)).toBeVisible();
    await expectNoA11yViolations(page);

    // Cambiar de periodo y de semanas sin perder la elección.
    await page.getByRole("link", { name: "Últimos 3 meses" }).click();
    await expect(page).toHaveURL(/periodo=trimestre/);
    await expect(page.getByRole("link", { name: "Últimos 3 meses" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await page.getByRole("link", { name: "12 semanas" }).click();
    await expect(page).toHaveURL(/periodo=trimestre&semanas=12/);
    // La ayuda refleja la elección, pero está tras una «i» (la de «no vuelven» es la segunda).
    const lapsedHelp = page.getByText(/12 semanas o más/);
    await expect(lapsedHelp).toBeHidden();
    const infoButton = page.getByRole("button", { name: "Más información" }).nth(1);
    await expect(async () => {
      if ((await infoButton.getAttribute("aria-expanded")) !== "true") await infoButton.click();
      await expect(infoButton).toHaveAttribute("aria-expanded", "true", { timeout: 1000 });
    }).toPass({ timeout: 10_000 });
    await expect(lapsedHelp).toBeVisible();
    await expectNoA11yViolations(page);

    // Un periodo inventado en la URL vuelve a la semana.
    await page.goto(`/panel/salones/${salonId}/informes?periodo=siglo`);
    await expect(page.getByRole("link", { name: "Esta semana" })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });
});
