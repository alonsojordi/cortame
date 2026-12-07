import { expect, test, type Page } from "@playwright/test";
import { clientPage, randomIp, seedBookableSalon } from "./booking-helpers";
import {
  createOwnedSalon,
  expectNoA11yViolations,
  getMagicLink,
  openAccountMenu,
  signIn,
} from "./helpers";

/**
 * Textos legales (RF-61, ADR 0018): enlaces en el pie, en la reserva y en el alta, en
 * castellano y en catalán, con análisis axe; y solo cookies técnicas, sin banner.
 */
const LEGAL = {
  es: {
    prefix: "",
    footer: "Información legal",
    pages: [
      ["Privacidad", "/privacidad", "Política de privacidad"],
      ["Aviso legal", "/aviso-legal", "Aviso legal"],
      ["Cookies", "/cookies", "Política de cookies"],
      ["Accesibilidad", "/accesibilidad", "Declaración de accesibilidad"],
      ["Contrato de encargo", "/contrato-encargo", "Contrato de encargo del tratamiento"],
    ],
  },
  ca: {
    prefix: "/ca",
    footer: "Informació legal",
    pages: [
      ["Privacitat", "/ca/privacidad", "Política de privacitat"],
      ["Avís legal", "/ca/aviso-legal", "Avís legal"],
      ["Galetes", "/ca/cookies", "Política de galetes"],
      ["Accessibilitat", "/ca/accesibilidad", "Declaració d'accessibilitat"],
      ["Contracte d'encàrrec", "/ca/contrato-encargo", "Contracte d'encàrrec del tractament"],
    ],
  },
} as const;

const BOOKING = {
  es: {
    anyStaff: /Me da igual/,
    details: "Tus datos",
    privacyLink: "Información de privacidad completa",
    privacyTitle: "Información de privacidad de las reservas",
    policy: "Política de privacidad",
    agreement: "Contrato de encargo",
  },
  ca: {
    anyStaff: /M'és igual/,
    details: "Les teves dades",
    privacyLink: "Informació de privacitat completa",
    privacyTitle: "Informació de privacitat de les reserves",
    policy: "Política de privacitat",
    agreement: "Contracte d'encàrrec",
  },
} as const;

function legalFooter(page: Page, name: string) {
  return page.getByRole("contentinfo").getByRole("navigation", { name });
}

