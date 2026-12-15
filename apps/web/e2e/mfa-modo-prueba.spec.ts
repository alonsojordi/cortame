import { expect, test } from "@playwright/test";
import { expectNoA11yViolations, openSalonMenu } from "./helpers";
import { ownerWithDeferredMfaGetsFirstBooking } from "./mfa-modo-helpers";

/**
 * MFA de propietarios con el modo prueba encendido (ADR 0010, RNF-01): como en el ADR 0007,
 * se puede aplazar aunque el salón ya tenga citas. Esta web de los e2e tiene
 * CORTAME_TEST_MODE=true y la base de datos local, el modo prueba del seed.
 */
test("modo prueba: la MFA se puede aplazar aunque el salón tenga citas", async ({
  page,
}, testInfo) => {
  const stamp = `${testInfo.project.name}-${Date.now()}`;
  const { salonId } = await ownerWithDeferredMfaGetsFirstBooking(page, stamp);

  // Sigue entrando al panel con el recordatorio.
  await page.goto("/panel");
  await expect(page).toHaveURL(/\/panel$/);
  await expect(page.getByRole("region", { name: "Protege tu cuenta" })).toBeVisible();

  // Y sigue pudiendo guardar cambios en su salón sin MFA: la base de datos también lo deja.
  await page.goto(`/panel/salones/${salonId}`);
  await openSalonMenu(page);
  await page.getByRole("link", { name: "Horario", exact: true }).click();
  const saturday = page.getByRole("group", { name: "Sábado" });
  await saturday.getByRole("button", { name: "Editar" }).click();
  await saturday.getByLabel("Cierra", { exact: true }).selectOption("14:00");
  await page.getByRole("button", { name: "Guardar horario" }).click();
  await expect(page.getByRole("status")).toHaveText("Horario guardado.");

  // La activación sigue ofreciendo "Configurar más tarde".
  await page.goto("/panel/seguridad/activar");
  await expect(page.getByRole("link", { name: "Configurar más tarde" })).toBeVisible();
  await expectNoA11yViolations(page);
});
