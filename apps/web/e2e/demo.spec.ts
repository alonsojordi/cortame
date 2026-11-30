import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers";

/**
 * Demo por rol (ADR 0012). El seed carga la demo con app.demo_reset(), como staging. La CI
 * arranca la web con CORTAME_TEST_MODE=true y la clave secreta del Supabase local. Que sin
 * modo prueba no aparezca lo cubre e2e/sin-modo-prueba/sin-demo.spec.ts.
 */
test.describe("probar Cortame por rol (ADR 0012)", () => {
  test("el botón «Activar modo test» despliega las tres formas de probar", async ({ page }) => {
    await page.goto("/entrar");
    // Cerrado al llegar: primero se ve el acceso con email.
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByRole("button", { name: "Entrar como gestor" })).toBeHidden();
    await expectNoA11yViolations(page);
    await page.getByText("Activar modo test").click();
    const demo = page.getByRole("region", { name: "Prueba Cortame sin registrarte" });
    await expect(demo).toBeVisible();
    await expect(demo.getByRole("heading", { level: 3 })).toHaveText([
      "Como cliente",
      "Como gestor de peluquería",
      "Como administrador de Cortame",
    ]);
    await expect(
      demo.getByRole("link", { name: "Reservar en Barbería Toni (demo)" }),
    ).toBeVisible();
    // El acceso con email sigue ahí.
    await expect(page.getByLabel("Email")).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test("como cliente: la reserva del salón demo avisa de que todo se comparte", async ({
    page,
  }) => {
    await page.goto("/entrar");
    await page.getByText("Activar modo test").click();
    await page.getByRole("link", { name: "Reservar en Perruqueria Montse (demo)" }).click();
    await expect(page).toHaveURL(/\/s\/demo-perruqueria-montse$/);
    await expect(page.getByRole("heading", { level: 1, name: "Elige servicio" })).toBeVisible();
    await expect(
      page.getByText("Salón de demostración: lo que escribas aquí lo verá cualquiera", {
        exact: false,
      }),
    ).toBeVisible();
    // Los servicios de la demo, con el que lleva exposición.
    await expect(page.getByRole("link", { name: /Tint/ })).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test("como gestor: entra sin correo, ve las dos peluquerías y su agenda", async ({ page }) => {
    await page.goto("/entrar");
    await page.getByText("Activar modo test").click();
    await page.getByRole("button", { name: "Entrar como gestor" }).click();
    await expect(page).toHaveURL(/\/panel$/);
    const main = page.getByRole("main");
    await expect(main.getByRole("link", { name: "Barbería Toni (demo)" })).toBeVisible();
    await expect(main.getByRole("link", { name: "Perruqueria Montse (demo)" })).toBeVisible();
    // Sin recordatorio de MFA: la cuenta es compartida.
    await expect(page.getByRole("link", { name: /verificación en dos pasos/i })).toHaveCount(0);
    await expectNoA11yViolations(page);

    await main.getByRole("link", { name: "Barbería Toni (demo)" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Barbería Toni (demo)" }),
    ).toBeVisible();
    const salonUrl = page.url();
    await page.goto(`${salonUrl}/equipo`);
    for (const name of ["Toni", "Laura", "Iván"]) {
      await expect(
        page.getByRole("main").getByRole("link", { name: `Editar ${name}` }),
      ).toBeVisible();
    }

    // No se puede activar la MFA en la cuenta compartida.
    await page.goto("/panel/seguridad/activar");
    await expect(
      page.getByText("En la cuenta demo no se puede activar", { exact: false }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Empezar" })).toHaveCount(0);
    await expectNoA11yViolations(page);
  });

  test("como administrador: entra sin MFA y solo ve los salones demo", async ({ page }) => {
    await page.goto("/entrar");
    await page.getByText("Activar modo test").click();
    await page.getByRole("button", { name: "Entrar como administrador" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { level: 1, name: "Administración" })).toBeVisible();
    await expect(page.getByText("Estás en la administración demo", { exact: false })).toBeVisible();
    await expect(page.getByRole("row").filter({ hasText: "demo-barberia-toni" })).toBeVisible();
    await expect(
      page.getByRole("row").filter({ hasText: "demo-perruqueria-montse" }),
    ).toBeVisible();
    // barberia-toni es un salón "real" del seed: el administrador demo no lo ve.
    await expect(page.getByRole("row").filter({ hasText: /^barberia-toni$/ })).toHaveCount(0);
    await expect(page.getByRole("cell", { name: "barberia-toni", exact: true })).toHaveCount(0);
    // Tampoco el total de cuentas reales.
    await expect(page.getByText("Cuentas", { exact: true })).toHaveCount(0);
    await expectNoA11yViolations(page);
  });

  test("también en catalán", async ({ page }) => {
    await page.goto("/ca/entrar");
    await page.getByText("Activar el mode de prova").click();
    await page.getByRole("button", { name: "Entrar com a gestor" }).click();
    await expect(page).toHaveURL(/\/ca\/panel$/);
  });
});
