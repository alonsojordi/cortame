import { Temporal } from "@cortame/core";
import { expect, test } from "@playwright/test";
import { rest, rpc, seedBookableSalon } from "./booking-helpers";
import { createOwnedSalon, expectNoA11yViolations } from "./helpers";

/**
 * Recordar las citas de mañana por WhatsApp a mano (RF-46, ADR 0049): el salón pulsa el botón,
 * se abre WhatsApp con el texto ya escrito y un enlace de gestión nuevo, y la cita queda como
 * «Recordado». En la base de datos solo se guarda el hash del enlace.
 */
test("recordar por WhatsApp abre el chat con el texto escrito y marca la cita como recordada", async ({
  page,
}, testInfo) => {
  const stamp = `${testInfo.project.name}-${Date.now()}`;
  const salonName = `Barberia Recuerdos ${stamp}`;
  const salonId = await createOwnedSalon(page, `recuerdos-${stamp}@example.com`, salonName);
  const { serviceId, staffIds } = await seedBookableSalon({
    salonId,
    name: salonName,
    staff: ["Toni"],
  });

  const tomorrow = Temporal.Now.plainDateISO("Europe/Madrid").add({ days: 1 });
  if (tomorrow.dayOfWeek === 7) {
    // El horario por defecto es de lunes a sábado: se abre también ese domingo.
    await rest("working_hours", {
      method: "POST",
      body: { salon_id: salonId, weekday: 7, starts_at: "09:30", ends_at: "20:00" },
    });
  }
  const [booked] = await rpc<{ appointment_id: string }[]>("book_appointment", {
    p_salon_id: salonId,
    p_service_id: serviceId,
    p_staff_ids: staffIds,
    p_starts_at: tomorrow
      .toPlainDateTime(Temporal.PlainTime.from("10:00"))
      .toZonedDateTime("Europe/Madrid")
      .toInstant()
      .toString(),
    p_client_name: "Marta Soler",
    p_client_phone: "+34600555123",
    p_client_email: "",
  });
  const appointmentId = booked?.appointment_id ?? "";

  await page.goto(`/panel/salones/${salonId}`);
  await expect(
    page.getByRole("heading", { level: 2, name: "Recordar las citas de mañana" }),
  ).toBeVisible();
  await expectNoA11yViolations(page);

  // WhatsApp es un sitio de fuera: se intercepta la visita y se lee la dirección a la que va.
  let whatsappUrl = "";
  await page.route("https://wa.me/**", async (route) => {
    whatsappUrl = route.request().url();
    await route.fulfill({ contentType: "text/html", body: "<title>WhatsApp</title>" });
  });
  await page.getByRole("button", { name: "Recordar por WhatsApp a Marta Soler" }).click();
  await expect.poll(() => whatsappUrl).toContain("https://wa.me/34600555123?text=");
  // La visita a WhatsApp termina de cargarse antes de volver al panel: si no, el `goto` de
  // abajo choca con esa navegación y falla de vez en cuando («interrupted by another navigation»).
  await page.waitForURL("https://wa.me/**");

  const text = new URL(whatsappUrl).searchParams.get("text") ?? "";
  expect(text).toContain(salonName);
  expect(text).toContain("Marta Soler");
  expect(text).toContain("10:00");
  expect(text).toContain("Toni");
  const token = /\/cita\/([A-Za-z0-9_-]{43})$/.exec(text)?.[1] ?? "";
  expect(token).not.toBe("");

  // En la base de datos solo está el hash del enlace, nunca el enlace.
  const [row] = await rest<{ reminded_at: string | null; manage_token_hash: string | null }[]>(
    `appointments?id=eq.${appointmentId}&select=reminded_at,manage_token_hash`,
  );
  expect(row?.reminded_at).not.toBeNull();
  expect(row?.manage_token_hash).toMatch(/^[0-9a-f]{64}$/);
  expect(row?.manage_token_hash).not.toBe(token);

  // Al volver al panel, la cita sale como «Recordado» y ya no se ofrece el botón.
  await page.goto(`/panel/salones/${salonId}`);
  await expect(page.getByTestId("reminded")).toHaveText("Recordado");
  await expect(page.getByRole("button", { name: /Recordar por WhatsApp/ })).toHaveCount(0);
  await expectNoA11yViolations(page);
});
