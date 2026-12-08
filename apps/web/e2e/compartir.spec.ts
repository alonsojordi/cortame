import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { createOwnedSalon, expectNoA11yViolations, openSalonMenu } from "./helpers";

/** Todas las peticiones de la página tienen que ir a nuestro propio dominio (RNF de privacidad). */
function onlySameOrigin(page: Page): string[] {
  const foreign: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (!["localhost", "127.0.0.1"].includes(url.hostname) && url.protocol.startsWith("http")) {
      foreign.push(request.url());
    }
  });
  return foreign;
}

test.describe("ayuda para poner el enlace en Google e Instagram (RF-3A)", () => {
  test("explica los pasos con fuentes oficiales y es accesible", async ({ page }) => {
    const foreign = onlySameOrigin(page);
    await page.goto("/ayuda/enlace-google");
    await expect(
      page.getByRole("heading", { level: 1, name: "Poner tu enlace en Google e Instagram" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "Lo que Google exige" }),
    ).toBeVisible();
    const source = page.getByRole("link", { name: "Gestionar los enlaces de empresas locales" });
    await expect(source).toHaveAttribute("href", /^https:\/\/support\.google\.com\/business\//);
    await expect(source).toHaveAttribute("rel", /noopener/);
    await expectNoA11yViolations(page);
    expect(foreign).toEqual([]);
  });
});

test.describe("compartir, cartel y página del salón (RF-30, RF-3A, RF-3C)", () => {
  test("el dueño descarga su QR y su cartel, completa la identidad y la página lo muestra", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const name = `Barbería Compartir ${stamp}`;
    const salonId = await createOwnedSalon(page, `compartir-${stamp}@example.com`, name);

    // Compartir: enlaces por canal, QR y cartel
    await openSalonMenu(page);
    await page.getByRole("link", { name: "Compartir y cartel" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Compartir y cartel" })).toBeVisible();
    await expect(
      page.getByRole("img", { name: `Código QR de la página de reservas de ${name}` }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Copiar enlace de Instagram" })).toBeVisible();
    // Los botones de copiar ya llevan el enlace: no se escribe la dirección, saldría duplicada.
    await expect(page.locator(".share-url")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Copiar enlace de Instagram" })).toHaveAttribute(
      "data-url",
      /\?o=instagram/,
    );
    // Cada canal es una fila: el nombre y, a la derecha, «Copiar». Al pulsar avisa con «Copiado».
    const instagramRow = page.getByRole("listitem").filter({ hasText: "Instagram" }).first();
    await expect(instagramRow.getByRole("button")).toHaveText("Copiar");
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await instagramRow.getByRole("button").click();
    await expect(instagramRow.getByRole("status")).toHaveText("Copiado");
    // Las ayudas están tras una «i» y no se ven hasta abrirla.
    await expect(page.getByText("Apunta con la cámara del móvil")).toBeHidden();
    await page.getByRole("button", { name: "Más información" }).nth(1).click();
    await expect(page.getByText("Apunta con la cámara del móvil")).toBeVisible();
    await expectNoA11yViolations(page);

    const generalUrl =
      (await page
        .getByRole("button", { name: "Copiar enlace de Enlace general" })
        .getAttribute("data-url")) ?? "";
    const slug = new URL(generalUrl).pathname.split("/").at(-1) ?? "";
    expect(slug).not.toBe("");

    // Descargas: PDF A4 y A5 y SVG del QR, solo con sesión
    for (const size of ["a4", "a5"]) {
      const response = await page.request.get(`/api/cartel/${salonId}/${size}`);
      expect(response.status()).toBe(200);
      expect(response.headers()["content-type"]).toBe("application/pdf");
      expect((await response.body()).subarray(0, 5).toString()).toBe("%PDF-");
    }
    const qr = await page.request.get(`/api/qr/${salonId}`);
    expect(qr.status()).toBe(200);
    expect(qr.headers()["content-type"]).toContain("image/svg+xml");
    expect(await qr.text()).toContain("<svg");

    const anonymous = await browser.newContext();
    expect(
      (
        await anonymous.request.get(`${page.url().split("/panel")[0]}/api/cartel/${salonId}/a4`)
      ).status(),
    ).toBe(404);
    expect(
      (await anonymous.request.get(`${page.url().split("/panel")[0]}/api/qr/${salonId}`)).status(),
    ).toBe(404);
    await anonymous.close();

    // Identidad: archivo no válido, texto alternativo obligatorio y subida correcta
    await page.goto(`/panel/salones/${salonId}/identidad`);
    await expectNoA11yViolations(page);
    const logo = page.getByRole("region", { name: "Logotipo" });
    await logo.getByLabel("Imagen", { exact: true }).setInputFiles({
      name: "logo.png",
      mimeType: "image/png",
      buffer: Buffer.from("esto no es una imagen"),
    });
    await logo.getByLabel("Descripción de la imagen").fill("Logotipo de la barbería");
    await logo.getByRole("button", { name: "Subir imagen" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Solo se admiten fotos" }),
    ).toBeVisible();

    const jpeg = await sharp({
      create: { width: 900, height: 600, channels: 3, background: "#1C9A9A" },
    })
      .withExif({ IFD0: { ImageDescription: "Casa de Juan" } })
      .jpeg()
      .toBuffer();
    await page
      .getByRole("region", { name: "Logotipo" })
      .getByLabel("Imagen", { exact: true })
      .setInputFiles({
        name: "logo.jpg",
        mimeType: "image/jpeg",
        buffer: jpeg,
      });
    await page
      .getByRole("region", { name: "Logotipo" })
      .getByLabel("Descripción de la imagen")
      .fill("Logotipo de la barbería");
    await page
      .getByRole("region", { name: "Logotipo" })
      .getByRole("button", { name: "Subir imagen" })
      .click();
    await expect(page.getByRole("status").filter({ hasText: "Logotipo guardado." })).toBeVisible();

    await page.getByLabel("Tu Instagram (opcional)").fill("@barberia_compartir");
    await page
      .getByLabel("Política de cancelación (opcional)")
      .fill("Avisa con 24 horas si no puedes venir.");
    await page.getByRole("button", { name: "Guardar datos" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Datos guardados." })).toBeVisible();
    await page.getByLabel("Tu Instagram (opcional)").fill("no valido!");
    await page.getByRole("button", { name: "Guardar datos" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "usuario de Instagram" })).toBeVisible();

    // Página pública: logotipo con su texto alternativo, Instagram, política y horario, sin terceros
    const client = await browser.newContext();
    const clientPage = await client.newPage();
    const foreign = onlySameOrigin(clientPage);
    await clientPage.goto(`/s/${slug}?o=instagram`);
    const mark = clientPage.getByRole("img", { name: "Logotipo de la barbería" });
    await expect(mark).toBeVisible();
    expect(await mark.getAttribute("src")).toMatch(/^\/api\/salon-media\//);
    const image = await clientPage.request.get((await mark.getAttribute("src")) ?? "");
    expect(image.status()).toBe(200);
    expect(image.headers()["content-type"]).toBe("image/webp");
    expect((await image.body()).toString("latin1")).not.toContain("Casa de Juan");
    await clientPage.getByText("Más información").click();
    await expect(clientPage.getByRole("heading", { name: "Si no puedes venir" })).toBeVisible();
    await expect(clientPage.getByText("Avisa con 24 horas si no puedes venir.")).toBeVisible();
    await expect(
      clientPage.getByRole("link", { name: /Instagram de .*@barberia_compartir/ }),
    ).toHaveAttribute("href", "https://www.instagram.com/barberia_compartir/");
    await expect(clientPage.getByRole("heading", { name: "Horario" })).toBeVisible();
    await expectNoA11yViolations(clientPage);
    expect(foreign).toEqual([]);
    await client.close();

    // Origen de las visitas: la de Instagram aparece contada en Compartir
    await expect
      .poll(async () => {
        await page.goto(`/panel/salones/${salonId}/compartir`);
        return page.getByRole("list", { name: "De dónde llegan las visitas" }).textContent();
      })
      .toContain("Instagram");

    // Quitar el logotipo borra la imagen
    await page.goto(`/panel/salones/${salonId}/identidad`);
    await page
      .getByRole("region", { name: "Logotipo" })
      .getByRole("button", { name: "Quitar imagen" })
      .click();
    await expect(page.getByRole("status").filter({ hasText: "Logotipo quitado." })).toBeVisible();
  });

  test("la página de un salón sin identidad sigue mostrando la inicial y la regla de cancelación", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    await createOwnedSalon(page, `sinidentidad-${stamp}@example.com`, `Peluquería Sobria ${stamp}`);
    await page.goto("/s/barberia-toni");
    await page.getByText("Más información").click();
    await expect(page.getByRole("heading", { name: "Si no puedes venir" })).toBeVisible();
    await expect(page.getByText(/hasta 1 hora antes/)).toBeVisible();
    await expect(page.getByRole("link", { name: /^Instagram/ })).toHaveCount(0);
  });
});
