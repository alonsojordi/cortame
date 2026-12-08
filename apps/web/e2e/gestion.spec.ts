import { Temporal } from "@cortame/core";
import { expect, test, type Page } from "@playwright/test";
import {
  clientPage,
  emailFor,
  fillDetails,
  randomIp,
  seedBookableSalon,
  waitForAppointmentEmail,
} from "./booking-helpers";
import { chooseDarkMode, expectNoA11yViolations } from "./helpers";

/**
 * Gestionar la cita sin cuenta con el enlace secreto (RF-35): la página de confirmación
 * deja cambiar de hora y cancelar, y el hueco se libera al cancelar.
 */

const TZ = "Europe/Madrid";

/** El próximo día laborable (lunes a sábado) a partir de pasado mañana: siempre tiene horas libres. */
function nextWorkingDay(): Temporal.PlainDate {
  let day = Temporal.Now.plainDateISO(TZ).add({ days: 2 });
  while (day.dayOfWeek === 7) day = day.add({ days: 1 });
  return day;
}

/** Reserva la primera hora libre y devuelve la hora reservada. Queda en la confirmación. */
async function bookFirstSlot(client: Page, slug: string, name: string, phone: string) {
  await client.goto(`/s/${slug}`);
  await client.getByRole("link", { name: /Corte/ }).click();
  await client.getByRole("link", { name: "Elegir día y hora" }).click();
  const firstTime = client.locator(".times a").first();
  const time = (await firstTime.textContent())?.trim() ?? "";
  await firstTime.click();
  await fillDetails(client, name, phone);
  await client.getByRole("button", { name: `Reservar a las ${time}` }).click();
  await expect(client.getByRole("heading", { level: 1, name: "Reservado" })).toBeVisible();
  return time;
}

