import { Temporal } from "@cortame/core";
import { expect, test } from "@playwright/test";
import { emailFor, rpc, seedBookableSalon, waitForAppointmentEmail } from "./booking-helpers";
import { chooseDarkMode, createOwnedSalon, expectNoA11yViolations } from "./helpers";

/**
 * Citas desde la agenda (RF-21, RF-22, RF-28): apuntar una cita por teléfono, moverla a
 * otro profesional y otra hora, cancelarla, y el aviso cuando la hora se ocupa a la vez.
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

test.describe("citas desde la agenda (RF-21)", () => {
  test("el propietario apunta, mueve y cancela una cita", async ({ page }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Citas ${stamp}`;
    const salonId = await createOwnedSalon(page, `citas-${stamp}@example.com`, salonName);
    const { staffIds } = await seedBookableSalon({
      salonId,
      name: salonName,
      staff: ["Toni", "Marta"],
    });
    const [toni] = staffIds;
    const day = nextWorkingDay();
    const clientName = `Carla Gil ${testInfo.project.name}`;

    // Desde el día de Toni
    await page.goto(`/panel/salones/${salonId}/agenda?dia=${day.toString()}&profesional=${toni}`);
    await page.getByRole("link", { name: "Nueva cita" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Nueva cita" })).toBeVisible();
    await expectNoA11yViolations(page);

    // Servicio, profesional y horas en una sola pantalla; el profesional ya viene de la agenda
    await page.getByRole("link", { name: /Corte/ }).click();
    await expect(
      page.getByRole("heading", { level: 2, name: "¿Qué día y a qué hora?" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Toni", exact: true })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(page.getByRole("link", { name: "Me da igual" })).not.toHaveAttribute(
      "aria-current",
      "true",
    );
    await expectNoA11yViolations(page);
    await page.getByRole("link", { name: "10:00", exact: true }).click();

    // Datos del cliente: un error no borra lo escrito
    await expect(page.getByRole("heading", { level: 1, name: "¿Para quién?" })).toBeVisible();
    await page.getByLabel("Nombre del cliente").fill(clientName);
    await page.getByLabel("Móvil").fill("12");
    await page.getByRole("button", { name: "Apuntar la cita a las 10:00" }).click();
    await expect(page.locator(".error-summary").getByRole("link")).toHaveText([
      "Escribe un móvil válido.",
    ]);
    await expect(page.getByLabel("Móvil")).toHaveAccessibleDescription(/Escribe un móvil válido\./);
    await expect(page.getByLabel("Nombre del cliente")).toHaveValue(clientName);
    await expectNoA11yViolations(page);
    await page.getByLabel("Móvil").fill("600 778 899");
    await page.getByLabel("Email").fill(emailFor(clientName));
    await page.getByRole("button", { name: "Apuntar la cita a las 10:00" }).click();

    // De vuelta en la agenda, con la cita
    await expect(page.getByRole("status").filter({ hasText: "Cita apuntada." })).toBeVisible();
    await page.getByRole("link", { name: new RegExp(`10:00 ${clientName}`) }).click();
    await expect(page.getByRole("heading", { level: 1, name: clientName })).toBeVisible();
    await expect(page.getByText("Apuntada en el salón")).toBeVisible();

    // Mover a Marta a las 12:00
    await page.getByRole("link", { name: "Cambiar día u hora" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Cambiar la cita" })).toBeVisible();
    await expectNoA11yViolations(page);
    const marta = page.getByRole("link", { name: "Marta", exact: true });
    await marta.click();
    await expect(marta).toHaveAttribute("aria-current", "true");
    await page.getByRole("link", { name: "12:00", exact: true }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "¿Cambiar a esta hora?" }),
    ).toBeVisible();
    await expect(page.getByText(/12:00 · Marta/)).toBeVisible();
    await page.getByRole("button", { name: "Cambiar a las 12:00" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Cita cambiada." })).toBeVisible();
    await expect(page.getByText("12:00–12:35")).toBeVisible();
    await expect(page.getByRole("definition").filter({ hasText: /^Marta$/ })).toBeVisible();

    // Cancelar, con un paso para confirmar
    await page.getByRole("link", { name: "Cancelar la cita" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "¿Cancelar esta cita?" }),
    ).toBeVisible();
    await expectNoA11yViolations(page);
    await page.getByRole("button", { name: "Sí, cancelar" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Cita cancelada." })).toBeVisible();
    await expect(page.getByText("Cancelada", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Cancelar la cita" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Cambiar día u hora" })).toHaveCount(0);

    // El cliente dio su email: le llega la cancelación con el .ics
    const cancelled = await waitForAppointmentEmail(emailFor(clientName), "Cita cancelada en");
    expect(cancelled.attachments[0]?.content).toContain("METHOD:CANCEL");

    // El hueco de Marta vuelve a estar libre
    await page.goto(`/panel/salones/${salonId}/agenda?dia=${day.toString()}&profesional=todos`);
    await expect(page.getByRole("link", { name: new RegExp(clientName) })).toHaveCount(0);
  });

  test("«me da igual» es la opción por defecto y la cita va a quien tiene el hueco", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Igual ${stamp}`;
    const salonId = await createOwnedSalon(page, `igual-${stamp}@example.com`, salonName);
    const { serviceId, staffIds } = await seedBookableSalon({
      salonId,
      name: salonName,
      staff: ["Toni", "Marta"],
    });
    const [toni] = staffIds;
    const day = nextWorkingDay();
    // Toni ya tiene las 10:00 ocupadas: esa hora solo puede ser de Marta.
    await rpc("book_appointment", {
      p_salon_id: salonId,
      p_service_id: serviceId,
      p_staff_ids: [toni],
      p_starts_at: at(day, "10:00"),
      p_client_name: "Eva Online",
      p_client_phone: "+34600220033",
      p_client_email: "eva.igual@example.com",
    });

    await page.goto(`/panel/salones/${salonId}/agenda/nueva`);
    // Sin servicio elegido solo se ve la lista de servicios
    await expect(page.getByRole("heading", { level: 2, name: "¿Con quién?" })).toHaveCount(0);
    await page.getByRole("link", { name: /Corte/ }).click();
    // Nadie sale elegido si no se ha elegido: «Me da igual» es la opción marcada
    await expect(page.getByRole("link", { name: "Me da igual" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(page.getByRole("link", { name: "Toni", exact: true })).not.toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(page.getByRole("link", { name: "Marta", exact: true })).not.toHaveAttribute(
      "aria-current",
      "true",
    );
    await page.goto(
      `/panel/salones/${salonId}/agenda/nueva?servicio=${serviceId}&dia=${day.toString()}`,
    );
    await page.getByRole("link", { name: "10:00", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "¿Para quién?" })).toBeVisible();
    await expect(page.getByRole("definition").filter({ hasText: /^Marta$/ })).toBeVisible();
    await page.getByLabel("Nombre del cliente").fill("Lola Igual");
    await page.getByLabel("Móvil").fill("600 112 244");
    await page.getByRole("button", { name: "Apuntar la cita a las 10:00" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Cita apuntada." })).toBeVisible();
  });

  test("si la hora se ocupa mientras se apunta, avisa y no la solapa", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Solape ${stamp}`;
    const salonId = await createOwnedSalon(page, `solape-${stamp}@example.com`, salonName);
    const { serviceId, staffIds } = await seedBookableSalon({
      salonId,
      name: salonName,
      staff: ["Toni"],
    });
    const [toni] = staffIds;
    const day = nextWorkingDay();
    const startsAt = at(day, "11:00");

    await page.goto(
      `/panel/salones/${salonId}/agenda/nueva?servicio=${serviceId}&dia=${day.toString()}&hora=${startsAt}`,
    );
    await page.getByLabel("Nombre del cliente").fill("Dani Mas");
    await page.getByLabel("Móvil").fill("600 990 011");

    // Alguien reserva online esa misma hora justo antes
    await rpc("book_appointment", {
      p_salon_id: salonId,
      p_service_id: serviceId,
      p_staff_ids: [toni],
      p_starts_at: startsAt,
      p_client_name: "Eva Online",
      p_client_phone: "+34600220033",
      p_client_email: "eva.online@example.com",
    });

    await page.getByRole("button", { name: "Apuntar la cita a las 11:00" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Esa hora se acaba de ocupar. Elige otra." }),
    ).toBeVisible();
    await expect(page.getByLabel("Nombre del cliente")).toHaveValue("Dani Mas");

    await page.goto(`/panel/salones/${salonId}/agenda?dia=${day.toString()}&profesional=todos`);
    await expect(page.getByText("1 cita", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /Dani Mas/ })).toHaveCount(0);
  });

  test("apuntar una cita funciona en árabe, de derecha a izquierda y en modo oscuro", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Salon Citas Ar ${stamp}`;
    const salonId = await createOwnedSalon(page, `citas-ar-${stamp}@example.com`, salonName);
    const { serviceId } = await seedBookableSalon({ salonId, name: salonName, staff: ["Toni"] });
    await chooseDarkMode(page);
    await page.goto(`/ar/panel/salones/${salonId}/agenda/nueva?servicio=${serviceId}`);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1, name: "موعد جديد" })).toBeVisible();
    await expectNoA11yViolations(page);
  });
});
