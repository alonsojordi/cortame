import { Temporal } from "@cortame/core";
import { expect, test } from "@playwright/test";
import { rest, rpc, seedBookableSalon } from "./booking-helpers";
import { createOwnedSalon, expectNoA11yViolations } from "./helpers";

/**
 * Aviso de retraso (RF-27): se eligen los minutos y cada cliente que queda hoy tiene su
 * botón de WhatsApp y de SMS con el aviso ya escrito, para enviarlo desde el móvil del salón.
 */
test("avisar de un retraso abre WhatsApp o SMS con el mensaje escrito", async ({
  page,
}, testInfo) => {
  const stamp = `${testInfo.project.name}-${Date.now()}`;
  const salonName = `Barberia Retraso ${stamp}`;
  const salonId = await createOwnedSalon(page, `retraso-${stamp}@example.com`, salonName);
  const { serviceId, staffIds } = await seedBookableSalon({
    salonId,
    name: salonName,
    staff: ["Toni"],
  });

  // La base de datos solo deja reservar en el futuro: se reserva y luego se trae a ahora.
  const now = Temporal.Now.instant();
  const [booked] = await rpc<{ appointment_id: string }[]>("book_appointment", {
    p_salon_id: salonId,
    p_service_id: serviceId,
    p_staff_ids: staffIds,
    p_starts_at: now.add({ hours: 2 }).toString(),
    p_client_name: "Rita Retraso",
    p_client_phone: "+34600998877",
    p_client_email: "rita.retraso@example.com",
  });
  expect(booked).toBeDefined();
  await rest(`appointments?id=eq.${booked?.appointment_id}`, {
    method: "PATCH",
    body: {
      starts_at: now.subtract({ minutes: 5 }).toString(),
      ends_at: now.add({ minutes: 25 }).toString(),
    },
  });

  await page.goto(`/panel/salones/${salonId}`);
  await page.getByRole("link", { name: "Avisar de un retraso" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Avisar de un retraso" })).toBeVisible();
  await expectNoA11yViolations(page);

  await page.getByRole("link", { name: "15 min" }).click();
  await expect(page.getByRole("heading", { name: "1 cliente por avisar" })).toBeVisible();
  await expect(page.getByRole("link", { name: "15 min" })).toHaveAttribute("aria-current", "true");

  const whatsapp = page.getByRole("link", { name: "WhatsApp a Rita Retraso" });
  await expect(whatsapp).toHaveAttribute(
    "href",
    /^https:\/\/wa\.me\/34600998877\?text=Hola%20Rita/,
  );
  await expect(whatsapp).toHaveAttribute("href", /15%20minutos/);
  await expect(page.getByRole("link", { name: "SMS a Rita Retraso" })).toHaveAttribute(
    "href",
    /^sms:\+34600998877\?body=Hola%20Rita/,
  );
  await expectNoA11yViolations(page);
});
