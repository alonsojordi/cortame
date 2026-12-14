import { expect, test } from "@playwright/test";
import { seedBookableSalon } from "./booking-helpers";
import { createOwnedSalon, expectNoA11yViolations, openInfoTip, openSalonMenu } from "./helpers";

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

    // Los tres botones de periodo caben en una línea cada uno, también a 375 px.
    const heights = await page
      .locator(".report-periods")
      .first()
      .locator("a")
      .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
    expect(new Set(heights).size).toBe(1);
    expect(Math.max(...heights)).toBeLessThan(60);

    // Cambiar de periodo y de semanas sin perder la elección.
    await page.getByRole("link", { name: "3 meses" }).click();
    await expect(page).toHaveURL(/periodo=trimestre/);
    await expect(page.getByRole("link", { name: "3 meses" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await page.getByRole("link", { name: "12 semanas" }).click();
    await expect(page).toHaveURL(/periodo=trimestre&semanas=12/);
    // La ayuda refleja la elección, pero está tras una «i» (la de «no vuelven» es la segunda).
    const lapsedHelp = page.getByText(/12 semanas o más/);
    await expect(lapsedHelp).toBeHidden();
    await openInfoTip(page, /12 semanas o más/, 1);
    await expectNoA11yViolations(page);

    // Un periodo inventado en la URL vuelve a la semana.
    await page.goto(`/panel/salones/${salonId}/informes?periodo=siglo`);
    await expect(page.getByRole("link", { name: "Esta semana" })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  test("en el móvil cabe en pantalla, los periodos van en una fila y cada profesional muestra lo que le queda libre", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Informes Movil ${stamp}`;
    const salonId = await createOwnedSalon(page, `informes-movil-${stamp}@example.com`, salonName);
    await seedBookableSalon({ salonId, name: salonName, staff: ["Toni", "Bea"] });
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto(`/panel/salones/${salonId}/informes?periodo=trimestre&semanas=12`);
    await expect(page.getByRole("heading", { level: 1, name: "Cómo va el salón" })).toBeVisible();

    // Sin scroll horizontal: la página no es más ancha que la pantalla.
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      inner: window.innerWidth,
      wide: [...document.querySelectorAll("body *")]
        .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1)
        .slice(0, 6)
        .map((el) => `${el.tagName}.${el.className}`),
    }));
    expect(widths.scroll, widths.wide.join(" | ")).toBeLessThanOrEqual(widths.inner);

    // Los tres periodos caben en una sola fila.
    const tops = await page
      .getByRole("navigation", { name: "Periodo" })
      .getByRole("link")
      .evaluateAll((links) => links.map((l) => Math.round(l.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);

    // Lo que queda libre de la semana, por profesional; con coma decimal en castellano.
    const occupancy = page.getByRole("region", { name: "Cuánto se ha llenado la agenda" });
    await expect(occupancy.getByText(/Libre lo que queda de semana: /)).toHaveCount(2);
    await expect(occupancy.getByText(/\d\.\d h/)).toHaveCount(0);
    await expectNoA11yViolations(page);
  });
});
