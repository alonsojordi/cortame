import { expect, test, type Browser, type Page } from "@playwright/test";
import { createOwnedSalon, expectNoA11yViolations } from "./helpers";

/**
 * Reserva pública de extremo a extremo (RF-30, RF-31, RF-32, RF-33, RF-37, RF-22,
 * RNF-20, RNF-22, RNF-23). Los datos del salón se crean con la API del Supabase LOCAL.
 */

const API = process.env["E2E_SUPABASE_URL"] ?? "http://127.0.0.1:54321";

async function rest<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const secret = process.env["E2E_SUPABASE_SECRET_KEY"];
  if (!secret) throw new Error("Falta E2E_SUPABASE_SECRET_KEY (clave secreta del Supabase local)");
  const response = await fetch(`${API}/rest/v1/${path}`, {
    method: init.method ?? "GET",
    headers: {
      apikey: secret,
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (!response.ok) throw new Error(`${path}: ${response.status} ${await response.text()}`);
  return (await response.json()) as T;
}

/**
 * Un corte de 30 min (+5 de limpieza) reservable online y los profesionales indicados.
 * El salón abre de lunes a sábado de 9:30 a 20:00 (horario por defecto).
 */
async function seedBookableSalon(options: {
  salonId?: string;
  name: string;
  staff: string[];
}): Promise<{ salonId: string; slug: string }> {
  let salonId = options.salonId;
  if (!salonId) {
    const slug = options.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60);
    const [salon] = await rest<{ id: string }[]>("salons", {
      method: "POST",
      body: { name: options.name, slug, phone: "+34931112233", address: "Carrer Major 1" },
    });
    salonId = salon?.id ?? "";
  }
  const [{ slug } = { slug: "" }] = await rest<{ slug: string }[]>(
    `salons?id=eq.${salonId}&select=slug`,
  );
  const [service] = await rest<{ id: string }[]>("services", {
    method: "POST",
    body: { salon_id: salonId, name: "Corte", price_cents: 1800, buffer_minutes: 5 },
  });
  await rest("service_phases", {
    method: "POST",
    body: {
      salon_id: salonId,
      service_id: service?.id,
      position: 1,
      kind: "active",
      duration_minutes: 30,
    },
  });
  const staff = await rest<{ id: string }[]>("staff", {
    method: "POST",
    body: options.staff.map((name, i) => ({ salon_id: salonId, name, sort_order: i })),
  });
  await rest("staff_services", {
    method: "POST",
    body: staff.map((s) => ({ staff_id: s.id, service_id: service?.id, salon_id: salonId })),
  });
  return { salonId, slug };
}

/** Un navegador sin sesión, como el de un cliente, con su propia IP para el límite de tasa. */
async function clientPage(browser: Browser, page: Page, ip: string) {
  const context = await browser.newContext({
    ...(page.viewportSize() ? { viewport: page.viewportSize() } : {}),
    locale: "es-ES",
    extraHTTPHeaders: { "x-forwarded-for": ip },
  });
  return context.newPage();
}

function randomIp() {
  return `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
}

async function fillDetails(page: Page, name: string, phone: string) {
  await page.getByLabel("Nombre").fill(name);
  await page.getByLabel("Móvil").fill(phone);
  await page.getByLabel("Email").fill(
    `${name
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replace(/\s+/g, ".")}@example.com`,
  );
  await page.getByLabel("He leído la información de privacidad").check();
}

test.describe("reserva pública (RF-31)", () => {
  test("un cliente reserva sin cuenta y la cita aparece en el panel", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Reserva ${stamp}`;
    const salonId = await createOwnedSalon(page, `reserva-${stamp}@example.com`, salonName);
    const { slug } = await seedBookableSalon({
      salonId,
      name: salonName,
      staff: ["Toni", "Marta"],
    });

    const client = await clientPage(browser, page, randomIp());
    await client.goto(`/s/${slug}`);

    // Paso 1: servicio
    await expect(client.getByRole("heading", { level: 1, name: "Elige servicio" })).toBeVisible();
    await expect(client.getByText("Paso 1 de 4")).toBeVisible();
    await expectNoA11yViolations(client);
    await client.getByRole("link", { name: /Corte/ }).click();

    // Paso 2: profesional
    await expect(client.getByRole("heading", { level: 1, name: "¿Con quién?" })).toBeVisible();
    await expectNoA11yViolations(client);
    await client.getByRole("link", { name: /Me da igual/ }).click();

    // Paso 3: día y hora, con el peine del día
    await expect(client.getByRole("heading", { level: 1, name: "Elige día y hora" })).toBeVisible();
    await expect(client.getByRole("img", { name: /Disponibilidad del día/ })).toBeVisible();
    await expectNoA11yViolations(client);
    const firstTime = client.locator(".times a").first();
    const time = (await firstTime.textContent())?.trim() ?? "";
    expect(time).toMatch(/^\d{2}:\d{2}$/);
    await firstTime.click();

    // Paso 4: datos. Enviar vacío marca los errores junto a cada campo.
    await expect(client.getByRole("heading", { level: 1, name: "Tus datos" })).toBeVisible();
    await expectNoA11yViolations(client);
    await client.getByLabel("Nombre").fill("Ana López");
    await client.getByRole("button", { name: `Reservar a las ${time}` }).click();
    await expect(client.getByText("Revisa el móvil", { exact: false })).toBeVisible();
    await expect(client.getByText("Marca la casilla para poder reservar.")).toBeVisible();
    // No se pierde lo escrito.
    await expect(client.getByLabel("Nombre")).toHaveValue("Ana López");
    await expectNoA11yViolations(client);

    await fillDetails(client, "Ana López", "600 11 22 33");
    await client.getByRole("button", { name: `Reservar a las ${time}` }).click();

    // Paso 5: confirmación
    await expect(client.getByRole("heading", { level: 1, name: "Reservado" })).toBeVisible();
    await expect(client.getByText(new RegExp(`a las ${time} con (Toni|Marta)`))).toBeVisible();
    await expectNoA11yViolations(client);
    await client.context().close();

    // El salón ve la cita en el panel.
    await page.goto(`/panel/salones/${salonId}`);
    await page.getByRole("link", { name: "Próximas citas" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Próximas citas" })).toBeVisible();
    const appointment = page.getByRole("listitem").filter({ hasText: "Ana López" });
    await expect(appointment).toContainText(time);
    await expect(appointment).toContainText("Corte");
    await expect(appointment.getByRole("link", { name: /Llamar a Ana López/ })).toHaveAttribute(
      "href",
      "tel:+34600112233",
    );
    await expect(page.getByText(`/s/${slug}`)).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test("dos personas a la vez en el mismo hueco: una reserva y la otra elige otro", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const { slug } = await seedBookableSalon({
      name: `Peluqueria Carrera ${stamp}`,
      staff: ["Bea"],
    });

    // Con un solo profesional, el paso "¿con quién?" se salta.
    const first = await clientPage(browser, page, randomIp());
    await first.goto(`/s/${slug}`);
    await first.getByRole("link", { name: /Corte/ }).click();
    await expect(first.getByText("Paso 2 de 3")).toBeVisible();
    await first.locator(".times a").first().click();
    await expect(first.getByRole("heading", { level: 1, name: "Tus datos" })).toBeVisible();

    const second = await clientPage(browser, page, randomIp());
    await second.goto(first.url());
    await expect(second.getByRole("heading", { level: 1, name: "Tus datos" })).toBeVisible();

    await fillDetails(first, "Carla Uno", "611 111 111");
    await fillDetails(second, "Dani Dos", "622 222 222");
    const submit = (p: Page) => p.getByRole("button", { name: /^Reservar a las/ }).click();
    await Promise.all([submit(first), submit(second)]);

    const done = (p: Page) => p.getByRole("heading", { level: 1, name: "Reservado" });
    await expect(async () => {
      const results = await Promise.all([done(first).count(), done(second).count()]);
      expect(results.reduce((a, b) => a + b, 0)).toBe(1);
    }).toPass();
    const loser = (await done(first).count()) === 1 ? second : first;

    const taken = loser
      .getByRole("alert")
      .filter({ hasText: "Ese hueco lo acaba de coger otra persona" });
    await expect(taken).toBeVisible();
    // Lo escrito sigue ahí y se reserva otra hora cercana con un toque.
    await expect(loser.getByLabel("Nombre")).not.toHaveValue("");
    await expectNoA11yViolations(loser);
    await taken.getByRole("button").first().click();
    await expect(done(loser)).toBeVisible();

    await first.context().close();
    await second.context().close();
  });

  test("funciona en árabe, de derecha a izquierda y en modo oscuro", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const { slug } = await seedBookableSalon({ name: `Salon Idiomas ${stamp}`, staff: ["Toni"] });
    const client = await clientPage(browser, page, randomIp());
    await client.emulateMedia({ colorScheme: "dark" });
    await client.goto(`/ar/s/${slug}`);
    await expect(client.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(client.getByRole("heading", { level: 1, name: "اختر الخدمة" })).toBeVisible();
    await expectNoA11yViolations(client);
    await client.getByRole("link", { name: /Corte/ }).click();
    await expect(
      client.getByRole("heading", { level: 1, name: "اختر اليوم والساعة" }),
    ).toBeVisible();
    await expectNoA11yViolations(client);
    await client.context().close();
  });

  test("un enlace de salón que no existe da 404", async ({ page }) => {
    const response = await page.goto("/s/no-existe-este-salon");
    expect(response?.status()).toBe(404);
  });
});
