import { Temporal } from "@cortame/core";
import { expect, test } from "@playwright/test";
import { seedBookableSalon } from "./booking-helpers";
import { createOwnedSalon, expectNoA11yViolations } from "./helpers";

/**
 * Citas recurrentes (RF-29): el salón apunta una serie para un cliente fijo. Las fechas con
 * el salón cerrado no se fuerzan: se listan para elegir otra hora. Se cancela una cita o toda
 * la serie.
 */

const TZ = "Europe/Madrid";

/** El próximo día laborable (lunes a sábado) a partir de pasado mañana. */
function nextWorkingDay(): Temporal.PlainDate {
  let day = Temporal.Now.plainDateISO(TZ).add({ days: 2 });
  while (day.dayOfWeek === 7) day = day.add({ days: 1 });
  return day;
}

test.describe("citas recurrentes (RF-29)", () => {
  test("una serie semanal respeta un cierre y se cancela entera", async ({ page }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Serie ${stamp}`;
    const salonId = await createOwnedSalon(page, `serie-${stamp}@example.com`, salonName);
    const { staffIds } = await seedBookableSalon({ salonId, name: salonName, staff: ["Toni"] });
    const [toni] = staffIds;
    const day = nextWorkingDay();
    const clientName = `Marta Fija ${testInfo.project.name}`;

    // El salón cierra justo la semana siguiente (festivo o vacaciones).
    const closure = day.add({ weeks: 1 }).toString();
    await page.goto(`/panel/salones/${salonId}/horario`);
    await page.getByLabel("Desde").fill(closure);
    await page.getByLabel("Hasta").fill(closure);
    await page.getByLabel("Nombre (opcional)").fill("Festivo");
    await page.getByRole("button", { name: "Añadir día de cierre" }).click();
    await expect(page.getByRole("status")).toHaveText("Día de cierre añadido.");

    await page.goto(`/panel/salones/${salonId}/agenda/nueva?profesional=${toni}`);
    await page.getByRole("link", { name: /Corte/ }).click();
    await page.goto(page.url() + `&dia=${day.toString()}`);
    await page.getByRole("link", { name: "10:00", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "¿Para quién?" })).toBeVisible();
    await expectNoA11yViolations(page);

    // Sin elegir cuántas citas ni hasta cuándo, avisa y no pierde lo escrito.
    await page.getByLabel("Nombre del cliente").fill(clientName);
    await page.getByLabel("Móvil").fill("600 778 811");
    await page.getByLabel("Repetir cada").selectOption("1");
    await page.getByLabel("Número de citas").fill("");
    await page.getByRole("button", { name: "Apuntar la cita a las 10:00" }).click();
    await expect(page.locator(".error-summary").getByRole("link")).toHaveText([
      "Elige cuántas citas o hasta qué día (entre 2 y 52 citas).",
    ]);
    await expect(page.getByLabel("Nombre del cliente")).toHaveValue(clientName);
    await expectNoA11yViolations(page);

    // Tres citas, una por semana: la segunda cae en el cierre.
    await page.getByLabel("Número de citas").fill("3");
    await page.getByRole("button", { name: "Apuntar la cita a las 10:00" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Serie de citas" })).toBeVisible();
    await expect(page.getByText("Citas creadas: 2 de 3")).toBeVisible();
    await expect(page.getByTestId("serie-citas").getByRole("listitem")).toHaveCount(2);
    await expect(page.getByTestId("serie-conflictos").getByRole("listitem")).toHaveCount(1);
    await expect(
      page.getByTestId("serie-conflictos").getByRole("link", { name: "Elegir otra hora" }),
    ).toHaveAttribute("href", new RegExp(`dia=${day.add({ weeks: 1 }).toString()}`));
    await expectNoA11yViolations(page);

    const seriesUrl = page.url().replace(/\?.*$/, "");

    // Cancelar una sola cita de la serie deja la otra.
    await page.getByTestId("serie-citas").getByRole("link").first().click();
    await expect(page.getByTestId("serie-aviso")).toContainText(
      "Esta cita forma parte de una serie.",
    );
    await page.getByRole("link", { name: "Cancelar la cita" }).click();
    await page.getByRole("button", { name: "Sí, cancelar" }).click();
    await expect(page.getByRole("status").filter({ hasText: "cancelada" })).toBeVisible();
    await page.goto(seriesUrl);
    await expect(page.getByText("Cancelada", { exact: true })).toHaveCount(1);

    // Cancelar toda la serie, con confirmación previa.
    await page.getByRole("link", { name: "Cancelar la serie" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "¿Cancelar toda la serie?" }),
    ).toBeVisible();
    await expectNoA11yViolations(page);
    await page.getByRole("button", { name: "Sí, cancelar la serie" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Serie cancelada." })).toBeVisible();
    await expect(page.getByText("Cancelada", { exact: true })).toHaveCount(2);
    await expectNoA11yViolations(page);
  });
});