test.describe("gestionar la cita con el enlace (RF-35)", () => {
  test("el cliente cambia la hora y después cancela", async ({ page, browser }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const { slug } = await seedBookableSalon({
      name: `Barberia Gestion ${stamp}`,
      staff: ["Toni"],
    });
    const client = await clientPage(browser, page, randomIp());

    // Un nombre por ejecución: así el buzón de Mailpit no mezcla correos de otras.
    const clientName = `Pau Gestió ${stamp}`;
    const time = await bookFirstSlot(client, slug, clientName, "633 333 333");
    await expect(client.getByText("desde aquí puedes cambiar o cancelar")).toBeVisible();
    await expectNoA11yViolations(client);
    const manageUrl = client.url().replace(/\?.*$/, "");

    // Correo de confirmación (RF-34) con el mismo enlace y el archivo de calendario.
    const confirmed = await waitForAppointmentEmail(emailFor(clientName), "Cita reservada en");
    expect(confirmed.subject).toContain(time);
    expect(confirmed.text).toContain(`Cambiar o cancelar: ${manageUrl}`);
    const [ics] = confirmed.attachments;
    expect(ics?.fileName).toBe("cita.ics");
    expect(ics?.content).toContain("METHOD:PUBLISH");
    expect(ics?.content).toContain("SEQUENCE:0");

    // Cambiar día u hora: mismo servicio y profesional, otra hora libre.
    await client.getByRole("link", { name: "Cambiar día u hora" }).click();
    await expect(
      client.getByRole("heading", { level: 1, name: "Elige el nuevo día y hora" }),
    ).toBeVisible();
    await expectNoA11yViolations(client);
    // Su propia hora sigue apareciendo como libre: es suya.
    await expect(client.locator(".times a").filter({ hasText: time }).first()).toBeVisible();
    // Se cambia a un día futuro fijo: si se usara hoy, a última hora del día no quedarían
    // tres horas libres y el test dependería de la hora a la que se ejecuta.
    const newDay = nextWorkingDay().toString();
    await client.locator(`a.day[href*="dia=${newDay}"]`).click();
    await expect(client.locator(`a.day[aria-current="date"][href*="dia=${newDay}"]`)).toBeVisible();
    const other = client.locator(".times a").nth(2);
    const newTime = (await other.textContent())?.trim() ?? "";
    await other.click();

    await expect(
      client.getByRole("heading", { level: 1, name: "¿Cambiar la cita?" }),
    ).toBeVisible();
    await expectNoA11yViolations(client);
    await client.getByRole("button", { name: `Cambiar a las ${newTime}` }).click();

    await expect(client.getByRole("status").filter({ hasText: "Cita cambiada." })).toBeVisible();
    await expect(client.getByRole("heading", { level: 1, name: "Tu cita" })).toBeVisible();
    await expect(client.getByText(`a las ${newTime} con Toni`)).toBeVisible();
    const changed = await waitForAppointmentEmail(emailFor(clientName), "Cita cambiada en");
    expect(changed.subject).toContain(newTime);
    expect(changed.attachments[0]?.content).toContain("SEQUENCE:1");

    // Cancelar pide confirmación y se puede echar atrás.
    await client.getByRole("link", { name: "Cancelar la cita" }).click();
    await expect(
      client.getByRole("heading", { level: 1, name: "¿Cancelar la cita?" }),
    ).toBeVisible();
    await expectNoA11yViolations(client);
    await client.getByRole("link", { name: "No, mantener la cita" }).click();
    await expect(client.getByRole("heading", { level: 1, name: "Tu cita" })).toBeVisible();

    await client.getByRole("link", { name: "Cancelar la cita" }).click();
    await client.getByRole("button", { name: "Sí, cancelar" }).click();
    await expect(client.getByRole("heading", { level: 1, name: "Cita cancelada" })).toBeVisible();
    await expect(
      client.getByRole("status").filter({ hasText: "Has cancelado la cita." }),
    ).toBeVisible();
    await expect(client.getByRole("link", { name: "Cancelar la cita" })).toHaveCount(0);
    const cancelled = await waitForAppointmentEmail(emailFor(clientName), "Cita cancelada en");
    expect(cancelled.attachments[0]?.content).toContain("METHOD:CANCEL");
    await expectNoA11yViolations(client);

    // El enlace sigue mostrando la cita cancelada, sin poder cambiarla.
    await client.goto(`${manageUrl}/cambiar`);
    await expect(client.getByRole("heading", { level: 1, name: "Cita cancelada" })).toBeVisible();

    // El hueco vuelve a estar libre para otra persona.
    const other2 = await clientPage(browser, page, randomIp());
    await other2.goto(`/s/${slug}`);
    await other2.getByRole("link", { name: /Corte/ }).click();
    await other2.getByRole("link", { name: "Elegir día y hora" }).click();
    await other2.locator(`a.day[href*="dia=${newDay}"]`).click();
    await expect(other2.locator(`a.day[aria-current="date"][href*="dia=${newDay}"]`)).toBeVisible();
    await expect(other2.locator(".times a").filter({ hasText: newTime }).first()).toBeVisible();

    await other2.context().close();
    await client.context().close();
  });

  test("funciona en árabe, de derecha a izquierda y en modo oscuro", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const { slug } = await seedBookableSalon({
      name: `Salon Gestion Ar ${stamp}`,
      staff: ["Toni"],
    });
    const client = await clientPage(browser, page, randomIp());
    await bookFirstSlot(client, slug, "Nora Ar", "644 444 444");
    const token = client.url().match(/\/cita\/([A-Za-z0-9_-]{43})/)?.[1] ?? "";
    expect(token).toHaveLength(43);

    await chooseDarkMode(client);
    await client.goto(`/ar/cita/${token}`);
    await expect(client.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(client.getByRole("heading", { level: 1, name: "موعدك" })).toBeVisible();
    await expectNoA11yViolations(client);
    await client.goto(`/ar/cita/${token}/cambiar`);
    await expect(
      client.getByRole("heading", { level: 1, name: "اختر اليوم والساعة الجديدين" }),
    ).toBeVisible();
    await expectNoA11yViolations(client);
    await client.context().close();
  });

  test("un enlace que no es de ninguna cita da 404", async ({ page }) => {
    const response = await page.goto(`/cita/${"x".repeat(43)}`);
    expect(response?.status()).toBe(404);
    const malformed = await page.goto("/cita/corto");
    expect(malformed?.status()).toBe(404);
  });
});
