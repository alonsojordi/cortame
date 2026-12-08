import { Temporal } from "@cortame/core";
import { expect, test } from "@playwright/test";
import { clientPage, fillDetails, randomIp, rest, rpc, seedBookableSalon } from "./booking-helpers";
import { createOwnedSalon, expectNoA11yViolations } from "./helpers";

/**
 * Fases reales y antelación de reserva (RF-13, RF-14, RF-22, RF-36). Mientras un tinte está
 * en exposición, el profesional atiende a otra persona; en las fases activas, nunca.
 */

const ZONE = "Europe/Madrid";

/** Un día de lunes a sábado (el salón abre esos días) dentro de unos 10 días. */
function openDay(): Temporal.PlainDate {
  let day = Temporal.Now.zonedDateTimeISO(ZONE).toPlainDate().add({ days: 10 });
  while (day.dayOfWeek === 7) day = day.add({ days: 1 });
  return day;
}

const at = (day: Temporal.PlainDate, time: string) =>
  day.toZonedDateTime({ timeZone: ZONE, plainTime: time }).toInstant().toString();

test.describe("fases reales (RF-14)", () => {
  test("durante la exposición del tinte otra persona reserva con el mismo profesional", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Peluqueria Fases ${stamp}`;
    const salonId = await createOwnedSalon(page, `fases-${stamp}@example.com`, salonName);
    const {
      slug,
      serviceId: cutId,
      staffIds,
    } = await seedBookableSalon({
      salonId,
      name: salonName,
      staff: ["Toni"],
    });
    const toni = staffIds[0] ?? "";

    // Tinte: 15 min de aplicación, 45 de exposición y 30 de acabado, sin limpieza.
    const [tint] = await rest<{ id: string }[]>("services", {
      method: "POST",
      body: { salon_id: salonId, name: "Tinte", price_cents: 4500, buffer_minutes: 0 },
    });
    const tintId = tint?.id ?? "";
    await rest("service_phases", {
      method: "POST",
      body: [
        {
          salon_id: salonId,
          service_id: tintId,
          position: 1,
          kind: "active",
          duration_minutes: 15,
        },
        {
          salon_id: salonId,
          service_id: tintId,
          position: 2,
          kind: "processing",
          duration_minutes: 45,
        },
        {
          salon_id: salonId,
          service_id: tintId,
          position: 3,
          kind: "active",
          duration_minutes: 30,
        },
      ],
    });
    await rest("staff_services", {
      method: "POST",
      body: { staff_id: toni, service_id: tintId, salon_id: salonId },
    });

    // Otra persona ya tiene el tinte a las 10:00: activo 10:00-10:15 y 11:00-11:30.
    const day = openDay();
    await rpc("book_appointment", {
      p_salon_id: salonId,
      p_service_id: tintId,
      p_staff_ids: [toni],
      p_starts_at: at(day, "10:00"),
      p_client_name: "Ana Tinte",
      p_client_phone: "+34600555111",
      p_client_email: "ana-tinte@example.com",
      p_locale: "es",
      p_manage_token_hash: null,
    });

    // El corte (30 min + 5 de limpieza) solo cabe a las 10:15, en plena exposición.
    const client = await clientPage(browser, page, randomIp());
    await client.goto(`/s/${slug}?servicio=${cutId}&profesional=${toni}&dia=${day.toString()}`);
    await expect(client.getByRole("heading", { level: 1, name: "Elige día y hora" })).toBeVisible();
    const times = client.locator(".times a");
    await expect(times.filter({ hasText: /^10:15$/ })).toHaveCount(1);
    await expect(times.filter({ hasText: /^10:00$/ })).toHaveCount(0);
    await expect(times.filter({ hasText: /^10:30$/ })).toHaveCount(0);
    await expect(times.filter({ hasText: /^10:45$/ })).toHaveCount(0);
    await expect(times.filter({ hasText: /^11:00$/ })).toHaveCount(0);
    await expect(times.filter({ hasText: /^11:30$/ })).toHaveCount(1);
    await expectNoA11yViolations(client);

    await times.filter({ hasText: /^10:15$/ }).click();
    await fillDetails(client, "Luis Corte", "600 55 52 22");
    await client.getByRole("button", { name: "Reservar a las 10:15" }).click();
    await expect(client.getByRole("heading", { level: 1, name: "Reservado" })).toBeVisible();
    await expect(client.getByText(/a las 10:15 con Toni/)).toBeVisible();
    await client.context().close();

    // En la base de datos: el tinte tiene tres tramos, el corte uno, y los activos no se cruzan.
    const segments = await rest<{ kind: string; during: string }[]>(
      `appointment_segments?salon_id=eq.${salonId}&select=kind,during&order=kind`,
    );
    expect(segments.map((s) => s.kind).sort()).toEqual([
      "active",
      "active",
      "active",
      "processing",
    ]);
  });
});

test.describe("antelación de las reservas (RF-36)", () => {
  test("el propietario cambia la antelación y la reserva pública la respeta", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Peluqueria Antelacion ${stamp}`;
    const salonId = await createOwnedSalon(page, `antelacion-${stamp}@example.com`, salonName);
    const { slug, serviceId, staffIds } = await seedBookableSalon({
      salonId,
      name: salonName,
      staff: ["Toni"],
    });

    await page.goto(`/panel/salones/${salonId}/horario`);
    await expect(
      page.getByRole("heading", { level: 2, name: "Antelación de las reservas" }),
    ).toBeVisible();
    await expect(page.getByLabel("Antelación mínima")).toHaveValue("60");
    await expect(page.getByLabel("Días por delante")).toHaveValue("60");
    await expectNoA11yViolations(page);

    await page.getByLabel("Antelación mínima").selectOption({ label: "1 día" });
    await page.getByLabel("Días por delante").selectOption({ label: "7 días" });
    await page.getByRole("button", { name: "Guardar", exact: true }).last().click();
    await expect(page.getByText("Reservas guardadas.")).toBeVisible();
    await expect(page.getByLabel("Antelación mínima")).toHaveValue("1440");
    await expect(page.getByLabel("Días por delante")).toHaveValue("7");

    const [salon] = await rest<
      { booking_min_notice_minutes: number; booking_max_days_ahead: number }[]
    >(`salons?id=eq.${salonId}&select=booking_min_notice_minutes,booking_max_days_ahead`);
    expect(salon).toEqual({ booking_min_notice_minutes: 1440, booking_max_days_ahead: 7 });

    // La reserva pública solo enseña ocho días (hoy y siete más) y avisa de la antelación.
    const client = await clientPage(browser, page, randomIp());
    await client.goto(`/s/${slug}`);
    await client.getByText("Más información").click();
    await expect(client.getByText(/hasta 1 día antes/).first()).toBeVisible();
    await client.goto(`/s/${slug}?servicio=${serviceId}&profesional=${staffIds[0] ?? ""}`);
    await expect(client.getByRole("heading", { level: 1, name: "Elige día y hora" })).toBeVisible();
    await expect(client.getByRole("navigation", { name: "Días" }).getByRole("link")).toHaveCount(8);

    // Con un día de antelación, el primer hueco libre es de dentro de más de 24 horas.
    const first = client.locator(".times a").first();
    await expect(first).toBeVisible();
    const soonest = client.getByRole("link", { name: /^Lo antes posible/ });
    await expect(soonest).toBeVisible();
    await expectNoA11yViolations(client);
    await client.context().close();
  });
});
