import { expect, test } from "@playwright/test";
import { clientPage, randomIp, rest, seedBookableSalon } from "./booking-helpers";
import { createOwnedSalon, expectNoA11yViolations } from "./helpers";

/**
 * Portada (el listado de peluquerías) y buscador de salones (RF-3D, ADR 0013). Solo salen los salones
 * que lo han activado; el resultado lleva a la reserva sin cuenta de siempre (RF-31, RF-33).
 */

test.describe("buscador de salones (RF-3D)", () => {
  test("la portada es el listado de peluquerías, con un menú de dos opciones y sin la administración", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { level: 1, name: "Peluquerías en Cortame" }),
    ).toBeVisible();
    await expect(page.getByRole("search")).toBeVisible();
    // Menú con tres opciones: quien tiene peluquería entra desde «Soy peluquería».
    const menu = page.getByRole("navigation", { name: "Principal" });
    await expect(menu.getByRole("link")).toHaveCount(3);
    await expect(menu.getByRole("link", { name: "Mis citas" })).toHaveAttribute(
      "href",
      "/mis-citas",
    );
    await expect(menu.getByRole("link", { name: "Peluquerías" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(menu.getByRole("link", { name: "Soy peluquería" })).toHaveAttribute(
      "href",
      "/entrar",
    );
    // La administración es invisible (ADR 0006): ningún enlace a /admin para quien no lo es.
    await expect(page.locator('a[href*="/admin"]')).toHaveCount(0);
    await expectNoA11yViolations(page);
  });

  test("un cliente encuentra un salón visible por su nombre, sin tildes, y reserva", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const visible = `Búsqueda ${stamp} Peluquería`;
    // Los dos contienen el texto buscado; solo uno ha elegido aparecer.
    const hidden = `Búsqueda ${stamp} Oculta`;
    const { salonId } = await seedBookableSalon({ name: visible, staff: ["Toni"] });
    await seedBookableSalon({ name: hidden, staff: ["Marta"] });
    await rest(`salons?id=eq.${salonId}`, { method: "PATCH", body: { listed: true } });

    const client = await clientPage(browser, page, randomIp());
    await client.goto("/");
    await client.getByLabel("Nombre del salón o población").fill(`BUSQUEDA ${stamp}`);
    await client.getByRole("button", { name: "Buscar" }).click();

    await expect(client).toHaveURL(/\/\?q=/);
    await expect(
      client.getByRole("heading", { level: 1, name: "Peluquerías en Cortame" }),
    ).toBeVisible();
    const results = client.getByRole("region", { name: "Resultados" }).locator("li.salon-result");
    await expect(results).toHaveCount(1);
    await expect(results.first()).toContainText(visible);
    await expect(results.first()).toContainText("Carrer Major 1");
    await expect(client.getByText(hidden)).toHaveCount(0);
    await expectNoA11yViolations(client);

    await results.first().getByRole("link").first().click();
    await expect(client.getByRole("heading", { level: 1, name: "Elige servicio" })).toBeVisible();
    await expect(client.getByText(visible)).toBeVisible();
  });

  test("el buscador se actualiza solo al escribir y cada salón enseña su primer hueco y un botón para reservar", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const name = `Rapida ${stamp} Peluquería`;
    const { salonId } = await seedBookableSalon({ name, staff: ["Toni"] });
    await rest(`salons?id=eq.${salonId}`, { method: "PATCH", body: { listed: true } });

    const client = await clientPage(browser, page, randomIp());
    await client.goto("/");
    // Sin pulsar «Buscar»: al escribir, los resultados salen solos.
    await client.getByLabel("Nombre del salón o población").fill(`rapida ${stamp}`);
    const result = client.locator("li.salon-result").filter({ hasText: name });
    await expect(result).toHaveCount(1);
    await expect(client).toHaveURL(/\/\?q=/);

    // Vista simple: una línea con el primer hueco y un botón «Reservar».
    await expect(result.getByText(/^Primer hueco: /)).toBeVisible();
    const book = result.getByRole("link", { name: `Reservar: ${name}` });
    await expect(book).toBeVisible();
    await expectNoA11yViolations(client);

    // «Reservar» lleva directo a «Tus datos», con ese primer hueco ya elegido.
    await book.click();
    await expect(client.getByRole("heading", { level: 1, name: "Tus datos" })).toBeVisible();
    await expect(client.getByText(name, { exact: true })).toBeVisible();
  });

  test("al escribir salen sugerencias de poblaciones y peluquerías y se elige con el teclado", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const name = `Sugerida ${stamp} Peluquería`;
    const { salonId } = await seedBookableSalon({ name, staff: ["Toni"] });
    await rest(`salons?id=eq.${salonId}`, { method: "PATCH", body: { listed: true } });

    const client = await clientPage(browser, page, randomIp());
    await client.goto("/");
    const input = client.getByRole("combobox", { name: "Nombre del salón o población" });
    await input.fill(`sugerida ${stamp}`);
    const option = client.getByRole("option", { name: new RegExp(name) });
    await expect(option).toBeVisible();
    await expect(input).toHaveAttribute("aria-expanded", "true");
    await expectNoA11yViolations(client);

    // Con flechas y Enter se llega directo a la reserva de esa peluquería.
    await input.press("ArrowDown");
    await expect(input).toHaveAttribute("aria-activedescendant", /.+/);
    await input.press("Enter");
    await expect(client.getByRole("heading", { level: 1, name: "Elige servicio" })).toBeVisible();

    // Escape cierra las sugerencias.
    await client.goto("/");
    await input.fill(`sugerida ${stamp}`);
    await expect(option).toBeVisible();
    await input.press("Escape");
    await expect(option).toBeHidden();
  });

  test("avisa si no hay resultados o si falta texto", async ({ page }, testInfo) => {
    await page.goto(`/?q=${encodeURIComponent(`nadie-${testInfo.project.name}-${Date.now()}`)}`);
    await expect(page.getByRole("status")).toContainText("No hemos encontrado ningún salón");
    await expectNoA11yViolations(page);

    await page.goto("/?q=a");
    await expect(page.getByRole("status")).toHaveText("Escribe al menos 2 letras para buscar.");
    await expect(page.getByRole("region", { name: "Resultados" })).toHaveCount(0);
  });

  test("/buscar y /ayuda redirigen con 308 y conservan la búsqueda y el idioma", async ({
    request,
  }) => {
    const casos: [string, string][] = [
      ["/buscar?q=toni", "/?q=toni"],
      ["/buscar", "/"],
      ["/ca/buscar?q=zz", "/ca?q=zz"],
      ["/ayuda", "/"],
    ];
    for (const [origen, destino] of casos) {
      const response = await request.get(origen, { maxRedirects: 0 });
      expect(response.status(), origen).toBe(308);
      expect(response.headers()["location"], origen).toBe(destino);
    }
  });

  test("en catalán, el buscador mantiene el idioma", async ({ page }) => {
    await page.goto("/ca");
    await page.getByLabel("Nom del saló o població").fill("zz");
    await page.getByRole("button", { name: "Cercar" }).click();
    await expect(page).toHaveURL(/\/ca\?q=zz$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Perruqueries a Cortame" }),
    ).toBeVisible();
  });

  test("en modo prueba salen las peluquerías de la demo", async ({ page }) => {
    await page.goto("/?q=demo");
    await expect(page.getByRole("link", { name: /^Barbería Toni \(demo\)/ })).toBeVisible();
  });

  test("el dueño activa y desactiva su salón en el buscador", async ({ page }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const name = `Barberia Escaparate ${stamp}`;
    await createOwnedSalon(page, `buscador-${stamp}@example.com`, name);

    const section = page.getByRole("region", { name: "Buscador de Cortame" });
    await expect(section).toContainText("Tu salón no sale en el buscador.");
    await expectNoA11yViolations(page);
    await section.getByRole("button", { name: "Aparecer en el buscador" }).click();
    // La página tiene otro aviso, el de "copiado" (vacío): se busca el de guardado.
    await expect(page.getByRole("status").filter({ hasText: "Listo:" })).toHaveText(
      "Listo: tu salón ya sale en el buscador.",
    );
    await expect(section).toContainText("Tu salón sale en el buscador.");

    // Se vuelve con goto a la dirección guardada: goBack seguido de reload podía chocar con la
    // navegación de vuelta aún en curso (net::ERR_ABORTED).
    const salonUrl = page.url();
    await page.goto(`/?q=${encodeURIComponent(`escaparate ${stamp}`)}`);
    await expect(page.getByRole("link", { name: new RegExp(`^${name}`) })).toBeVisible();

    await page.goto(salonUrl);
    await section.getByRole("button", { name: "Dejar de aparecer" }).click();
    // La página tiene otro aviso, el de "copiado" (vacío): se busca el de guardado.
    await expect(page.getByRole("status").filter({ hasText: "Listo:" })).toHaveText(
      "Listo: tu salón ya no sale en el buscador.",
    );
    await page.goto(`/?q=${encodeURIComponent(`escaparate ${stamp}`)}`);
    await expect(page.getByRole("link", { name: new RegExp(`^${name}`) })).toHaveCount(0);
  });
});
