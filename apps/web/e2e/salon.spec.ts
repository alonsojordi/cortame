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

test.describe("primeros pasos de un salón nuevo", () => {
  test("un salón sin servicios ni equipo muestra tres pasos y una acción; al completarlos desaparece", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(page, `pasos-${stamp}@example.com`, `Pasos ${stamp}`);

    const steps = page.getByRole("region", { name: "Primeros pasos" });
    await expect(steps).toBeVisible();
    await expect(steps.getByRole("listitem")).toHaveCount(3);
    await expectNoA11yViolations(page);

    // Una sola acción grande: el primer paso pendiente.
    await expect(steps.getByRole("link")).toHaveCount(1);
    await steps.getByRole("link", { name: "Añadir mis servicios" }).click();
    await expect(page).toHaveURL(new RegExp(`/panel/salones/${salonId}/servicios/nuevo$`));

    // Con servicios y equipo, la tarjeta ya no sale.
    await seedBookableSalon({ salonId, name: `Pasos ${stamp}`, staff: ["Toni"] });
    await page.goto(`/panel/salones/${salonId}`);
    await expect(page.getByRole("heading", { level: 1, name: `Pasos ${stamp}` })).toBeVisible();
    await expect(page.getByRole("region", { name: "Primeros pasos" })).toHaveCount(0);
  });
});
