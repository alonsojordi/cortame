import { expect, test } from "@playwright/test";
import {
  chooseDarkMode,
  collectConsoleErrors,
  expectNoA11yViolations,
  expectTokensApplied,
  openAccountMenu,
} from "./helpers";

test.describe("cambio de idioma", () => {
  test("mantiene los estilos al cambiar de idioma sin recargar", async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await page.goto("/");
    await expectTokensApplied(page);

    for (const locale of ["ca", "en", "de", "ar", "es"]) {
      // El selector es un desplegable arriba a la derecha (en el móvil, dentro del menú de la
      // cuenta): primero se abre.
      await openAccountMenu(page);
      await page.getByRole("banner").locator(".language-menu summary").click();
      await page.locator(`a[hreflang=${locale}]`).first().click();
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expectTokensApplied(page);
    }
    expect(errors.filter((e) => e.includes("Content Security Policy"))).toEqual([]);
  });

  test("el árabe se muestra de derecha a izquierda", async ({ page }) => {
    await page.goto("/ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    // Aviso de traducción automática, dentro del contenido. El de la cabecera es el del modo
    // prueba (ADR 0010).
    await expect(page.getByRole("main").getByRole("note")).toHaveText(
      "ترجمة آلية. قد تحتوي على أخطاء.",
    );
  });

  test("el idioma por defecto es el castellano aunque el navegador pida otro", async ({
    browser,
  }) => {
    // ADR 0011: sin prefijo en la URL siempre es castellano, no se mira Accept-Language.
    const context = await browser.newContext({ locale: "en-US" });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page).toHaveURL(/localhost:3000\/$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await context.close();
  });

  test("el selector de idioma es un desplegable que se cierra con Escape", async ({ page }) => {
    await page.goto("/");
    await openAccountMenu(page);
    const toggle = page.getByRole("banner").locator(".language-menu summary");
    await expect(toggle).toHaveAccessibleName("Cambiar idioma: Español");
    // Cerrado, la lista no se ve ni se puede pulsar.
    await expect(page.getByRole("link", { name: "Català" })).toBeHidden();

    await toggle.click();
    await expect(page.getByRole("link", { name: "Català" })).toBeVisible();
    await expectNoA11yViolations(page);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("link", { name: "Català" })).toBeHidden();
    await expect(toggle).toBeFocused();

    // Y se cierra al pulsar fuera.
    await toggle.click();
    // En el borde de la barra de la cabecera, fuera de las listas desplegables.
    await page.locator(".site-bar").click({ position: { x: 4, y: 2 } });
    await expect(page.getByRole("link", { name: "Català" })).toBeHidden();
  });

  test("el castellano no lleva prefijo y el catalán sí", async ({ page }) => {
    await page.goto("/es");
    await expect(page).toHaveURL(/localhost:3000\/$/);
    await page.goto("/ca/entrar");
    await expect(page.getByRole("link", { name: "Entrar amb contrasenya" })).toBeVisible();
  });
});

test.describe("accesibilidad (axe, WCAG 2.2 AA)", () => {
  for (const path of ["/", "/entrar", "/ca/entrar", "/ar/entrar", "/ar"]) {
    test(`sin infracciones en ${path}`, async ({ page }) => {
      await page.goto(path);
      await expectNoA11yViolations(page);
    });
  }

  test("sin infracciones en modo oscuro", async ({ page }) => {
    await chooseDarkMode(page);
    await page.goto("/entrar");
    await expectNoA11yViolations(page);
  });

  test("los controles del navegador siguen el modo oscuro", async ({ page }) => {
    // Las opciones de un <select> salían blancas con texto claro en modo oscuro.
    await chooseDarkMode(page);
    await page.goto("/");
    const scheme = await page.evaluate(
      () => getComputedStyle(document.documentElement).colorScheme,
    );
    expect(scheme).toBe("dark");
    const colors = await page.evaluate(() => {
      const select = document.createElement("select");
      const option = document.createElement("option");
      select.append(option);
      document.body.append(select);
      const result = {
        background: getComputedStyle(option).backgroundColor,
        color: getComputedStyle(option).color,
        body: getComputedStyle(document.body).backgroundColor,
        text: getComputedStyle(document.body).color,
      };
      select.remove();
      return result;
    });
    expect(colors.background).toBe(colors.body);
    expect(colors.color).toBe(colors.text);
  });
});
