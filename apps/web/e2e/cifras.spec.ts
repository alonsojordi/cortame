import { expect, test } from "@playwright/test";
import { clientPage, fillDetails, randomIp, seedBookableSalon } from "./booking-helpers";

/**
 * Cifras: las horas y los teléfonos escritos dentro de una frase o de un botón usan la tipografía
 * de cifras de la marca (Barlow Condensed, cifras tabulares). Atkinson Hyperlegible Next no trae un
 * cero normal, así que no hay ajuste de fuente que lo consiga (docs/05-diseno.md).
 */
test("la hora del botón «Reservar a las…» va en Barlow Condensed con cifras tabulares", async ({
  page,
  browser,
}, testInfo) => {
  const stamp = `${testInfo.project.name}-${Date.now()}`;
  const { slug } = await seedBookableSalon({ name: `Barberia Cifras ${stamp}`, staff: ["Toni"] });
  const client = await clientPage(browser, page, randomIp());
  await client.goto(`/s/${slug}`);
  await client.getByRole("link", { name: /Corte/ }).click();
  await client.getByRole("link", { name: "Elegir día y hora" }).click();
  await client.locator(".times a").first().click();
  await expect(client.getByRole("heading", { level: 1, name: "Tus datos" })).toBeVisible();
  await fillDetails(client, "Ana Cifras", "600 11 22 33");

  const button = client.getByRole("button", { name: /^Reservar a las \d{2}:\d{2}$/ });
  await expect(button).toBeVisible();
  const hour = button.locator(".numeric-inline");
  await expect(hour).toHaveText(/^\d{2}:\d{2}$/);
  const style = await hour.evaluate((el) => {
    const css = getComputedStyle(el);
    return { family: css.fontFamily, numeric: css.fontVariantNumeric };
  });
  expect(style.family).toMatch(/Barlow|condensada/i);
  expect(style.numeric).toContain("tabular-nums");
});
