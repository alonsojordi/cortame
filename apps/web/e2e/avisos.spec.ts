import { expect, test } from "@playwright/test";
import { rest } from "./booking-helpers";
import { createOwnedSalon, expectNoA11yViolations, openAccountMenu } from "./helpers";

/**
 * Avisos push y app instalable (RF-44, ADR 0022): manifiesto, service worker, CSP y la
 * pantalla «Avisos». El servicio de avisos del navegador (FCM, Mozilla, Apple) no se puede
 * usar en la CI: se sustituye la suscripción por una de pega y se comprueba todo lo nuestro
 * (el permiso, el guardado con RLS y el borrado).
 */

const P256DH =
  "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM";
const AUTH = "tBHItJI5svbpez7KI4CCXg";

test.describe("app instalable y avisos (RF-44)", () => {
  test("el manifiesto cumple los criterios de instalación y sus iconos existen", async ({
    request,
  }) => {
    const response = await request.get("/manifest.webmanifest");
    expect(response.status()).toBe(200);
    const manifest = (await response.json()) as {
      name: string;
      start_url: string;
      display: string;
      icons: { src: string; sizes: string; type: string; purpose?: string }[];
    };
    expect(manifest.name).toBe("Cortame");
    expect(manifest.start_url).toBe("/panel");
    // iOS solo trata la web como app con display standalone o fullscreen.
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.map((i) => i.sizes)).toEqual(
      expect.arrayContaining(["192x192", "512x512"]),
    );
    expect(manifest.icons.some((i) => i.purpose === "maskable")).toBe(true);
    for (const icon of manifest.icons) {
      const res = await request.get(icon.src);
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toContain("image/png");
    }
  });

  test("el service worker se sirve sin caché y la CSP lo permite", async ({ page, request }) => {
    const sw = await request.get("/sw.js");
    expect(sw.status()).toBe(200);
    expect(sw.headers()["content-type"]).toContain("javascript");
    expect(sw.headers()["cache-control"]).toContain("no-cache");
    const home = await page.goto("/");
    const csp = home?.headers()["content-security-policy"] ?? "";
    expect(csp).toContain("worker-src 'self'");
    expect(csp).toContain("manifest-src 'self'");
  });

  test("el propietario activa y desactiva los avisos de su dispositivo", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const endpoint = `https://updates.push.services.mozilla.com/wpush/v2/${stamp}`;
    await page.addInitScript(
      ({ endpoint, p256dh, auth }) => {
        // Suscripción de pega: el resto (service worker real, permiso, acción de servidor) es real.
        let current: unknown = null;
        const fake = {
          endpoint,
          toJSON: () => ({ endpoint, keys: { p256dh, auth } }),
          unsubscribe: async () => {
            current = null;
            return true;
          },
        };
        PushManager.prototype.getSubscription = async () => current as PushSubscription | null;
        PushManager.prototype.subscribe = async () => {
          current = fake;
          return fake as unknown as PushSubscription;
        };
        // Chromium sin interfaz devuelve «denied» aunque se conceda el permiso.
        let permission: NotificationPermission = "default";
        Object.defineProperty(Notification, "permission", { get: () => permission });
        Notification.requestPermission = async () => {
          permission = "granted";
          return permission;
        };
      },
      { endpoint, p256dh: P256DH, auth: AUTH },
    );

    await createOwnedSalon(page, `avisos-${stamp}@example.com`, `Peluqueria Avisos ${stamp}`);
    await openAccountMenu(page);
    await page
      .getByRole("navigation", { name: "Tu cuenta" })
      .getByRole("link", { name: "Avisos" })
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Avisos en este dispositivo" }),
    ).toBeVisible();
    // Si falla, el mensaje enseña qué estado se ha mostrado.
    await expect
      .poll(async () => page.getByRole("main").innerText())
      .toContain("Los avisos están desactivados en este dispositivo.");
    await expectNoA11yViolations(page);

    await page.getByRole("button", { name: "Activar avisos" }).click();
    await expect(page.getByText("Los avisos están activados en este dispositivo.")).toBeVisible();
    const saved = await rest<{ endpoint: string; locale: string }[]>(
      `push_subscriptions?endpoint=eq.${encodeURIComponent(endpoint)}&select=endpoint,locale`,
    );
    expect(saved).toEqual([{ endpoint, locale: "es" }]);
    await expectNoA11yViolations(page);

    await page.getByRole("button", { name: "Desactivar avisos" }).click();
    await expect(
      page.getByText("Los avisos están desactivados en este dispositivo."),
    ).toBeVisible();
    await expect
      .poll(
        async () =>
          (
            await rest<unknown[]>(
              `push_subscriptions?endpoint=eq.${encodeURIComponent(endpoint)}&select=id`,
            )
          ).length,
      )
      .toBe(0);
  });

  test("si el navegador tiene los avisos bloqueados, lo explica", async ({ page }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    await createOwnedSalon(page, `avisos-no-${stamp}@example.com`, `Peluqueria Bloqueo ${stamp}`);
    await page.addInitScript(() => {
      Object.defineProperty(Notification, "permission", { get: () => "denied" });
    });
    await page.goto("/panel/avisos");
    await expect(page.getByText(/Tienes los avisos bloqueados/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Activar avisos" })).toHaveCount(0);
    await expectNoA11yViolations(page);
  });

  test.describe("iPhone sin añadir a la pantalla de inicio", () => {
    test.use({
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
    });

    test("explica cómo añadir Cortame a la pantalla de inicio", async ({ page }, testInfo) => {
      const stamp = `${testInfo.project.name}-${Date.now()}`;
      await createOwnedSalon(page, `avisos-ios-${stamp}@example.com`, `Peluqueria iOS ${stamp}`);
      await page.goto("/panel/avisos");
      await expect(page.getByText(/añadir Cortame a la pantalla de inicio/)).toBeVisible();
      await expect(page.getByRole("button", { name: "Activar avisos" })).toHaveCount(0);
      await expectNoA11yViolations(page);
    });
  });
});
