import { expect, test } from "@playwright/test";
import { clientPage, randomIp, seedBookableSalon } from "./booking-helpers";
import { expectNoA11yViolations } from "./helpers";

/**
 * «Ver más días» (RF-36): la tira enseña dos semanas y, si el salón admite reservar más lejos
 * (por defecto 60 días), deja pasar a las dos semanas siguientes y volver, sin parámetros nuevos.
 */
test("la reserva deja ver las dos semanas siguientes y volver", async ({
  page,
  browser,
}, testInfo) => {
  const stamp = `${testInfo.project.name}-${Date.now()}`;
  const { slug, serviceId, staffIds } = await seedBookableSalon({
    name: `Peluqueria Mas Dias ${stamp}`,
    staff: ["Toni"],
  });
  const client = await clientPage(browser, page, randomIp());
  await client.goto(`/s/${slug}?servicio=${serviceId}&profesional=${staffIds[0] ?? ""}`);
  await expect(client.getByRole("heading", { level: 1, name: "Elige día y hora" })).toBeVisible();

  const days = client.getByRole("navigation", { name: "Días" }).getByRole("link");
  await expect(days).toHaveCount(14);
  await expect(client.getByRole("link", { name: "Días anteriores" })).toHaveCount(0);
  const firstWeek = await days.first().getAttribute("href");

  await client.getByRole("link", { name: "Ver más días" }).click();
  await expect(client.getByRole("link", { name: "Días anteriores" })).toBeVisible();
  await expect(days).toHaveCount(14);
  // En las dos semanas siguientes ya no se ofrece «Lo antes posible», que es del primer hueco.
  await expect(client.getByRole("link", { name: /^Lo antes posible/ })).toHaveCount(0);
  expect(await days.first().getAttribute("href")).not.toBe(firstWeek);
  await expectNoA11yViolations(client);

  await client.getByRole("link", { name: "Días anteriores" }).click();
  await expect(client.getByRole("link", { name: "Días anteriores" })).toHaveCount(0);
  await expect(client.getByRole("link", { name: /^Lo antes posible/ })).toBeVisible();
  await client.context().close();
});
