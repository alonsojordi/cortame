import { expect, test } from "@playwright/test";
import { enrollTotp, expectNoA11yViolations } from "../helpers";
import { ownerWithDeferredMfaGetsFirstBooking } from "../mfa-modo-helpers";

/**
 * MFA de propietarios sin el modo prueba (ADR 0010, RNF-01): se puede aplazar hasta que el
 * salón recibe su primera cita. Desde entonces es obligatoria.
 * Estos tests usan una segunda web sin CORTAME_TEST_MODE (playwright.config.ts). La base de
 * datos local está en modo prueba, así que aquí se prueba la regla de la web. La de la base
 * de datos, con el modo apagado, la prueban los tests pgTAP (supabase/tests/test_mode.test.sql).
 */
test("sin modo prueba: desde la primera cita, la MFA es obligatoria", async ({
  page,
}, testInfo) => {
  const stamp = `${testInfo.project.name}-${Date.now()}`;
  const { salonId, salonName } = await ownerWithDeferredMfaGetsFirstBooking(page, stamp);

  // El panel y las páginas del salón llevan a activarla.
  await page.goto("/panel");
  await expect(page).toHaveURL(/\/panel\/seguridad\/activar$/);
  await page.goto(`/panel/salones/${salonId}`);
  await expect(page).toHaveURL(/\/panel\/seguridad\/activar$/);

  // Sin "Configurar más tarde" y con la explicación.
  await expect(page.getByRole("link", { name: "Configurar más tarde" })).toHaveCount(0);
  await expect(
    page.getByText(
      "Tu salón ya tiene citas con datos de clientes. Para seguir usándolo, activa la verificación en dos pasos.",
    ),
  ).toBeVisible();
  await expectNoA11yViolations(page);

  // Al activarla, vuelve a su salón.
  await enrollTotp(page);
  await expect(page.getByRole("link", { name: salonName })).toBeVisible();
});
