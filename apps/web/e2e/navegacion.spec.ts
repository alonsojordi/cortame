import { expect, test } from "@playwright/test";
import { chooseDarkMode, createOwnedSalon, expectNoA11yViolations, openSalonMenu } from "./helpers";

test.describe("navegación del panel", () => {
  test("el salón tiene su menú de secciones y la cabecera el de la cuenta", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const name = `Peluquería Menú ${stamp}`;
    const salonId = await createOwnedSalon(page, `menu-${stamp}@example.com`, name);

    const sections = page.getByRole("navigation", { name: "Secciones del salón" });
    await expect(sections).toBeVisible();
    await openSalonMenu(page);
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
    await openSalonMenu(page);
    await sections.getByRole("link", { name: "Agenda" }).click();
    await expect(page).toHaveURL(new RegExp(`/panel/salones/${salonId}/agenda`));
    await openSalonMenu(page);
    await expect(sections.getByRole("link", { name: "Agenda" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(sections.getByRole("link", { name: "Inicio" })).not.toHaveAttribute(
      "aria-current",
    );
    await expectNoA11yViolations(page);

    await openSalonMenu(page);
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

  test("en el móvil el menú del salón se despliega con un botón y en escritorio está a la vista", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    await createOwnedSalon(page, `menu-movil-${stamp}@example.com`, `Barbería Móvil ${stamp}`);
    const sections = page.getByRole("navigation", { name: "Secciones del salón" });

    await page.setViewportSize({ width: 390, height: 844 });
    const toggle = page.getByRole("button", { name: "Menú: Inicio" });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(sections.getByRole("link", { name: "Servicios" })).toBeHidden();
    await openSalonMenu(page);
    await expect(sections.getByRole("link", { name: "Servicios" })).toBeVisible();
    await expect(sections.getByRole("link", { name: "Equipo" })).toBeVisible();
    await expectNoA11yViolations(page);

    // Al elegir una sección, el menú se recoge y el botón dice dónde estás.
    await sections.getByRole("link", { name: "Servicios" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Servicios" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Menú: Servicios" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    // En escritorio no hay botón: el menú ya está a la vista.
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.getByRole("button", { name: /^Menú/ })).toBeHidden();
    await expect(sections.getByRole("link", { name: "Equipo" })).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test("sin infracciones en modo oscuro, con desplegables", async ({ page }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    await createOwnedSalon(page, `menu-oscuro-${stamp}@example.com`, `Barbería Oscura ${stamp}`);
    await chooseDarkMode(page);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expectNoA11yViolations(page);
    await page.goto("/panel/salon/nuevo");
    await expectNoA11yViolations(page);
  });

  test("el menú del cliente sale en el listado con buscador y en la entrada, y no durante la reserva", async ({
    page,
  }) => {
    const menu = page.getByRole("navigation", { name: "Principal" });
    await page.goto("/peluquerias");
    await expect(menu.getByRole("link", { name: "Peluquerías" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expectNoA11yViolations(page);
    await page.goto("/buscar");
    await expect(menu.getByRole("link", { name: "Peluquerías" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    // Buscar y listar es una sola opción: ya no hay una pestaña «Buscar» aparte.
    await expect(menu.getByRole("link", { name: "Buscar" })).toHaveCount(0);
    // En pantallas estrechas va fijo abajo; en anchas, bajo la cabecera.
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await menu.evaluate((el) => getComputedStyle(el).position)).toBe("fixed");
    await page.setViewportSize({ width: 1280, height: 800 });
    expect(await menu.evaluate((el) => getComputedStyle(el).position)).toBe("static");
    // En la entrada de peluquerías sigue a la vista, con «Soy peluquería» marcada.
    await page.goto("/entrar");
    await expect(menu.getByRole("link", { name: "Soy peluquería" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(menu.getByRole("link", { name: "Peluquerías" })).toBeVisible();
    await expectNoA11yViolations(page);
    await page.goto("/entrar/contrasena");
    await expect(menu).toBeVisible();
  });

  test("sin sesión, la cabecera no enseña el menú de la cuenta", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Cortame, ir a la portada" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Tu cuenta" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Cerrar sesión" })).toHaveCount(0);
  });
});
