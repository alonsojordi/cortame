import { expect, test } from "@playwright/test";
import { seedBookableSalon } from "./booking-helpers";
import { expectNoA11yViolations } from "./helpers";

/**
 * Modo prueba (ADR 0010, RGPD art. 5.1.c y 25): todas las páginas avisan de que es una versión
 * de prueba, en el idioma elegido, y piden a los buscadores que no las indexen.
 * La web principal de los e2e tiene CORTAME_TEST_MODE=true, como las previews.
 */
const BANNER = {
  es: "Versión de prueba: no uses datos reales de otras personas.",
  ca: "Versió de prova: no facis servir dades reals d'altres persones.",
  ar: "نسخة تجريبية: لا تستخدم بيانات حقيقية لأشخاص آخرين.",
};

test.describe("modo prueba (ADR 0010)", () => {
  test("la portada y el acceso avisan de la prueba en cada idioma y no se indexan", async ({
    page,
  }) => {
    await page.goto("/");
    const banner = page.getByRole("banner").getByRole("note");
    await expect(banner).toHaveText(BANNER.es);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expectNoA11yViolations(page);

    await page.goto("/ca/entrar");
    await expect(banner).toHaveText(BANNER.ca);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

    await page.goto("/ar/entrar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(banner).toHaveText(BANNER.ar);
    await expectNoA11yViolations(page);
  });

  test("la reserva pública y su privacidad avisan de la prueba", async ({ page }, testInfo) => {
    const { slug } = await seedBookableSalon({
      name: `Barberia Aviso ${testInfo.project.name} ${Date.now()}`,
      staff: ["Toni"],
    });
    await page.goto(`/s/${slug}`);
    await expect(page.getByRole("banner").getByRole("note")).toHaveText(BANNER.es);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expectNoA11yViolations(page);

    await page.goto(`/s/${slug}/privacidad`);
    await expect(
      page.getByText(
        "Esto es una versión de prueba de Cortame. No escribas datos reales de otras personas.",
      ),
    ).toBeVisible();
    await expectNoA11yViolations(page);
  });
});
