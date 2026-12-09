import { expect, test } from "@playwright/test";
import { rest, seedBookableSalon } from "./booking-helpers";
import { createOwnedSalon, expectNoA11yViolations } from "./helpers";

/**
 * «Ocupado hasta…» (ADR 0047): se marca desde el inicio del salón, se enseña la hora con
 * «Quitar» y el tramo queda guardado para el profesional (de ahí lo leen los huecos públicos).
 */
test("se marca «Ocupado hasta» desde el inicio y se quita", async ({ page }, testInfo) => {
  const stamp = `${testInfo.project.name}-${Date.now()}`;
  const salonName = `Barberia Ocupado ${stamp}`;
  const salonId = await createOwnedSalon(page, `ocupado-${stamp}@example.com`, salonName);
  const { staffIds } = await seedBookableSalon({ salonId, name: salonName, staff: ["Toni"] });

  await page.goto(`/panel/salones/${salonId}`);
  const today = page.getByRole("region", { name: /^Hoy/ });
  await today.getByText("Ocupado hasta…").click();
  await expect(today.getByLabel("Hasta las")).not.toHaveValue("");
  await expectNoA11yViolations(page);

  await today.getByRole("button", { name: "Marcar como ocupado" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Marcado como ocupado." })).toBeVisible();
  await expect(today.getByText(/Ocupado hasta las \d{2}:\d{2}/)).toBeVisible();
  await expect(page.locator("main .button-primary")).toHaveCount(1);
  await expectNoA11yViolations(page);

  const rows = await rest<{ kind: string }[]>(
    `time_off?staff_id=eq.${staffIds[0]}&kind=eq.busy&select=kind`,
  );
  expect(rows).toHaveLength(1);

  await today.getByRole("button", { name: "Quitar" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Ya no estás ocupado." })).toBeVisible();
  await expect(today.getByText(/Ocupado hasta las/)).toHaveCount(0);
  const after = await rest<unknown[]>(`time_off?staff_id=eq.${staffIds[0]}&kind=eq.busy&select=id`);
  expect(after).toHaveLength(0);
});
