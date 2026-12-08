import { expect, test } from "@playwright/test";
import { clientPage, randomIp, rest, seedBookableSalon } from "./booking-helpers";
import { expectNoA11yViolations } from "./helpers";

/**
 * Listado público de peluquerías con filtro por población (RF-3D, ADR 0026). Salen los salones
 * que han elegido aparecer (y, en modo prueba, los de la demo); cada uno lleva a la reserva
 * sin cuenta (RF-33).
 */

test.describe("listado de peluquerías (RF-3D)", () => {
  test("filtra por población, no muestra los salones ocultos y lleva a la reserva", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const city = `Villa ${testInfo.project.name} ${Date.now()}`;
    const first = `Listado ${stamp} Alfa`;
    const second = `Listado ${stamp} Beta`;
    const hidden = `Listado ${stamp} Oculta`;
    const one = await seedBookableSalon({ name: first, staff: ["Toni"] });
    const two = await seedBookableSalon({ name: second, staff: ["Marta"] });
    const three = await seedBookableSalon({ name: hidden, staff: ["Pau"] });
    for (const [salon, listed] of [
      [one, true],
      [two, true],
      [three, false],
    ] as const) {
      await rest(`salons?id=eq.${salon.salonId}`, {
        method: "PATCH",
        body: { listed, address: `Carrer Major 1, 08001 ${city}` },
      });
    }

    const client = await clientPage(browser, page, randomIp());
    await client.goto("/");
    await expect(
      client.getByRole("heading", { level: 1, name: "Peluquerías en Cortame" }),
    ).toBeVisible();
    // La población sale con su número de salones visibles: el oculto no cuenta.
    const chip = client.getByRole("link", { name: `${city} (2)` });
    await expect(chip).toBeVisible();
    // Sin título «Todas» repetido (ya está la ficha marcada) y con ayuda dentro del buscador.
    await expect(client.getByRole("heading", { name: "Todas" })).toHaveCount(0);
    await expect(client.getByLabel("Nombre del salón o población")).toHaveAttribute(
      "placeholder",
      "Nombre o población",
    );
    await expectNoA11yViolations(client);

    await chip.click();
    await expect(client).toHaveURL(/\/\?ciudad=/);
    await expect(chip).toHaveAttribute("aria-current", "true");
    const items = client.getByRole("region", { name: city }).locator("li.salon-result");
    await expect(items).toHaveCount(2);
    await expect(items.first()).toContainText(first);
    await expect(items.last()).toContainText(second);
    await expect(client.getByText(hidden)).toHaveCount(0);
    await expectNoA11yViolations(client);

    await items.first().getByRole("link").first().click();
    await expect(client.getByRole("heading", { level: 1, name: "Elige servicio" })).toBeVisible();
    await expect(client.getByText(first)).toBeVisible();
  });

  test("los salones con hueco libre salen antes que los que no tienen horas que enseñar", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const city = `Orden ${testInfo.project.name} ${Date.now()}`;
    // «Aaa» va antes por orden alfabético, pero no tiene servicios: sin hueco que enseñar.
    const [empty] = await rest<{ id: string }[]>("salons", {
      method: "POST",
      body: {
        name: `Aaa Sin horas ${stamp}`,
        slug: `aaa-sin-horas-${stamp}`.toLowerCase().replace(/[^a-z0-9-]+/g, "-"),
      },
    });
    const bookable = await seedBookableSalon({ name: `Orden ${stamp} Zeta`, staff: ["Toni"] });
    for (const id of [empty?.id, bookable.salonId]) {
      await rest(`salons?id=eq.${id}`, {
        method: "PATCH",
        body: { listed: true, address: `Carrer Major 1, 08001 ${city}` },
      });
    }

    const client = await clientPage(browser, page, randomIp());
    await client.goto(`/?ciudad=${encodeURIComponent(city)}`);
    const items = client.getByRole("region", { name: city }).locator("li.salon-result");
    await expect(items).toHaveCount(2);
    await expect(items.first()).toContainText(`Orden ${stamp} Zeta`);
    await expect(items.first()).toContainText("Primer hueco");
    await expect(items.last()).toContainText("Aaa Sin horas");
  });

  test("en modo prueba salen las peluquerías demo de Mallorca y Barcelona", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: /^Palma \(\d+\)$/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Barcelona \(\d+\)$/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Sóller \(\d+\)$/ })).toBeVisible();

    await page.getByRole("link", { name: /^Palma \(\d+\)$/ }).click();
    await expect(page).toHaveURL(/\/\?ciudad=Palma$/);
    await expect(page.getByRole("link", { name: /^Barbería Es Born \(demo\)/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Gràcia/ })).toHaveCount(0);
    await expectNoA11yViolations(page);
  });

  test("avisa si la población no existe", async ({ page }) => {
    await page.goto("/?ciudad=Nowhere");
    await expect(page.getByRole("status")).toHaveText("No hay peluquerías en «Nowhere».");
  });

  test("la dirección antigua /peluquerias redirige a la portada y conserva la población", async ({
    page,
  }) => {
    await page.goto("/peluquerias");
    await expect(page).toHaveURL(/\/$/);
    await page.goto("/peluquerias?ciudad=Palma");
    await expect(page).toHaveURL(/\/\?ciudad=Palma$/);
    await page.goto("/ca/peluquerias");
    await expect(page).toHaveURL(/\/ca$/);
  });

  test("se llega desde la portada y desde el buscador, y en catalán mantiene el idioma", async ({
    page,
  }) => {
    await page.goto("/");
    const menu = page.getByRole("navigation", { name: "Principal" });
    await menu.getByRole("link", { name: "Peluquerías" }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.goto("/?q=toni");
    await expect(menu.getByRole("link", { name: "Peluquerías" })).toBeVisible();

    await page.goto("/ca");
    await expect(
      page.getByRole("heading", { level: 1, name: "Perruqueries a Cortame" }),
    ).toBeVisible();
    await expectNoA11yViolations(page);
  });
});
