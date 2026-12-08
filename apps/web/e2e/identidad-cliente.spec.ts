import { expect, test, type Page } from "@playwright/test";
import {
  clientPage,
  emailFor,
  fillDetails,
  randomIp,
  seedBookableSalon,
  waitForAppointmentEmail,
} from "./booking-helpers";
import { createOwnedSalon, expectNoA11yViolations } from "./helpers";

/**
 * Dos personas reservan con el mismo móvil (ADR 0019, RF-24, RF-33). Comparten ficha en el
 * salón, pero cada una solo ve y recibe lo que escribió ella: la segunda no ve el nombre de
 * la primera, y a la primera no le llega el correo de la segunda.
 */

const MAILPIT = process.env["MAILPIT_URL"] ?? "http://127.0.0.1:54324";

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

/** Correos de la cita que ha recibido una dirección en Mailpit. */
async function bookingEmailsTo(to: string): Promise<string[]> {
  const response = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`);
  const body = (await response.json()) as { messages?: { Subject: string }[] };
  return (body.messages ?? []).map((m) => m.Subject);
}

test.describe("identificación de clientes en la reserva (ADR 0019)", () => {
  test("una reserva con el móvil de otra persona no mezcla sus datos", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Identidad ${stamp}`;
    const salonId = await createOwnedSalon(page, `identidad-${stamp}@example.com`, salonName);
    const { slug } = await seedBookableSalon({ salonId, name: salonName, staff: ["Toni"] });
    const phone = "644 444 444";

    // Ana reserva con su móvil: se crea su ficha con su nombre y su email.
    const ana = `Ana Ficha ${stamp}`;
    const anaClient = await clientPage(browser, page, randomIp());
    await bookFirstSlot(anaClient, slug, ana, phone);
    await waitForAppointmentEmail(emailFor(ana), "Cita reservada en");

    // Otra persona reserva con el mismo móvil, otro nombre y otro email.
    const otra = `Otra Persona ${stamp}`;
    const otraClient = await clientPage(browser, page, randomIp());
    const otraTime = await bookFirstSlot(otraClient, slug, otra, phone);

    // Su confirmación no muestra nada de Ana.
    await expect(otraClient.locator("body")).not.toContainText(ana);
    await expectNoA11yViolations(otraClient);
    const manageUrl = otraClient.url().replace(/\?.*$/, "");
    await otraClient.goto(manageUrl);
    await expect(otraClient.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(otraClient.locator("body")).not.toContainText(ana);

    // El correo de su cita le llega a ella, con su enlace.
    const confirmed = await waitForAppointmentEmail(emailFor(otra), "Cita reservada en");
    expect(confirmed.subject).toContain(otraTime);
    expect(confirmed.text).toContain(manageUrl);

    // A Ana solo le ha llegado el correo de su propia cita.
    const anaSubjects = await bookingEmailsTo(emailFor(ana));
    expect(anaSubjects).toHaveLength(1);
    expect(anaSubjects.some((s) => s.includes(otraTime))).toBe(false);

    // El salón ve cada cita con el nombre que dio quien la hizo, y el mismo móvil.
    await page.goto(`/panel/salones/${salonId}/citas`);
    // Solo las citas: la página tiene más listas (menú del panel).
    const appointments = page.getByRole("main").locator("li.appointment");
    await expect(appointments).toHaveCount(2);
    await expect(appointments.filter({ hasText: ana })).toHaveCount(1);
    await expect(appointments.filter({ hasText: otra })).toHaveCount(1);
    await expect(appointments.filter({ hasText: "+34644444444" })).toHaveCount(2);
    await expectNoA11yViolations(page);

    await anaClient.context().close();
    await otraClient.context().close();
  });
});
