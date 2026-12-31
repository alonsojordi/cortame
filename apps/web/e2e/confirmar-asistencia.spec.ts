import { expect, test } from "@playwright/test";
import { clientPage, fillDetails, randomIp, seedBookableSalon } from "./booking-helpers";
import { expectNoA11yViolations } from "./helpers";

/**
 * Confirmación activa (RF-43, ADR 0055): quien vuelve a su enlace de gestión (por ejemplo, desde
 * el recordatorio del salón) puede pulsar «Confirmo que voy». Quien acaba de reservar no ve el botón.
 */
test("el cliente confirma su asistencia desde el enlace de su cita", async ({
  page,
  browser,
}, testInfo) => {
  const stamp = `${testInfo.project.name}-${Date.now()}`;
  const { slug } = await seedBookableSalon({
    name: `Barberia Confirma ${stamp}`,
    staff: ["Toni"],
  });
  const client = await clientPage(browser, page, randomIp());

  await client.goto(`/s/${slug}`);
  await client.getByRole("link", { name: /Corte/ }).click();
  await client.getByRole("link", { name: "Elegir día y hora" }).click();
  const firstTime = client.locator(".times a").first();
  const time = (await firstTime.textContent())?.trim() ?? "";
  await firstTime.click();
  await fillDetails(client, `Pau Confirma ${stamp}`, "644 444 444");
  await client.getByRole("button", { name: `Reservar a las ${time}` }).click();
  await expect(client.getByRole("heading", { level: 1, name: "Reservado" })).toBeVisible();

  // Recién reservada: no se pide confirmar.
  await expect(client.getByRole("button", { name: "Confirmo que voy" })).toHaveCount(0);
  const manageUrl = client.url().replace(/\?.*$/, "");

  // Al volver al enlace, sí. Es el único botón principal de la página.
  await client.goto(manageUrl);
  const confirm = client.getByRole("button", { name: "Confirmo que voy" });
  await expect(confirm).toBeVisible();
  await expect(client.locator("main .button-primary")).toHaveCount(1);
  await expectNoA11yViolations(client);

  await confirm.click();
  await expect(client.getByTestId("confirmed")).toHaveText(
    "Has confirmado tu asistencia. ¡Te esperamos!",
  );
  await expect(client.getByRole("button", { name: "Confirmo que voy" })).toHaveCount(0);
  await expect(client.getByRole("link", { name: "Cambiar día u hora" })).toBeVisible();
  await expectNoA11yViolations(client);
});
