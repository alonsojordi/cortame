import { expect, test } from "@playwright/test";
import { seedBookableSalon } from "./booking-helpers";
import { createOwnedSalon, expectNoA11yViolations } from "./helpers";

/**
 * Un solo botón principal (relleno) por pantalla y etiquetas de al menos 16 px
 * en Inicio, Servicios, Compartir y Tus datos (ADR 0045, RNF-60).
 */
test.describe("un botón principal por pantalla", () => {
  test("Inicio, Servicios, Compartir y Tus datos tienen un solo botón principal", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(
      page,
      `principal-${stamp}@example.com`,
      `Barbería Principal ${stamp}`,
    );
    const base = `/panel/salones/${salonId}`;

    for (const [path, heading] of [
      [base, undefined],
      [`${base}/servicios`, "Servicios"],
      [`${base}/compartir`, "Compartir y cartel"],
      [`${base}/datos`, "Tus datos"],
    ] as const) {
      await page.goto(path);
      if (heading) {
        await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      }
      await page.waitForLoadState("load");
      const primaries = await page
        .locator("main .button-primary:visible")
        .evaluateAll((els) => els.map((el) => (el.textContent ?? "").trim()));
      expect(primaries.length, `${path}: ${primaries.join(" | ")}`).toBeLessThanOrEqual(1);
    }
  });

  test("las cifras de Inicio y los enlaces «Volver» miden al menos 16 px", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(
      page,
      `etiquetas-${stamp}@example.com`,
      `Barbería Etiquetas ${stamp}`,
    );
    // Con profesionales, Inicio enseña el panel «Hoy» con sus cifras.
    await seedBookableSalon({
      salonId,
      name: `Barbería Etiquetas ${stamp}`,
      staff: ["Toni"],
    });
    const size = (selector: string) =>
      page
        .locator(selector)
        .first()
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));

    await page.goto(`/panel/salones/${salonId}`);
    await expect(page.locator(".today-figures dt").first()).toBeVisible();
    expect(await size(".today-figures dt")).toBeGreaterThanOrEqual(16);
    await expectNoA11yViolations(page);

    await page.goto(`/panel/salones/${salonId}/compartir`);
    await expect(page.locator(".breadcrumb a").first()).toBeVisible();
    expect(await size(".breadcrumb a")).toBeGreaterThanOrEqual(16);
  });
});
