import { Temporal } from "@cortame/core";
import { expect, test } from "@playwright/test";
import { rest, rpc, seedBookableSalon } from "./booking-helpers";
import { createOwnedSalon, expectNoA11yViolations } from "./helpers";

/**
 * "Hoy" en el inicio del salón (propuesta C2, RF-26): la cita de ahora en grande con los
 * botones de ha llegado / no ha venido, las cifras del día y el atajo para apuntar una cita.
 */
test("el inicio del salón enseña la cita de ahora y las cifras de hoy", async ({
  page,
}, testInfo) => {
  const stamp = `${testInfo.project.name}-${Date.now()}`;
  const salonName = `Barberia Hoy ${stamp}`;
  const salonId = await createOwnedSalon(page, `hoy-${stamp}@example.com`, salonName);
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
    p_client_name: "Ana Ahora",
    p_client_phone: "+34600998877",
    p_client_email: "ana.ahora@example.com",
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
  const today = page.getByRole("region", { name: /^Hoy, / });
  await expect(today).toBeVisible();
  const current = today.getByRole("article", { name: "Cita de ahora" });
  await expect(current).toContainText("Ahora · con Toni");
  await expect(current).toContainText("Ana Ahora");
  await expect(current.getByRole("link", { name: "Llamar a Ana Ahora" })).toHaveAttribute(
    "href",
    "tel:+34600998877",
  );
  await expect(today.getByRole("definition").first()).toHaveText("1");
  await expectNoA11yViolations(page);

  // Modo silla (RF-26): ha llegado, deshacer y no ha venido, con un toque cada uno.
  await current.getByRole("button", { name: "Ha llegado" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Apuntado: ha llegado." })).toBeVisible();
  await expect(current).toContainText(/Ha llegado a las \d{2}:\d{2}/);
  await expectNoA11yViolations(page);
  await current.getByRole("button", { name: "Deshacer" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Deshecho. La cita vuelve a estar confirmada." }),
  ).toBeVisible();
  await current.getByRole("button", { name: "No ha venido" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Apuntado: no ha venido." }),
  ).toBeVisible();
  await expect(today.getByRole("article", { name: "Cita de ahora" })).toHaveCount(0);

  await today.getByRole("link", { name: "Nueva cita" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Nueva cita" })).toBeVisible();
});

test("si hoy no queda nada, el inicio enseña la próxima cita y solo hay un botón principal", async ({
  page,
}, testInfo) => {
  const stamp = `${testInfo.project.name}-${Date.now()}`;
  const salonName = `Barberia Proxima ${stamp}`;
  const salonId = await createOwnedSalon(page, `proxima-${stamp}@example.com`, salonName);
  const { serviceId, staffIds } = await seedBookableSalon({
    salonId,
    name: salonName,
    staff: ["Toni"],
  });
  const tz = "Europe/Madrid";
  let day = Temporal.Now.plainDateISO(tz).add({ days: 2 });
  while (day.dayOfWeek === 7) day = day.add({ days: 1 });
  await rpc("book_appointment", {
    p_salon_id: salonId,
    p_service_id: serviceId,
    p_staff_ids: [staffIds[0]],
    p_starts_at: day
      .toPlainDateTime(Temporal.PlainTime.from("11:00"))
      .toZonedDateTime(tz)
      .toInstant()
      .toString(),
    p_client_name: "Lola Proxima",
    p_client_phone: "+34600330044",
    p_client_email: "lola.proxima@example.com",
  });

  await page.goto(`/panel/salones/${salonId}`);
  const today = page.getByRole("region", { name: /^Hoy/ });
  await expect(today.getByText("No quedan citas hoy.")).toBeVisible();
  const next = today.getByRole("article", { name: "Siguiente cita" });
  await expect(next.getByText(/Próxima cita ·/)).toBeVisible();
  await expect(next.getByText("11:00")).toBeVisible();
  await expect(next.getByRole("link", { name: "Lola Proxima" })).toBeVisible();

  // Una sola acción principal en el inicio: «Nueva cita».
  await expect(page.locator("main .button-primary")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Nueva cita" })).toHaveClass(/button-primary/);
  await expectNoA11yViolations(page);
});
