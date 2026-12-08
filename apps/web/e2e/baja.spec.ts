import { expect, test } from "@playwright/test";
import { clientPage, randomIp, rest } from "./booking-helpers";
import { createOwnedSalon, expectNoA11yViolations } from "./helpers";

/**
 * Baja del salón (RF-65): exportar primero, esperar, poder cancelar, justificante público
 * sin datos personales y borrado real al terminar la espera.
 */

const CRON_SECRET = "clave-de-pega-solo-para-e2e-0123456789";

test.describe("baja del salón (RF-65)", () => {
  test("sin exportar no se puede pedir; pedir, cancelar, volver a pedir y ejecutar", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(
      page,
      `baja-${stamp}@example.com`,
      `Peluqueria Baja ${stamp}`,
    );
    await rest("clients", {
      method: "POST",
      body: [{ salon_id: salonId, name: "Cliente Baja", phone: "+34600888111", email: null }],
    });

    await page.goto(`/panel/salones/${salonId}/datos`);
    // La baja va al final y aparte, con el color de error, y dice qué se borra
    const zone = page.locator(".danger-zone");
    await expect(page.locator("main section").last()).toHaveClass(/danger-zone/);
    await expect(zone).toContainText("después no se puede deshacer");
    const baja = zone.getByRole("link", { name: "Dar de baja el salón" });
    await expect(baja).toHaveCSS("color", "rgb(179, 38, 30)");
    await expect(page.getByRole("link", { name: "Importar datos" })).not.toHaveClass(
      /button-danger/,
    );
    await expectNoA11yViolations(page);
    await baja.click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Dar de baja el salón" }),
    ).toBeVisible();
    await expect(page.getByText("Todavía no has descargado tus datos")).toBeVisible();
    await expect(page.getByRole("button", { name: "Pedir la baja del salón" })).toBeDisabled();
    await expectNoA11yViolations(page);

    // Descargar los datos (queda anotado en el registro de actividad)
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Descargar mis datos" }).click(),
    ]);
    expect((await download.path()).length).toBeGreaterThan(0);

    await page.reload();
    await expect(page.getByText("Has descargado tus datos en los últimos 7 días")).toBeVisible();
    await page.getByLabel("Días de espera").selectOption("7");
    await page.getByLabel(/Entiendo que se borrarán todos los datos/).check();
    await page.getByRole("button", { name: "Pedir la baja del salón" }).click();
    await expect(page.getByText("Baja pedida.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Baja programada" })).toBeVisible();
    await expectNoA11yViolations(page);

    // El aviso sale en todas las pantallas del salón
    await page.goto(`/panel/salones/${salonId}`);
    await expect(page.getByText(/Este salón se borrará el/)).toBeVisible();

    // El justificante es público y no lleva datos personales
    const receipts = await rest<{ receipt_id: string }[]>(
      `salon_deletions?salon_id=eq.${salonId}&select=receipt_id`,
    );
    const receiptId = receipts[0]?.receipt_id ?? "";
    const anonymous = await clientPage(browser, page, randomIp());
    await anonymous.goto(`/baja/${receiptId}`);
    await expect(
      anonymous.getByRole("heading", { level: 1, name: "Justificante de baja de un salón" }),
    ).toBeVisible();
    await expect(anonymous.getByText(/Pendiente: la baja está pedida/)).toBeVisible();
    await expect(anonymous.getByText("Peluqueria Baja")).toHaveCount(0);
    await expectNoA11yViolations(anonymous);

    // Cancelar y volver a pedir
    await page.goto(`/panel/salones/${salonId}/datos/baja`);
    await page.getByRole("button", { name: "Cancelar la baja" }).click();
    await expect(page.getByText("Baja cancelada.")).toBeVisible();
    await anonymous.reload();
    await expect(anonymous.getByText(/Cancelada: la baja se canceló/)).toBeVisible();

    await page.getByLabel(/Entiendo que se borrarán todos los datos/).check();
    await page.getByRole("button", { name: "Pedir la baja del salón" }).click();
    await expect(page.getByRole("heading", { name: "Baja programada" })).toBeVisible();

    // La nueva petición tiene su propio justificante
    const again = await rest<{ receipt_id: string }[]>(
      `salon_deletions?salon_id=eq.${salonId}&select=receipt_id`,
    );
    const secondId = again[0]?.receipt_id ?? "";
    expect(secondId).not.toBe(receiptId);
    await anonymous.goto(`/baja/${secondId}`);

    // La tarea diaria no toca una baja que aún espera
    const early = await page.request.get("/api/cron/bajas", {
      headers: { Authorization: `Bearer ${CRON_SECRET}` },
    });
    expect(early.ok()).toBe(true);
    expect(await rest<unknown[]>(`salons?id=eq.${salonId}&select=id`)).toHaveLength(1);

    // Sin la clave correcta, la ruta no existe
    const denied = await page.request.get("/api/cron/bajas", {
      headers: { Authorization: "Bearer otra-clave-distinta-0123456789" },
    });
    expect(denied.status()).toBe(404);

    // Adelantamos la fecha como si la espera hubiera terminado y pasa la tarea diaria
    await rest(`salon_deletions?salon_id=eq.${salonId}`, {
      method: "PATCH",
      body: { scheduled_at: new Date(Date.now() - 60_000).toISOString() },
    });
    const run = await page.request.get("/api/cron/bajas", {
      headers: { Authorization: `Bearer ${CRON_SECRET}` },
    });
    expect(run.ok()).toBe(true);

    expect(await rest<unknown[]>(`salons?id=eq.${salonId}`)).toHaveLength(0);
    expect(await rest<unknown[]>(`clients?salon_id=eq.${salonId}&select=id`)).toHaveLength(0);

    await anonymous.reload();
    await expect(anonymous.getByText(/Ejecutada: el salón y todos sus datos/)).toBeVisible();
    await expectNoA11yViolations(anonymous);
    await anonymous.context().close();
  });
});
