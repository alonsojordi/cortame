import { expect, test } from "@playwright/test";
import {
  deleteAuthUser,
  enrollTotp,
  expectNoA11yViolations,
  getMagicLink,
  openAccountMenu,
  signIn,
} from "./helpers";

// La CI arranca la web con PLATFORM_ADMIN_EMAILS=admin-movil@example.com,admin-escritorio@example.com
// y con la clave secreta del Supabase local (ADR 0006).
test.describe("administración de la plataforma (ADR 0006)", () => {
  test("el administrador activa la MFA y ve el resumen de salones", async ({ page }, testInfo) => {
    const email = `admin-${testInfo.project.name}@example.com`;
    await deleteAuthUser(email);

    await page.goto("/entrar");
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Enviarme el enlace" }).click();
    await expect(page.getByRole("status")).toBeVisible();
    await page.goto(await getMagicLink(email));

    // El panel deja aplazar la MFA (ADR 0007), pero la administración no se abre sin ella.
    await expect(page).toHaveURL(/\/panel$/);
    await openAccountMenu(page);
    await page.getByRole("link", { name: "Administración de la plataforma" }).click();
    await expect(page).toHaveURL(/\/panel\/seguridad\/activar$/);
    await enrollTotp(page);
    await openAccountMenu(page);
    await page.getByRole("link", { name: "Administración de la plataforma" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { level: 1, name: "Administración" })).toBeVisible();
    // barberia-toni viene del seed (supabase/seed.sql).
    await expect(page.getByRole("cell", { name: "barberia-toni", exact: true })).toBeVisible();
    await expect(page.getByText(email)).toHaveCount(0);
    // Estado del modo prueba (ADR 0010), solo para consultarlo: la CI lo enciende en los dos.
    const testMode = page.getByRole("region", { name: "Modo prueba" });
    await expect(testMode.getByRole("definition")).toHaveText(["Encendido", "Encendido"]);
    // Solo puede haber la «i» de ayuda: ningún botón para cambiar el modo prueba desde aquí.
    await expect(testMode.getByRole("button", { name: /^(?!Más información$)/ })).toHaveCount(0);
    // Ajustes (ADR 0030): se guardan en la base de datos y se dejan como estaban.
    const settings = page.getByRole("region", { name: "Ajustes" });
    await expect(settings.getByRole("radio", { name: "Anunciar los recordatorios" })).toBeChecked();
    await settings.getByRole("radio", { name: "No anunciarlos" }).check();
    await settings.getByRole("button", { name: "Guardar ajustes" }).click();
    await expect(settings.getByRole("status")).toHaveText("Ajustes guardados.");
    await page.reload();
    await expect(settings.getByRole("radio", { name: "No anunciarlos" })).toBeChecked();
    await settings.getByRole("radio", { name: "Anunciar los recordatorios" }).check();
    await settings.getByRole("button", { name: "Guardar ajustes" }).click();
    await expect(settings.getByRole("status")).toHaveText("Ajustes guardados.");
    await expectNoA11yViolations(page);
  });

  test("a quien no es administrador le responde 404 y no ve el enlace", async ({
    page,
  }, testInfo) => {
    await signIn(page, `no-admin-${testInfo.project.name}-${Date.now()}@example.com`);
    await openAccountMenu(page);
    await expect(page.getByRole("link", { name: "Administración de la plataforma" })).toHaveCount(
      0,
    );
    const response = await page.goto("/admin");
    expect(response?.status()).toBe(404);
  });

  test("sin sesión, la administración redirige a entrar", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/entrar$/);
  });
});
