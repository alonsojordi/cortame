import { expect, test, type Page } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers";

/**
 * Página 404 propia, por idioma y sin errores de CSP (RF-50, RNF-21, RNF-60). La 404 de Next.js
 * era inglesa, sin estilos y con scripts sin nonce.
 */
function watchCsp(page: Page): string[] {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && /Content Security Policy/i.test(message.text())) {
      violations.push(message.text());
    }
  });
  return violations;
}

test.describe("página 404", () => {
  test("en castellano: dice qué pasó, qué hacer y lleva a las peluquerías", async ({ page }) => {
    const violations = watchCsp(page);
    const response = await page.goto("/esta-pagina-no-existe");
    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { level: 1, name: "No encontramos esta página" }),
    ).toBeVisible();
    await expect(page.getByText("Puede que el enlace esté mal escrito")).toBeVisible();
    // Cabecera de la marca de siempre.
    await expect(page.locator(".brand-name")).toHaveText("Cortame");
    await expectNoA11yViolations(page);
    const button = page.getByRole("link", { name: "Ver peluquerías" });
    expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    expect(violations).toEqual([]);
    await button.click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("en catalán, por el idioma de la ruta, también en direcciones con varios tramos", async ({
    page,
  }) => {
    const violations = watchCsp(page);
    const response = await page.goto("/ca/nada/de/res");
    expect(response?.status()).toBe(404);
    await expect(page.locator("html")).toHaveAttribute("lang", "ca");
    await expect(
      page.getByRole("heading", { level: 1, name: "No trobem aquesta pàgina" }),
    ).toBeVisible();
    await expectNoA11yViolations(page);
    expect(violations).toEqual([]);
    await page.getByRole("link", { name: "Veure perruqueries" }).click();
    await expect(page).toHaveURL(/\/ca$/);
  });

  test("las rutas sin idioma que el proxy no atiende usan el del navegador y, si no, castellano", async ({
    browser,
  }) => {
    for (const [acceptLanguage, lang, title] of [
      ["ca-ES", "ca", "No trobem aquesta pàgina"],
      ["fr-FR", "es", "No encontramos esta página"],
    ] as const) {
      // «locale» fija el idioma del navegador (cabecera Accept-Language).
      const context = await browser.newContext({ locale: acceptLanguage });
      const page = await context.newPage();
      const violations = watchCsp(page);
      const response = await page.goto("/api/no-existe");
      expect(response?.status()).toBe(404);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expectNoA11yViolations(page);
      expect(violations).toEqual([]);
      await context.close();
    }
  });
});
