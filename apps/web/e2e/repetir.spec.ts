import { expect, test } from "@playwright/test";
import { clientPage, fillDetails, randomIp, seedBookableSalon } from "./booking-helpers";
import { expectNoA11yViolations } from "./helpers";

/**
 * Repetir mi última cita (RF-39): desde el enlace de la cita anterior se vuelve a reservar con
 * el mismo servicio y el mismo profesional, sin cuenta y sin escribir nada más.
 */
test.describe("repetir la última cita (RF-39)", () => {
  test("desde una cita cancelada, el selector de horas ya viene con su servicio y profesional", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const { slug } = await seedBookableSalon({
      name: `Barberia Repetir ${stamp}`,
      staff: ["Toni", "Bea"],
    });
    const client = await clientPage(browser, page, randomIp());

    await client.goto(`/s/${slug}`);
    await client.getByRole("link", { name: /Corte/ }).click();
    await client.getByRole("link", { name: "Elegir día y hora" }).click();
    await client
      .getByRole("navigation", { name: "Con" })
      .getByRole("link", { name: "Bea" })
      .click();
    // Se espera a que la página nueva marque a Bea, o se reservaría con «Me da igual».
    await expect(
      client.getByRole("navigation", { name: "Con" }).getByRole("link", { name: "Bea" }),
    ).toHaveAttribute("aria-current", "true");
    await client.locator(".times a").first().click();
    await fillDetails(client, `Rita Repetir ${stamp}`, "644 444 444");
    await client.getByRole("button", { name: /^Reservar a las/ }).click();
    await expect(client.getByRole("heading", { level: 1, name: "Reservado" })).toBeVisible();

    // Mientras la cita está activa no hace falta repetirla.
    await expect(client.getByRole("link", { name: "Repetir esta cita" })).toHaveCount(0);

    await client.getByRole("link", { name: "Cancelar la cita" }).click();
    await client.getByRole("button", { name: "Sí, cancelar" }).click();
    await expect(client.getByRole("heading", { level: 1, name: "Cita cancelada" })).toBeVisible();
    await expectNoA11yViolations(client);

    await client.getByRole("link", { name: "Repetir esta cita" }).click();
    await expect(client.getByRole("heading", { level: 1, name: "Elige día y hora" })).toBeVisible();
    const summary = client.locator(".booking-summary");
    await expect(summary.getByText("Corte")).toBeVisible();
    // El profesional de la cita queda marcado en la fila de botones.
    await expect(
      client.getByRole("navigation", { name: "Con" }).getByRole("link", { name: "Bea" }),
    ).toHaveAttribute("aria-current", "true");
    await expect(client.locator(".times a").first()).toBeVisible();
    await expectNoA11yViolations(client);
    await client.context().close();
  });
});
