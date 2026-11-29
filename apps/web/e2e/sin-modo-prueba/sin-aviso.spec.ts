import { expect, test } from "@playwright/test";
import { seedBookableSalon } from "../booking-helpers";
import { expectNoA11yViolations } from "../helpers";

/**
 * Sin modo prueba (ADR 0010), como será producción: ni aviso, ni noindex, ni nota en la
 * privacidad de la reserva. Web sin CORTAME_TEST_MODE (playwright.config.ts).
 */
test("sin modo prueba no hay aviso de prueba ni noindex", async ({ page }, testInfo) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Versión de prueba", { exact: false })).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expectNoA11yViolations(page);

  const { slug } = await seedBookableSalon({
    name: `Barberia Sin Aviso ${testInfo.project.name} ${Date.now()}`,
    staff: ["Toni"],
  });
  await page.goto(`/s/${slug}/privacidad`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("versión de prueba", { exact: false })).toHaveCount(0);
});
