import { expect, test } from "@playwright/test";
import { createOwnedSalon, expectNoA11yViolations } from "./helpers";

test.describe("navegación del panel", () => {
  test("el salón tiene su menú de secciones y la cabecera el de la cuenta", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const name = `Peluquería Menú ${stamp}`;
    const salonId = await createOwnedSalon(page, `menu-${stamp}@example.com`, name);

    const sections = page.getByRole("navigation", { name: "Secciones del salón" });
    await expect(sections).toBeVisible();
    await expect(sections.getByRole("link", { name: "Inicio" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    // Lo primero que ve el salón: su página de reservas para compartirla.
    await expect(page.getByRole("region", { name: "Tu enlace de reservas" })).toBeVisible();
    // La dirección no es el nombre del enlace: un slug como "barberia-servicios" no debe
    // confundirse con la sección "Servicios" del menú.
    await expect(page.getByRole("link", { name: "Abrir mi página de reservas" })).toHaveAttribute(
      "href",
      /\/s\/peluqueria-menu-/,
    );
    await expectNoA11yViolations(page);

    // Cada sección queda marcada en el menú, también en sus subpáginas.
    await sections.getByRole("link", { name: "Agenda" }).click();
    await expect(page).toHaveURL(new RegExp(`/panel/salones/${salonId}/agenda`));
    await expect(sections.getByRole("link", { name: "Agenda" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(sections.getByRole("link", { name: "Inicio" })).not.toHaveAttribute(
      "aria-current",
    );
    await expectNoA11yViolations(page);

    await sections.getByRole("link", { name: "Servicios" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Servicios" })).toBeVisible();

    // Menú de la cuenta: vuelve a la lista de salones.
    const account = page.getByRole("navigation", { name: "Tu cuenta" });
    await account.getByRole("link", { name: "Mis salones" }).click();
    await expect(page).toHaveURL(/\/panel$/);
    await expect(account.getByRole("link", { name: "Mis salones" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByRole("heading", { level: 1, name: "Mis salones" })).toBeVisible();
    await expect(page.getByRole("link", { name })).toBeVisible();
  });

  test("sin infracciones en modo oscuro, con desplegables", async ({ page }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    await createOwnedSalon(page, `menu-oscuro-${stamp}@example.com`, `Barbería Oscura ${stamp}`);
    await page.emulateMedia({ colorScheme: "dark" });
    await expectNoA11yViolations(page);
    await page.goto("/panel/salon/nuevo");
    await expectNoA11yViolations(page);
  });

  test("sin sesión, la cabecera no enseña el menú de la cuenta", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Cortame, ir a la portada" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Tu cuenta" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Cerrar sesión" })).toHaveCount(0);
  });
});
