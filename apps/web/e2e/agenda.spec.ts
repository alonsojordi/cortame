import { Temporal } from "@cortame/core";
import { expect, test } from "@playwright/test";
import { rpc, seedBookableSalon } from "./booking-helpers";
import { createOwnedSalon, expectNoA11yViolations, openSalonMenu } from "./helpers";

/**
 * Agenda del salón (RF-20): día con una columna por profesional, filtro por profesional,
 * semana y ficha de la cita. Las citas se crean con book_appointment del Supabase local.
 */

const TZ = "Europe/Madrid";

/** El próximo día laborable (lunes a sábado) a partir de pasado mañana. */
function nextWorkingDay(): Temporal.PlainDate {
  let day = Temporal.Now.plainDateISO(TZ).add({ days: 2 });
  while (day.dayOfWeek === 7) day = day.add({ days: 1 });
  return day;
}

function at(day: Temporal.PlainDate, time: string): string {
  return day
    .toPlainDateTime(Temporal.PlainTime.from(time))
    .toZonedDateTime(TZ)
    .toInstant()
    .toString();
}

test.describe("agenda del salón (RF-20)", () => {
  test("el propietario ve el día por profesional, la semana y la ficha", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Agenda ${stamp}`;
    const salonId = await createOwnedSalon(page, `agenda-${stamp}@example.com`, salonName);
    const { serviceId, staffIds } = await seedBookableSalon({
      salonId,
      name: salonName,
      staff: ["Toni", "Marta"],
    });
    const [toni, marta] = staffIds;
    const day = nextWorkingDay();
    const book = (staff: string | undefined, time: string, name: string, phone: string) =>
      rpc("book_appointment", {
        p_salon_id: salonId,
        p_service_id: serviceId,
        p_staff_ids: [staff],
        p_starts_at: at(day, time),
        p_client_name: name,
        p_client_phone: phone,
        p_client_email: `${phone.slice(1)}@example.com`,
      });
    await book(toni, "10:00", "Ana López", "+34600112233");
    await book(marta, "11:30", "Berta Ruiz", "+34600445566");

    // Desde la ficha del salón
    await page.goto(`/panel/salones/${salonId}`);
    await openSalonMenu(page);
    await page.getByRole("link", { name: "Agenda", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Agenda" })).toBeVisible();

    // El día de las citas, con todos los profesionales
    await page.goto(`/panel/salones/${salonId}/agenda?dia=${day.toString()}`);
    await expect(page.getByRole("heading", { level: 3, name: "Toni" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 3, name: "Marta" })).toBeVisible();
    await expect(page.getByText("2 citas")).toBeVisible();
    // Los controles del día son tres botones cortos; «Ver la semana» es un enlace aparte.
    await expect(page.getByRole("link", { name: "Anterior", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Hoy", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Siguiente", exact: true })).toBeVisible();
    await expect(
      page.locator(".agenda-switch").getByRole("link", { name: "Ver la semana" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /10:00 Ana López/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /11:30 Berta Ruiz/ })).toBeVisible();
    await expectNoA11yViolations(page);

    // Solo Toni
    await page.getByRole("link", { name: "Toni", exact: true }).click();
    await expect(page.getByRole("link", { name: /Ana López/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Berta Ruiz/ })).toHaveCount(0);
    await expect(page.getByText("1 cita", { exact: true })).toBeVisible();

    // Día siguiente y vuelta
    await page.getByRole("link", { name: "Siguiente", exact: true }).click();
    await expect(page.getByRole("link", { name: /Ana López/ })).toHaveCount(0);
    await page.getByRole("link", { name: "Anterior", exact: true }).click();
    await expect(page.getByRole("link", { name: /Ana López/ })).toBeVisible();

    // Semana
    await page.getByRole("link", { name: "Ver la semana" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Agenda de la semana" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Ana López" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Berta Ruiz" })).toHaveCount(0);
    await expectNoA11yViolations(page);
    await page.getByRole("link", { name: "Todos", exact: true }).click();
    await expect(page.getByRole("link", { name: "Berta Ruiz" })).toBeVisible();
    await expect(page.getByText("Con Marta")).toBeVisible();

    // Ficha de la cita
    await page.getByRole("link", { name: "Ana López" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Ana López" })).toBeVisible();
    await expect(page.getByText("Confirmada")).toBeVisible();
    await expect(page.getByText("Reserva online")).toBeVisible();
    await expect(page.getByRole("link", { name: "Llamar a Ana López" })).toHaveAttribute(
      "href",
      "tel:+34600112233",
    );
    await expectNoA11yViolations(page);
    await page.getByRole("link", { name: "Volver a la agenda" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Agenda" })).toBeVisible();
  });

  test("funciona en árabe, de derecha a izquierda y en modo oscuro", async ({ page }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Salon Agenda Ar ${stamp}`;
    const salonId = await createOwnedSalon(page, `agenda-ar-${stamp}@example.com`, salonName);
    await seedBookableSalon({ salonId, name: salonName, staff: ["Toni"] });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(`/ar/panel/salones/${salonId}/agenda`);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1, name: "جدول المواعيد" })).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test("la ficha de una cita de otro salón da 404", async ({ page }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(
      page,
      `agenda-404-${stamp}@example.com`,
      `Agenda 404 ${stamp}`,
    );
    const response = await page.goto(
      `/panel/salones/${salonId}/agenda/cita/a1000000-0000-4000-8000-000000000001`,
    );
    expect(response?.status()).toBe(404);
  });
});
