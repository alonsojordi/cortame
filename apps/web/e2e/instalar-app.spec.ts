import { expect, test, type Page } from "@playwright/test";
import { createOwnedSalon, expectNoA11yViolations } from "./helpers";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
const DESKTOP =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

/** El navegador solo lanza este evento si decide que la web es instalable: aquí se simula. */
async function offerInstall(page: Page) {
  await page.evaluate(() => {
    const event = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(event, {
      prompt: () => {
        (window as unknown as { instalarPedido: boolean }).instalarPedido = true;
        return Promise.resolve();
      },
    });
    window.dispatchEvent(event);
  });
}

async function home(page: Page, testInfo: { project: { name: string } }, who: string) {
  const stamp = `${testInfo.project.name}-${Date.now()}`;
  const salonId = await createOwnedSalon(page, `${who}-${stamp}@example.com`, `Instala ${stamp}`);
  return `/panel/salones/${salonId}`;
}

test.describe("aviso para instalar la app: Android (RF-48)", () => {
  test.use({ userAgent: ANDROID, hasTouch: true, isMobile: true });

  test("sale cuando el navegador ofrece instalar, lanza el diálogo y se puede cerrar para siempre", async ({
    page,
  }, testInfo) => {
    const url = await home(page, testInfo, "android");
    const aviso = page.getByRole("region", { name: "Instala Cortame en tu móvil" });
    await expect(aviso).toHaveCount(0);

    await expect(async () => {
      await offerInstall(page);
      await expect(aviso).toBeVisible({ timeout: 500 });
    }).toPass();
    await expect(aviso.getByRole("button", { name: "Instalar Cortame" })).toBeVisible();
    await expectNoA11yViolations(page);

    await aviso.getByRole("button", { name: "Ahora no" }).click();
    await expect(aviso).toHaveCount(0);
    expect(
      await page.evaluate(() => window.localStorage.getItem("cortame-install-dismissed")),
    ).toBe("1");

    // No vuelve a salir en este dispositivo, aunque el navegador lo vuelva a ofrecer.
    await page.goto(url);
    await offerInstall(page);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(aviso).toHaveCount(0);
  });

  test("el botón lanza el diálogo de instalación del navegador", async ({ page }, testInfo) => {
    await home(page, testInfo, "android-boton");
    const aviso = page.getByRole("region", { name: "Instala Cortame en tu móvil" });
    await expect(async () => {
      await offerInstall(page);
      await expect(aviso).toBeVisible({ timeout: 500 });
    }).toPass();
    await aviso.getByRole("button", { name: "Instalar Cortame" }).click();
    await expect(aviso).toHaveCount(0);
    expect(
      await page.evaluate(() => (window as unknown as { instalarPedido?: boolean }).instalarPedido),
    ).toBe(true);
  });
});

test.describe("aviso para instalar la app: iPhone (RF-48)", () => {
  test.use({ userAgent: IPHONE, hasTouch: true, isMobile: true });

  test("explica los dos pasos, sin botón de instalar, y se puede cerrar", async ({
    page,
  }, testInfo) => {
    await home(page, testInfo, "iphone");
    const aviso = page.getByRole("region", { name: "Instala Cortame en tu móvil" });
    await expect(aviso).toBeVisible();
    await expect(aviso.getByText("Toca Compartir.")).toBeVisible();
    await expect(aviso.getByText("Elige «Añadir a pantalla de inicio».")).toBeVisible();
    await expect(aviso.getByRole("button", { name: "Instalar Cortame" })).toHaveCount(0);
    await expectNoA11yViolations(page);

    await aviso.getByRole("button", { name: "Ahora no" }).click();
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(aviso).toHaveCount(0);
  });
});

test.describe("aviso para instalar la app: ordenador (RF-48)", () => {
  test.use({ userAgent: DESKTOP, hasTouch: false, isMobile: false });

  test("nunca sale en el ordenador", async ({ page }, testInfo) => {
    await home(page, testInfo, "escritorio");
    await offerInstall(page);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("region", { name: "Instala Cortame en tu móvil" })).toHaveCount(0);
  });
});
