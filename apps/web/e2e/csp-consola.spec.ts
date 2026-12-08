import { expect, test, type Page } from "@playwright/test";
import { clientPage, randomIp, seedBookableSalon } from "./booking-helpers";
import { createOwnedSalon } from "./helpers";

/**
 * La consola no debe mostrar errores de la política de contenido (CSP) en las pantallas
 * principales (RNF-21, RNF-83). Se queja de cualquier estilo o script en línea sin nonce.
 *
 * Los avisos de vercel.live (la barra de comentarios de Vercel) solo existen en las previews:
 * no son de la aplicación y se descartan por el origen que citan. Ver docs/03-arquitectura.md.
 */
const CSP_MESSAGE = /Content Security Policy/i;
const VERCEL_TOOLBAR = /vercel\.live/i;

function watchCsp(page: Page): string[] {
  const violations: string[] = [];
  page.on("console", (message) => {
    const text = message.text();
    if (message.type() === "error" && CSP_MESSAGE.test(text) && !VERCEL_TOOLBAR.test(text)) {
      violations.push(text);
    }
  });
  return violations;
}

async function settle(page: Page) {
  await page.waitForLoadState("load");
  // Next.js carga más trozos y precarga enlaces justo después de la carga.
  await page.waitForTimeout(500);
}

test.describe("política de contenido (CSP)", () => {
  test("portada, listado, salón, reserva y cita sin errores de CSP", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Csp ${stamp}`;
    const salonId = await createOwnedSalon(page, `csp-${stamp}@example.com`, salonName);
    const { slug } = await seedBookableSalon({ salonId, name: salonName, staff: ["Toni"] });

    const client = await clientPage(browser, page, randomIp());
    const violations = watchCsp(client);

    for (const path of ["/", "/peluquerias", "/entrar", `/s/${slug}`]) {
      await client.goto(path);
      await settle(client);
    }
    await client.getByRole("link", { name: /Corte/ }).click();
    await client.getByRole("link", { name: "Elegir día y hora" }).click();
    await expect(client.getByRole("heading", { level: 1, name: "Elige día y hora" })).toBeVisible();
    await settle(client);
    await client.locator(".times a").first().click();
    await expect(client.getByRole("heading", { level: 1, name: "Tus datos" })).toBeVisible();
    await settle(client);
    await client.getByLabel("Nombre").fill("Ana Csp");
    await client.getByLabel("Móvil").fill("600 11 22 33");
    await client.getByLabel("He leído la información de privacidad").check();
    await client.getByRole("button", { name: /^Reservar a las/ }).click();
    await expect(client.getByRole("heading", { level: 1, name: "Reservado" })).toBeVisible();
    await settle(client);
    expect(violations).toEqual([]);
  });

  test("panel sin errores de CSP", async ({ page }, testInfo) => {
    const violations = watchCsp(page);
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    await createOwnedSalon(page, `csp-panel-${stamp}@example.com`, `Barberia Panel ${stamp}`);
    await settle(page);
    await page.goto("/panel");
    await settle(page);
    expect(violations).toEqual([]);
  });

  test("las precargas de enlaces de la portada no dan 404", async ({ page }) => {
    const failed: string[] = [];
    page.on("response", (response) => {
      if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`);
    });
    await page.goto("/entrar");
    await settle(page);
    expect(failed).toEqual([]);
  });
});