for (const locale of ["es", "ca"] as const) {
  const legal = LEGAL[locale];

  test(`[${locale}] el pie enlaza los cinco textos legales y todos pasan axe`, async ({ page }) => {
    await page.goto(legal.prefix || "/");
    for (const [link, path, title] of legal.pages) {
      await legalFooter(page, legal.footer).getByRole("link", { name: link, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(page.locator("article.legal")).not.toHaveAttribute("lang", /.+/);
      // Se ve que es un borrador: lo revisará una persona con formación jurídica.
      await expect(page.getByRole("main").getByRole("note").first()).toContainText(
        locale === "es" ? "Borrador pendiente de revisión jurídica." : "Esborrany pendent",
      );
      await expectNoA11yViolations(page);
    }
  });

  test(`[${locale}] la reserva enlaza la información de privacidad por capas`, async ({
    browser,
    page,
  }, testInfo) => {
    const text = BOOKING[locale];
    const { slug } = await seedBookableSalon({
      name: `Barberia Legal ${locale} ${testInfo.project.name} ${Date.now()}`,
      // Con dos profesionales sale el paso "¿Con quién?", como en reserva.spec.ts.
      staff: ["Toni", "Marta"],
    });
    const client = await clientPage(browser, page, randomIp());
    await client.goto(`${legal.prefix}/s/${slug}`);
    await client.getByRole("link", { name: /Corte/ }).click();
    await client.getByRole("link", { name: text.anyStaff }).click();
    await client.locator(".times a").first().click();
    await expect(client.getByRole("heading", { level: 1, name: text.details })).toBeVisible();

    // Primera capa junto a la casilla (LOPDGDD art. 11): el salón es el responsable.
    const firstLayer = client.locator(".privacy .hint");
    await expect(firstLayer).toContainText("RGPD");
    const link = firstLayer.getByRole("link", { name: text.privacyLink });
    await expect(link).toHaveAttribute("href", `${legal.prefix}/s/${slug}/privacidad`);

    // Segunda capa: la del salón, con los enlaces a la política de Cortame y al contrato.
    await client.goto(`${legal.prefix}/s/${slug}/privacidad`);
    await expect(client.getByRole("heading", { level: 1, name: text.privacyTitle })).toBeVisible();
    await expect(client.getByRole("main").getByRole("link", { name: text.policy })).toHaveAttribute(
      "href",
      `${legal.prefix}/privacidad`,
    );
    await expect(
      client.getByRole("main").getByRole("link", { name: text.agreement }),
    ).toHaveAttribute("href", `${legal.prefix}/contrato-encargo`);
    await expectNoA11yViolations(client);
    await client.context().close();
  });

  test(`[${locale}] crear la cuenta enlaza la política de privacidad`, async ({ page }) => {
    await page.goto(`${legal.prefix}/entrar/crear-cuenta`);
    const policy = page.getByRole("main").getByRole("link", { name: BOOKING[locale].policy });
    await expect(policy).toHaveAttribute("href", `${legal.prefix}/privacidad`);
    await expectNoA11yViolations(page);
    await page.goto(`${legal.prefix}/entrar`);
    await expect(
      page.getByRole("main").getByRole("link", { name: BOOKING[locale].policy }),
    ).toHaveAttribute("href", `${legal.prefix}/privacidad`);
  });
}

test("en los demás idiomas se muestra el texto en castellano con un aviso", async ({ page }) => {
  await page.goto("/en/cookies");
  await expect(page.getByRole("heading", { level: 1, name: "Política de cookies" })).toBeVisible();
  await expect(page.locator("article.legal")).toHaveAttribute("lang", "es");
  await expect(
    page.getByText(
      "This legal text is only available in Spanish and Catalan. We are showing you the Spanish version.",
    ),
  ).toBeVisible();
  await expect(legalFooter(page, "Legal information").getByRole("link")).toHaveCount(5);
  await expectNoA11yViolations(page);
});

test("quien solo mira o reserva no recibe ninguna cookie y no hay banner", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  for (const path of ["/", "/buscar", "/s/barberia-toni", "/cookies", "/ca/privacidad"]) {
    await page.goto(path);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  expect(await context.cookies()).toEqual([]);
  await context.close();
});

test.describe("alta del salón con el contrato de encargo (RNF-52)", () => {
  test("no deja crear el salón sin aceptar el contrato y lo enlaza", async ({ page }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    await signIn(page, `contrato-${stamp}@example.com`);

    // La sesión vive en cookies de sesión: sin caducidad, se borran al cerrar el navegador.
    const session = (await page.context().cookies()).filter((c) => c.name.startsWith("sb-"));
    expect(session.length).toBeGreaterThan(0);
    for (const cookie of session) expect(cookie.expires, cookie.name).toBe(-1);

    await page.goto("/panel/salon/nuevo");
    await expect(page.getByRole("link", { name: "Leer el contrato de encargo" })).toHaveAttribute(
      "href",
      "/contrato-encargo",
    );
    await page.getByLabel("Nombre del salón").fill(`Barbería Contrato ${stamp}`);
    await page.getByRole("button", { name: "Crear salón" }).click();
    const box = page.getByLabel("He leído y acepto el contrato de encargo del tratamiento");
    await expect(box).toHaveAttribute("aria-invalid", "true");
    await expect(box).toHaveAccessibleDescription(
      /Marca la casilla para aceptar el contrato y crear el salón\./,
    );
    await expect(page.getByLabel("Nombre del salón")).toHaveValue(`Barbería Contrato ${stamp}`);
    await expectNoA11yViolations(page);

    await box.check();
    await page.getByRole("button", { name: "Crear salón" }).click();
    await expect(page).toHaveURL(/\/panel\/seguridad\/activar\?creado=1$/);
  });

  test("en catalán, la casilla y el enlace al contrato también están", async ({
    page,
  }, testInfo) => {
    await signIn(page, `contracte-${testInfo.project.name}-${Date.now()}@example.com`);
    await page.goto("/ca/panel/salon/nuevo");
    await expect(
      page.getByLabel("He llegit i accepto el contracte d'encàrrec del tractament"),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Llegir el contracte d'encàrrec" }),
    ).toHaveAttribute("href", "/ca/contrato-encargo");
    await expectNoA11yViolations(page);
  });

  test("el propietario ve qué versión aceptó y cuándo", async ({ page }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const name = `Barbería Versión ${stamp}`;
    const salonId = await createOwnedSalon(page, `version-${stamp}@example.com`, name);
    // Recién creado, el inicio no pide aceptar nada.
    await expect(page.getByText("aún no ha aceptado el contrato")).toHaveCount(0);
    await page.getByRole("link", { name: "Contrato de encargo del tratamiento" }).click();
    await expect(page).toHaveURL(new RegExp(`/panel/salones/${salonId}/contrato$`));
    await expect(
      page.getByRole("heading", { level: 1, name: "Contrato de encargo del tratamiento" }),
    ).toBeVisible();
    await expect(page.getByText(/^Aceptado el .+\. Versión 2026-12-01\.$/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Aceptar el contrato" })).toHaveCount(0);
    await expectNoA11yViolations(page);
  });
});

test.describe("«Recordarme en este dispositivo» (ADR 0018)", () => {
  test("la pantalla de entrar es corta: el formulario primero y la información legal al final", async ({
    page,
  }) => {
    await page.goto("/entrar");
    const button = await page.getByRole("button", { name: "Enviarme el enlace" }).boundingBox();
    const password = await page.getByRole("link", { name: "Entrar con contraseña" }).boundingBox();
    const privacy = await page.getByRole("link", { name: "Política de privacidad" }).boundingBox();
    expect(button && password && privacy).toBeTruthy();
    expect(password?.y).toBeGreaterThan(button?.y ?? 0);
    expect(privacy?.y).toBeGreaterThan(password?.y ?? 0);
    // La cookie sigue explicada: cuánto dura y cuándo no marcarla.
    await expect(page.getByText("Guardamos una cookie durante 400 días.")).toBeVisible();
  });

  test("con la casilla, la sesión dura 400 días; al salir se retira", async ({
    page,
  }, testInfo) => {
    const email = `recordar-${testInfo.project.name}-${Date.now()}@example.com`;
    await page.goto("/entrar");
    const box = page.getByLabel("Recordarme en este dispositivo");
    // Empieza sin marcar: el consentimiento tiene que ser una acción de la persona.
    await expect(box).not.toBeChecked();
    await expect(
      page.getByRole("main").getByRole("link", { name: "Política de cookies" }),
    ).toHaveAttribute("href", "/cookies");
    await expectNoA11yViolations(page);

    await page.getByLabel("Email").fill(email);
    await box.check();
    await page.getByRole("button", { name: "Enviarme el enlace" }).click();
    await expect(page.getByRole("status")).toBeVisible();
    const link = await getMagicLink(email);
    // La elección no viaja en el enlace: se queda en este navegador hasta que lo abra.
    expect(new URL(link).searchParams.has("recordar")).toBe(false);
    const pending = (await page.context().cookies()).find((c) => c.name === "cortame_recordar");
    expect(pending?.value).toBe("pedido");
    await page.goto(link);
    await expect(page).toHaveURL(/\/panel$/);

    const cookies = await page.context().cookies();
    const remember = cookies.find((c) => c.name === "cortame_recordar");
    expect(remember?.httpOnly).toBe(true);
    const session = cookies.filter((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name));
    expect(session.length).toBeGreaterThan(0);
    const in300Days = Date.now() / 1000 + 300 * 24 * 60 * 60;
    for (const cookie of session) expect(cookie.expires, cookie.name).toBeGreaterThan(in300Days);

    // Se sale desde una ruta en catalán: la cookie se borra igual (mismo path "/").
    await page.goto("/ca/panel");
    await openAccountMenu(page);
    await page.getByRole("button", { name: "Tancar la sessió" }).click();
    await expect(page).toHaveURL(/\/ca\/entrar$/);
    const after = await page.context().cookies();
    expect(after.find((c) => c.name === "cortame_recordar")).toBeUndefined();
  });

  test("si el enlace se abre en otro navegador, la sesión no se recuerda", async ({
    browser,
    page,
  }, testInfo) => {
    const email = `recordar-otro-${testInfo.project.name}-${Date.now()}@example.com`;
    await page.goto("/entrar");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Recordarme en este dispositivo").check();
    await page.getByRole("button", { name: "Enviarme el enlace" }).click();
    await expect(page.getByRole("status")).toBeVisible();

    const other = await browser.newContext();
    const otherPage = await other.newPage();
    await otherPage.goto(await getMagicLink(email));
    await expect(otherPage).toHaveURL(/\/panel$/);
    const cookies = await other.cookies();
    expect(cookies.find((c) => c.name === "cortame_recordar")).toBeUndefined();
    const session = cookies.filter((c) => c.name.startsWith("sb-"));
    expect(session.length).toBeGreaterThan(0);
    for (const cookie of session) expect(cookie.expires, cookie.name).toBe(-1);
    await other.close();
  });

  test("en catalán y con contraseña también está la casilla", async ({ page }) => {
    await page.goto("/ca/entrar/contrasena");
    await expect(page.getByLabel("Recorda'm en aquest dispositiu")).not.toBeChecked();
    await expect(
      page.getByRole("main").getByRole("link", { name: "Política de galetes" }),
    ).toHaveAttribute("href", "/ca/cookies");
    await expectNoA11yViolations(page);
  });
});
