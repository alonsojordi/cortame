import { expect, test } from "@playwright/test";
import { seedBookableSalon } from "./booking-helpers";
import { createOwnedSalon, enrollTotp, expectNoA11yViolations, signIn } from "./helpers";

test.describe("alta del salón (RF-02, RF-04)", () => {
  test("crea el salón desde el panel con el slug generado a partir del nombre", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    await signIn(page, `salon-${stamp}@example.com`);

    await page.getByRole("link", { name: "Crear mi salón" }).click();
    await expect(page).toHaveURL(/\/panel\/salon\/nuevo$/);
    await expect(page.getByRole("heading", { level: 1, name: "Crea tu salón" })).toBeVisible();
    await expectNoA11yViolations(page);

    await page.getByLabel("Nombre del salón").fill(`Barbería Prueba ${stamp}`);
    await page.getByLabel("Teléfono (opcional)").fill("600 111 222");
    await page.getByLabel("He leído y acepto el contrato de encargo del tratamiento").check();
    await page.getByRole("button", { name: "Crear salón" }).click();

    // RNF-01: al ser propietario, lo siguiente es activar la verificación en dos pasos.
    await expect(page).toHaveURL(/\/panel\/seguridad\/activar\?creado=1$/);
    await expect(page.getByRole("status")).toHaveText(
      "Salón creado. Ahora te recomendamos proteger tu cuenta.",
    );
    await enrollTotp(page);
    await expect(
      page.getByRole("listitem").filter({ hasText: `Barbería Prueba ${stamp}` }),
    ).toBeVisible();
  });

  test("avisa si el slug ya existe y si el teléfono no es válido, sin perder lo escrito", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    await signIn(page, `slug-${stamp}@example.com`);
    await page.goto("/panel/salon/nuevo");

    // barberia-toni existe en el seed (supabase/seed.sql).
    await page.getByLabel("Nombre del salón").fill("Otra barbería");
    await page.getByLabel("Dirección de tu página (opcional)").fill("barberia-toni");
    await page.getByLabel("He leído y acepto el contrato de encargo del tratamiento").check();
    await page.getByRole("button", { name: "Crear salón" }).click();
    await expect(page.locator("form").getByRole("alert")).toHaveText("Revisa los campos marcados.");
    const slug = page.getByLabel("Dirección de tu página (opcional)");
    await expect(slug).toHaveAttribute("aria-invalid", "true");
    await expect(slug).toHaveAccessibleDescription(
      /Esa dirección ya la usa otro salón\. Prueba con otra\./,
    );
    await expect(page.getByLabel("Nombre del salón")).toHaveValue("Otra barbería");
    await expectNoA11yViolations(page);

    await page.getByLabel("Dirección de tu página (opcional)").fill(`otra-${stamp}`);
    await page.getByLabel("Teléfono (opcional)").fill("123");
    await page.getByLabel("He leído y acepto el contrato de encargo del tratamiento").check();
    await page.getByRole("button", { name: "Crear salón" }).click();
    const phone = page.getByLabel("Teléfono (opcional)");
    await expect(phone).toHaveAttribute("aria-invalid", "true");
    await expect(phone).toHaveAccessibleDescription(
      "Revisa el teléfono: por ejemplo, 600 111 222.",
    );
  });

  test("con un nombre muy corto pide escribir la dirección y marca todos los errores", async ({
    page,
  }, testInfo) => {
    await signIn(page, `corto-${testInfo.project.name}-${Date.now()}@example.com`);
    await page.goto("/panel/salon/nuevo");
    await page.getByLabel("Nombre del salón").fill("X");
    await page.getByLabel("Teléfono (opcional)").fill("12");
    await page.getByLabel("He leído y acepto el contrato de encargo del tratamiento").check();
    await page.getByRole("button", { name: "Crear salón" }).click();
    await expect(page.getByLabel("Dirección de tu página (opcional)")).toHaveAccessibleDescription(
      /escríbela tú/,
    );
    await expect(page.getByLabel("Teléfono (opcional)")).toHaveAttribute("aria-invalid", "true");
    await expectNoA11yViolations(page);
  });

  test("sin sesión, el alta redirige a entrar", async ({ page }) => {
    await page.goto("/panel/salon/nuevo");
    await expect(page).toHaveURL(/\/entrar$/);
  });
});

test.describe("primeros pasos de un salón nuevo (RF-47)", () => {
  test("cuatro pasos que se marcan solos al hacerlos y la lista desaparece al completarse", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(page, `pasos-${stamp}@example.com`, `Pasos ${stamp}`);
    const home = `/panel/salones/${salonId}`;
    const steps = page.getByRole("region", { name: "Primeros pasos" });
    const step = (name: string) => steps.getByRole("listitem").filter({ hasText: name });

    await expect(steps).toBeVisible();
    await expect(steps.getByRole("listitem")).toHaveCount(4);
    await expect(steps.getByText("Pendiente")).toHaveCount(4);
    await expectNoA11yViolations(page);

    // Cada paso lleva a su pantalla.
    await steps.getByRole("link", { name: "Añade tus servicios" }).click();
    await expect(page).toHaveURL(new RegExp(`${home}/servicios/nuevo$`));

    // «Trabajo solo» da por hecho el paso del equipo sin apuntar a nadie.
    await page.goto(home);
    await steps.getByRole("button", { name: "Trabajo solo" }).click();
    await expect(step("Añade al equipo").getByText("Hecho")).toBeVisible();

    // Los servicios cuentan al existir de verdad (consulta a la base de datos).
    await seedBookableSalon({ salonId, name: `Pasos ${stamp}`, staff: ["Toni"] });
    await page.goto(home);
    await expect(step("Añade tus servicios").getByText("Hecho")).toBeVisible();
    // El horario por defecto no cuenta: hay que guardarlo.
    await expect(step("Revisa tu horario").getByText("Pendiente")).toBeVisible();
    await expect(step("Comparte tu enlace").getByText("Pendiente")).toBeVisible();

    // Descargar el QR cuenta como compartir.
    await page.goto(`${home}/compartir`);
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Descargar QR (SVG)" }).click();
    await download;
    await page.goto(home);
    await expect(step("Comparte tu enlace").getByText("Hecho")).toBeVisible();

    // Guardar el horario cuenta y, con los cuatro pasos hechos, la lista desaparece.
    await page.goto(`${home}/horario`);
    await page.getByRole("button", { name: "Guardar horario" }).click();
    await expect(page.getByRole("status")).toBeVisible();
    await page.goto(home);
    await expect(page.getByRole("heading", { level: 1, name: `Pasos ${stamp}` })).toBeVisible();
    await expect(page.getByRole("region", { name: "Primeros pasos" })).toHaveCount(0);
  });

  test("el propietario puede cerrar la lista y no vuelve a salir", async ({ page }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(page, `cierra-${stamp}@example.com`, `Cierra ${stamp}`);
    const steps = page.getByRole("region", { name: "Primeros pasos" });
    await steps.getByRole("button", { name: "Cerrar la lista" }).click();
    await expect(page).toHaveURL(new RegExp(`/panel/salones/${salonId}$`));
    await expect(steps).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: `Cierra ${stamp}` })).toBeVisible();
    await expect(steps).toHaveCount(0);
  });
});
