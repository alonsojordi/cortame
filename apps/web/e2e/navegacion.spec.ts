import { expect, test } from "@playwright/test";
import {
  chooseDarkMode,
  createOwnedSalon,
  expectNoA11yViolations,
  openAccountMenu,
  openSalonMenu,
} from "./helpers";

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

    await openSalonMenu(page);
    await sections.getByRole("link", { name: "Servicios" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Servicios" })).toBeVisible();

    // Menú de la cuenta: vuelve a la lista de salones.
    const account = page.getByRole("navigation", { name: "Tu cuenta" });
    await openAccountMenu(page);
    await account.getByRole("link", { name: "Mis salones" }).click();
    await expect(page).toHaveURL(/\/panel$/);
    await openAccountMenu(page);
    await expect(account.getByRole("link", { name: "Mis salones" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByRole("heading", { level: 1, name: "Mis salones" })).toBeVisible();
    await expect(page.getByRole("link", { name })).toBeVisible();
  });

  test("en el móvil el salón tiene una barra abajo con «Más» y en escritorio el menú está a la vista", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    await createOwnedSalon(page, `menu-movil-${stamp}@example.com`, `Barbería Móvil ${stamp}`);
    const sections = page.getByRole("navigation", { name: "Secciones del salón" });

    await page.setViewportSize({ width: 390, height: 844 });
    // Lo más usado está siempre a mano; el resto, tras «Más».
    for (const label of ["Inicio", "Agenda", "Citas", "Clientes"]) {
      await expect(sections.getByRole("link", { name: label })).toBeVisible();
    }
    const more = sections.getByRole("button", { name: "Más" });
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await expect(sections.getByRole("link", { name: "Servicios" })).toBeHidden();
    expect(await sections.evaluate((el) => getComputedStyle(el).position)).toBe("fixed");
    await openSalonMenu(page);
    await expect(sections.getByRole("link", { name: "Servicios" })).toBeVisible();
    await expect(sections.getByRole("link", { name: "Equipo" })).toBeVisible();
    await expectNoA11yViolations(page);

    // «Más» es una hoja modal con título y «Cerrar»: el foco se queda dentro y Escape la cierra.
    const sheet = page.getByRole("dialog", { name: "Más" });
    await expect(sheet).toBeVisible();
    const close = sheet.getByRole("button", { name: "Cerrar" });
    expect((await close.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    // Con Tab el foco nunca cae en la página de detrás (si sale del todo, queda en el navegador).
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      expect(
        await sheet.evaluate(
          (el) => el.contains(document.activeElement) || document.activeElement === document.body,
        ),
      ).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(more).toBeFocused();
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await more.click();
    await close.click();
    await expect(sheet).toBeHidden();
    await openSalonMenu(page);

    // Al elegir una sección, «Más» se recoge y queda marcado como donde estás.
    await sections.getByRole("link", { name: "Servicios" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Servicios" })).toBeVisible();
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await expect(more).toHaveAttribute("aria-current", "true");

    // La cabecera es de una fila y el nombre del salón no se repite fuera del título.
    const header = page.getByRole("banner");
    await expect(header.getByRole("button", { name: "Cuenta y ajustes" })).toBeVisible();
    await expect(header.getByRole("button", { name: "Cerrar sesión" })).toBeHidden();
    await openAccountMenu(page);
    await expect(header.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();
    await expect(header.getByRole("button", { name: "Modo oscuro" })).toBeVisible();
    await expectNoA11yViolations(page);
    await page.keyboard.press("Escape");
    await expect(header.getByRole("button", { name: "Cerrar sesión" })).toBeHidden();

    // En escritorio no hay barra ni icono de cuenta: todo está a la vista como siempre.
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(sections.getByRole("button", { name: "Más" })).toBeHidden();
    await expect(header.getByRole("button", { name: "Cuenta y ajustes" })).toBeHidden();
    await expect(header.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();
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
    await page.goto("/");
    await expect(menu.getByRole("link", { name: "Peluquerías" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expectNoA11yViolations(page);
    await page.goto("/?q=toni");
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
