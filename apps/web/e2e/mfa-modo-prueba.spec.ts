import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./helpers";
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

  // Y sigue pudiendo guardar cambios en su salón sin MFA.
  await page.goto(`/panel/salones/${salonId}/servicios`);
  await page.getByRole("button", { name: "Usar plantilla de peluquería" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Plantilla añadida. Revisa los precios y las duraciones.",
  );

  // La activación sigue ofreciendo "Configurar más tarde".
  await page.goto("/panel/seguridad/activar");
  await expect(page.getByRole("link", { name: "Configurar más tarde" })).toBeVisible();
  await expectNoA11yViolations(page);
});
