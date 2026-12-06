import { expect, test } from "@playwright/test";
import { expectNoA11yViolations, openAccountMenu } from "./helpers";

/**
 * Botón de modo claro y oscuro (ADR 0032). Claro por defecto para todos, también con el sistema
 * en oscuro; la elección se guarda en una cookie de preferencia solo al pulsar el botón.
 */
test.describe("modo claro y oscuro", () => {
  test("sale claro por defecto aunque el sistema esté en oscuro, sin guardar cookies", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(await page.context().cookies()).toEqual([]);
    await expectNoA11yViolations(page);
  });

  test("el botón cambia a oscuro, se recuerda sin parpadeo y se puede volver a claro", async ({
    page,
  }) => {
    await page.goto("/");
    const claro = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--color-fondo").trim(),
    );
    await openAccountMenu(page);
    await page.getByRole("button", { name: "Modo oscuro" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const oscuro = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--color-fondo").trim(),
    );
    expect(oscuro).not.toBe(claro);
    await expectNoA11yViolations(page);

    // La elección llega ya en el HTML del servidor: al recargar y al cambiar de zona sigue oscuro.
    const html = await (await page.request.get("/entrar")).text();
    expect(html).toContain('data-theme="dark"');
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const cookie = (await page.context().cookies()).find((c) => c.name === "cortame_tema");
    expect(cookie?.value).toBe("dark");

    await openAccountMenu(page);
    await page.getByRole("button", { name: "Modo claro" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });

  test("el botón está traducido en catalán y en árabe", async ({ page }) => {
    await page.goto("/ca");
    await openAccountMenu(page);
    await expect(page.getByRole("button", { name: "Mode fosc" })).toBeVisible();
    await page.goto("/ar");
    await openAccountMenu(page);
    await expect(page.getByRole("button", { name: "الوضع الداكن" })).toBeVisible();
    await expectNoA11yViolations(page);
  });
});
