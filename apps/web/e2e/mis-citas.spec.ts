import { expect, test } from "@playwright/test";
import { clientPage, fillDetails, randomIp, seedBookableSalon } from "./booking-helpers";
import { expectNoA11yViolations } from "./helpers";

/**
 * «Mis citas» (RF-3E, ADR 0031): sin cuenta, el dispositivo recuerda las citas que reservó.
 */
test.describe("mis citas (RF-3E)", () => {
  test("sin citas dice que no hay ninguna y lleva a buscar peluquería", async ({
    page,
    browser,
  }) => {
    const client = await clientPage(browser, page, randomIp());
    await client.goto("/mis-citas");
    await expect(client.getByRole("heading", { level: 1, name: "Mis citas" })).toBeVisible();
    await expect(client.getByText("Aún no has reservado ninguna cita")).toBeVisible();
    const menu = client.getByRole("navigation", { name: "Principal" });
    await expect(menu.getByRole("link", { name: "Mis citas" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expectNoA11yViolations(client);
    await client.getByRole("link", { name: "Buscar peluquería" }).click();
    await expect(client).toHaveURL(/\/$/);
  });

  test("la cita reservada sale en Mis citas, se cancela desde ahí y se puede quitar del dispositivo", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Mis Citas ${stamp}`;
    const { slug } = await seedBookableSalon({ name: salonName, staff: ["Toni"] });
    const client = await clientPage(browser, page, randomIp());

    await client.goto(`/s/${slug}`);
    await client.getByRole("link", { name: /Corte/ }).click();
    await client.getByRole("link", { name: "Elegir día y hora" }).click();
    const firstTime = client.locator(".times a").first();
    const time = (await firstTime.textContent())?.trim() ?? "";
    await firstTime.click();
    await fillDetails(client, `Pau Citas ${stamp}`, "633 444 555");
    await client.getByRole("button", { name: `Reservar a las ${time}` }).click();
    await expect(client.getByRole("heading", { level: 1, name: "Reservado" })).toBeVisible();

    // La cookie solo la lee el servidor: la página no puede verla desde JavaScript.
    expect(await client.evaluate(() => document.cookie)).not.toContain("cortame_citas");

    await client.goto("/mis-citas");
    await expect(client.getByRole("heading", { level: 2, name: "Próximas" })).toBeVisible();
    const row = client.getByRole("link", { name: new RegExp(salonName) });
    await expect(row).toContainText(time);
    await expectNoA11yViolations(client);

    // La cita lleva a su página de gestión, donde se cancela.
    await row.click();
    await client.getByRole("link", { name: "Cancelar la cita" }).click();
    await client.getByRole("button", { name: "Sí, cancelar" }).click();
    await expect(client.getByRole("heading", { level: 1, name: "Cita cancelada" })).toBeVisible();

    // Cancelada pasa a «Anteriores» y ya no es próxima.
    await client.goto("/mis-citas");
    await expect(client.getByText("No tienes citas próximas.")).toBeVisible();
    await expect(client.getByRole("heading", { level: 2, name: "Anteriores" })).toBeVisible();
    await expect(client.getByRole("link", { name: new RegExp(salonName) })).toContainText(
      "cancelada",
    );
    await expectNoA11yViolations(client);

    // Otro dispositivo no ve nada de esta persona.
    const other = await clientPage(browser, page, randomIp());
    await other.goto("/mis-citas");
    await expect(other.getByText("Aún no has reservado ninguna cita")).toBeVisible();

    // Quitar las citas del dispositivo vacía la lista.
    await client.getByRole("button", { name: "Quitar las citas de este dispositivo" }).click();
    await expect(client.getByText("Aún no has reservado ninguna cita")).toBeVisible();
  });
});
