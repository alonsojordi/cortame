import { expect, test, type Page } from "@playwright/test";
import {
  clientPage,
  emailFor,
  randomIp,
  seedBookableSalon,
  waitForAppointmentEmail,
} from "./booking-helpers";
import { createOwnedSalon, expectNoA11yViolations } from "./helpers";

/**
 * Reservar con móvil o con email: basta uno de los dos (RF-33, RGPD art. 5.1.c). Quien no da
 * email no recibe correo, así que la confirmación le pide guardar el enlace de su cita.
 */

/** Elige el primer hueco libre y rellena solo lo que se pasa; devuelve la hora elegida. */
async function startBooking(client: Page, slug: string): Promise<string> {
  await client.goto(`/s/${slug}`);
  await client.getByRole("link", { name: /Corte/ }).click();
  await client.getByRole("link", { name: "Elegir día y hora" }).click();
  const firstTime = client.locator(".times a").first();
  const time = (await firstTime.textContent())?.trim() ?? "";
  await firstTime.click();
  await expect(client.getByRole("heading", { level: 1, name: "Tus datos" })).toBeVisible();
  return time;
}

test.describe("reservar con móvil o con email (RF-33)", () => {
  test("solo con el móvil: la confirmación pide guardar el enlace y el salón lo ve", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Solo Movil ${stamp}`;
    const salonId = await createOwnedSalon(page, `solo-movil-${stamp}@example.com`, salonName);
    const { slug } = await seedBookableSalon({ salonId, name: salonName, staff: ["Toni"] });

    const client = await clientPage(browser, page, randomIp());
    const time = await startBooking(client, slug);
    await expectNoA11yViolations(client);
    // Ninguno de los dos campos es obligatorio por sí solo.
    await expect(
      client.getByText(
        "Necesitas poner el móvil o el email: con uno basta, y puedes poner los dos. Mejor con móvil: recibirás recordatorios de tu cita por WhatsApp y el salón podrá avisarte si cambia algo.",
      ),
    ).toBeVisible();
    await expect(client.getByLabel("Móvil")).not.toHaveAttribute("required");
    await expect(client.getByLabel("Email")).not.toHaveAttribute("required");

    await client.getByLabel("Nombre").fill("Luis Solo Movil");
    await client.getByLabel("Móvil").fill("655 11 22 33");
    await client.getByLabel("He leído la información de privacidad").check();
    await client.getByRole("button", { name: `Reservar a las ${time}` }).click();

    await expect(client.getByRole("heading", { level: 1, name: "Reservado" })).toBeVisible();
    await expect(client).toHaveURL(/\/cita\/[A-Za-z0-9_-]{43}\?nueva=1&sinemail=1$/);
    await expect(client.getByTestId("keep-link")).toContainText("No nos has dado un email");
    await expect(client.getByRole("button", { name: "Copiar el enlace de mi cita" })).toBeVisible();
    await expectNoA11yViolations(client);

    // El enlace guardado sigue sirviendo para gestionar la cita.
    const manageUrl = client.url().replace(/\?.*$/, "");
    await client.goto(manageUrl);
    await expect(client.getByRole("link", { name: "Cancelar la cita" })).toBeVisible();
    await client.context().close();

    // El salón ve la cita con el móvil y sin email.
    await page.goto(`/panel/salones/${salonId}/citas`);
    const appointment = page.getByRole("listitem").filter({ hasText: "Luis Solo Movil" });
    await expect(
      appointment.getByRole("link", { name: /Llamar a Luis Solo Movil/ }),
    ).toHaveAttribute("href", "tel:+34655112233");
    await expectNoA11yViolations(page);
  });

  test("solo con el email: recibe el correo y la ficha queda sin móvil", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Solo Email ${stamp}`;
    const salonId = await createOwnedSalon(page, `solo-email-${stamp}@example.com`, salonName);
    const { slug } = await seedBookableSalon({ salonId, name: salonName, staff: ["Toni"] });
    const name = `Eva Solo Email ${stamp}`;

    const client = await clientPage(browser, page, randomIp());
    const time = await startBooking(client, slug);
    await client.getByLabel("Nombre").fill(name);
    await client.getByLabel("Email").fill(emailFor(name));
    await client.getByLabel("He leído la información de privacidad").check();
    await client.getByRole("button", { name: `Reservar a las ${time}` }).click();

    await expect(client.getByRole("heading", { level: 1, name: "Reservado" })).toBeVisible();
    // Con email no hace falta el aviso del enlace: le llega por correo.
    await expect(client).toHaveURL(/\/cita\/[A-Za-z0-9_-]{43}\?nueva=1$/);
    await expect(client.getByTestId("keep-link")).not.toContainText("No nos has dado un email");
    await expect(client.getByTestId("keep-link")).toContainText("Te hemos enviado un email");
    await expect(client.getByRole("button", { name: "Copiar el enlace de mi cita" })).toHaveCount(
      0,
    );
    await expectNoA11yViolations(client);
    const confirmed = await waitForAppointmentEmail(emailFor(name), "Cita reservada en");
    expect(confirmed.subject).toContain(time);
    await client.context().close();

    // La misma persona reserva otra vez con el mismo email y sigue en una sola ficha.
    const again = await clientPage(browser, page, randomIp());
    const second = await startBooking(again, slug);
    await again.getByLabel("Nombre").fill(name);
    await again.getByLabel("Email").fill(emailFor(name));
    await again.getByLabel("He leído la información de privacidad").check();
    await again.getByRole("button", { name: `Reservar a las ${second}` }).click();
    await expect(again.getByRole("heading", { level: 1, name: "Reservado" })).toBeVisible();
    await again.context().close();

    // El salón ve una sola ficha, sin móvil, con las dos citas; y no hay botón de llamar.
    await page.goto(`/panel/salones/${salonId}/clientes`);
    await expect(page.getByRole("status")).toHaveText("1 cliente");
    await expect(page.getByText("Sin móvil")).toBeVisible();
    await expectNoA11yViolations(page);
    await page.getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ver la cita" })).toHaveCount(2);
    await expect(page.getByRole("definition").filter({ hasText: "Sin móvil" })).toBeVisible();
    await expectNoA11yViolations(page);

    // Editar el contacto: no se puede dejar la ficha sin móvil ni email.
    await page.getByRole("link", { name: "Editar contacto" }).click();
    await page.getByLabel("Email").fill("");
    await page.getByRole("button", { name: "Guardar contacto" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Escribe el móvil o el email, al menos uno." }),
    ).toBeVisible();
    await expectNoA11yViolations(page);
    // Con un móvil guardado, la ficha pasa a tener los dos medios.
    await page.getByLabel("Móvil").fill("644 11 22 33");
    await page.getByRole("button", { name: "Guardar contacto" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Contacto guardado." })).toBeVisible();
    await expect(page.getByRole("link", { name: "644 11 22 33" })).toBeVisible();
  });

  test("sin móvil ni email se pide uno de los dos", async ({ page, browser }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const { slug } = await seedBookableSalon({
      name: `Peluqueria Sin Contacto ${stamp}`,
      staff: ["Bea"],
    });
    const client = await clientPage(browser, page, randomIp());
    const time = await startBooking(client, slug);
    await client.getByLabel("Nombre").fill("Pau Sin Contacto");
    await client.getByLabel("He leído la información de privacidad").check();
    await client.getByRole("button", { name: `Reservar a las ${time}` }).click();

    const summary = client.locator(".error-summary");
    await expect(summary.getByRole("link")).toHaveText([
      "Escribe tu móvil o tu email, al menos uno.",
    ]);
    await expect(client.getByLabel("Móvil")).toHaveAttribute("aria-invalid", "true");
    await expect(client.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
    await expect(client.getByLabel("Nombre")).toHaveValue("Pau Sin Contacto");
    await expectNoA11yViolations(client);

    // Un dato mal escrito sigue marcándose aunque el otro campo esté vacío.
    await client.getByLabel("Móvil").fill("12");
    await client.getByRole("button", { name: `Reservar a las ${time}` }).click();
    await expect(summary.getByRole("link")).toHaveText([/^Revisa el móvil/]);
    await client.context().close();
  });
});
