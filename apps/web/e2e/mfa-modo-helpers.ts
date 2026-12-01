import { Temporal } from "@cortame/core";
import { expect, type Page } from "@playwright/test";
import { rpc, seedBookableSalon } from "./booking-helpers";
import { adminMagicLink } from "./helpers";

/**
 * Para los tests de la MFA en los dos modos (ADR 0010): un propietario nuevo crea su salón,
 * aplaza la MFA (aún no hay citas) y después le llega su primera reserva online.
 * Se usa la web del proyecto de Playwright (baseURL): con o sin modo prueba.
 */
export async function ownerWithDeferredMfaGetsFirstBooking(
  page: Page,
  stamp: string,
): Promise<{ salonId: string; salonName: string }> {
  const email = `mfa-modo-${stamp}@example.com`;
  const salonName = `Salón Modo ${stamp}`;

  // El enlace se abre en la web que se prueba. Vuelve al panel de SITE_URL, pero la cookie
  // de sesión vale para las dos webs: las cookies no distinguen puertos.
  await page.goto(await adminMagicLink(email));
  await expect(page).toHaveURL(/\/panel$/);

  await page.goto("/panel/salon/nuevo");
  await page.getByLabel("Nombre del salón").fill(salonName);
  await page.getByLabel("He leído y acepto el contrato de encargo del tratamiento").check();
  await page.getByRole("button", { name: "Crear salón" }).click();
  await expect(page).toHaveURL(/\/panel\/seguridad\/activar\?creado=1$/);

  // Sin citas, se puede aplazar en los dos modos.
  await page.getByRole("link", { name: "Configurar más tarde" }).click();
  await expect(page).toHaveURL(/\/panel$/);
  await page.goto("/panel");
  await page.getByRole("link", { name: salonName }).click();
  await expect(page.getByRole("heading", { level: 1, name: salonName })).toBeVisible();
  const salonId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  expect(salonId).toMatch(/^[0-9a-f-]{36}$/);

  // Primera reserva online, el próximo día laborable a las 10:00 (hora del salón).
  const { serviceId, staffIds } = await seedBookableSalon({
    salonId,
    name: salonName,
    staff: ["Toni"],
  });
  let day = Temporal.Now.plainDateISO("Europe/Madrid").add({ days: 2 });
  while (day.dayOfWeek === 7) day = day.add({ days: 1 });
  const startsAt = day
    .toPlainDateTime(Temporal.PlainTime.from("10:00"))
    .toZonedDateTime("Europe/Madrid")
    .toInstant()
    .toString();
  await rpc("book_appointment", {
    p_salon_id: salonId,
    p_service_id: serviceId,
    p_staff_ids: staffIds,
    p_starts_at: startsAt,
    p_client_name: "Clienta Modo",
    p_client_phone: "+34600330044",
    p_client_email: "clienta.modo@example.com",
  });
  return { salonId, salonName };
}
