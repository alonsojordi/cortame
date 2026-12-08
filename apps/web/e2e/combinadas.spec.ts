import { Temporal } from "@cortame/core";
import { expect, test } from "@playwright/test";
import { clientPage, fillDetails, randomIp, rest, rpc, seedBookableSalon } from "./booking-helpers";
import { createOwnedSalon, expectNoA11yViolations } from "./helpers";

/**
 * Servicios combinados en una sola reserva (RF-15). Un corte y un tinte con el mismo
 * profesional: el corte se hace mientras el tinte está en exposición y el cliente nunca recibe
 * dos fases activas a la vez.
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

test.describe("reserva de varios servicios (RF-15)", () => {
  test("elige corte y tinte, ve el total y reserva en una hora real", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Peluqueria Combinadas ${stamp}`;
    const salonId = await createOwnedSalon(page, `combinadas-${stamp}@example.com`, salonName);
    const {
      slug,
      serviceId: cutId,
      staffIds,
    } = await seedBookableSalon({ salonId, name: salonName, staff: ["Toni"] });
    const toni = staffIds[0] ?? "";

    // Tinte: 15 min de aplicación, 45 de exposición y 30 de acabado, sin limpieza.
    const [tint] = await rest<{ id: string }[]>("services", {
      method: "POST",
      body: { salon_id: salonId, name: "Tinte", price_cents: 4500, buffer_minutes: 0 },
    });
    const tintId = tint?.id ?? "";
    const phase = (position: number, kind: string, minutes: number) => ({
      salon_id: salonId,
      service_id: tintId,
      position,
      kind,
      duration_minutes: minutes,
    });
    await rest("service_phases", {
      method: "POST",
      body: [phase(1, "active", 15), phase(2, "processing", 45), phase(3, "active", 30)],
    });
    await rest("staff_services", {
      method: "POST",
      body: { staff_id: toni, service_id: tintId, salon_id: salonId },
    });

    // Otra persona tiene un corte de 9:30 a 10:05 con Toni: el combinado no puede empezar a
    // las 9:30 ni a las 10:00 (su tinte lo pisaría) y sí a las 10:15.
    const day = openDay();
    await rpc("book_appointment", {
      p_salon_id: salonId,
      p_service_id: cutId,
      p_staff_ids: [toni],
      p_starts_at: at(day, "09:30"),
      p_client_name: "Eva Corte",
      p_client_phone: "+34600555222",
      p_client_email: "eva-corte@example.com",
      p_locale: "es",
      p_manage_token_hash: null,
    });

    const client = await clientPage(browser, page, randomIp());
    await client.goto(`/s/${slug}`);
    await client.getByRole("link", { name: "Reservar más de un servicio" }).click();
    await expect(
      client.getByRole("heading", { level: 1, name: "Elige los servicios" }),
    ).toBeVisible();
    await expectNoA11yViolations(client);

    // Con un solo servicio marcado no se avanza.
    await client.getByLabel(/^Corte/).check();
    await client.getByRole("button", { name: "Continuar" }).click();
    await expect(client.getByText("Elige al menos dos servicios.")).toBeVisible();
    await expectNoA11yViolations(client);

    await client.getByLabel(/^Tinte/).check();
    await client.getByRole("button", { name: "Continuar" }).click();
    await expect(client.getByRole("heading", { level: 1, name: "Elige día y hora" })).toBeVisible();
    await expect(client.getByText("Corte + Tinte")).toBeVisible();
    await expect(client.getByText("120 min")).toBeVisible();
    await expect(client.getByText(/63\s*€/)).toBeVisible();
    await expectNoA11yViolations(client);

    await client
      .getByRole("navigation", { name: "Con" })
      .getByRole("link", { name: /^Toni/ })
      .click();
    await expect(client.getByRole("heading", { level: 1, name: "Elige día y hora" })).toBeVisible();
    await client.goto(`${client.url()}&dia=${day.toString()}`);
    const times = client.locator(".times a");
    await expect(times.filter({ hasText: /^10:15$/ })).toHaveCount(1);
    await expect(times.filter({ hasText: /^09:30$/ })).toHaveCount(0);
    await expect(times.filter({ hasText: /^10:00$/ })).toHaveCount(0);
    // Todo el conjunto dura 90 minutos (no 125): a las 18:30 acaba a las 20:00, a las 18:45 no cabe.
    await expect(times.filter({ hasText: /^18:30$/ })).toHaveCount(1);
    await expect(times.filter({ hasText: /^18:45$/ })).toHaveCount(0);
    await expectNoA11yViolations(client);

    await times.filter({ hasText: /^10:15$/ }).click();
    await expect(client.getByRole("heading", { level: 1, name: "Tus datos" })).toBeVisible();
    await expect(client.getByText("120 min")).toBeVisible();
    await expectNoA11yViolations(client);
    await fillDetails(client, "Luis Combinada", "600 55 53 33");
    await client.getByRole("button", { name: "Reservar a las 10:15" }).click();

    await expect(client.getByRole("heading", { level: 1, name: "Reservado" })).toBeVisible();
    // En la cita se ven en el orden en que se hacen: primero el tinte.
    await expect(client.getByText("Tinte + Corte")).toBeVisible();
    // Una cita con varios servicios no se cambia de hora desde el enlace: se cancela o se llama.
    await expect(client.getByRole("link", { name: "Cambiar día u hora" })).toHaveCount(0);
    await expect(client.getByTestId("combo-hint")).toBeVisible();
    await expect(client.getByRole("link", { name: "Cancelar la cita" })).toBeVisible();
    await expectNoA11yViolations(client);
    await client.context().close();

    // En la base de datos: dos servicios, el tinte primero y el corte dentro de su exposición.
    const [appointment] = await rest<{ id: string; starts_at: string; ends_at: string }[]>(
      `appointments?salon_id=eq.${salonId}&contact_name=eq.Luis Combinada&select=id,starts_at,ends_at`,
    );
    const appointmentId = appointment?.id ?? "";
    expect(Temporal.Instant.from(appointment?.starts_at ?? "").toString()).toBe(at(day, "10:15"));
    expect(Temporal.Instant.from(appointment?.ends_at ?? "").toString()).toBe(at(day, "11:45"));
    const items = await rest<{ position: number; service_name: string }[]>(
      `appointment_items?appointment_id=eq.${appointmentId}&select=position,service_name&order=position`,
    );
    expect(items.map((i) => i.service_name)).toEqual(["Tinte", "Corte"]);
    const segments = await rest<{ kind: string }[]>(
      `appointment_segments?appointment_id=eq.${appointmentId}&select=kind`,
    );
    expect(segments.map((s) => s.kind).sort()).toEqual([
      "active",
      "active",
      "active",
      "processing",
    ]);

    // El salón ve la cita completa en la agenda y tampoco puede moverla.
    await page.goto(`/panel/salones/${salonId}/agenda/cita/${appointmentId}`);
    await expect(page.getByText("Tinte + Corte")).toBeVisible();
    await expect(page.getByTestId("combo-hint")).toBeVisible();
    await expect(page.getByRole("link", { name: "Cambiar día u hora" })).toHaveCount(0);
    await expectNoA11yViolations(page);
  });

  test("con varios servicios, «Reservar lo antes posible» espera a que se marque uno", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Peluqueria Marcar ${stamp}`;
    const salonId = await createOwnedSalon(page, `marcar-${stamp}@example.com`, salonName);
    const { slug, staffIds } = await seedBookableSalon({
      salonId,
      name: salonName,
      staff: ["Toni"],
    });
    const [barba] = await rest<{ id: string }[]>("services", {
      method: "POST",
      body: { salon_id: salonId, name: "Barba", price_cents: 1200, buffer_minutes: 0 },
    });
    await rest("service_phases", {
      method: "POST",
      body: {
        salon_id: salonId,
        service_id: barba?.id,
        position: 1,
        kind: "active",
        duration_minutes: 20,
      },
    });
    await rest("staff_services", {
      method: "POST",
      body: { staff_id: staffIds[0], service_id: barba?.id, salon_id: salonId },
    });

    const client = await clientPage(browser, page, randomIp());
    await client.goto(`/s/${slug}`);
    // Sin servicio marcado: el botón está desactivado y lo dice
    const disabled = client.getByRole("button", { name: "Elige un servicio" });
    await expect(disabled).toBeDisabled();
    await expect(client.getByRole("link", { name: "Reservar lo antes posible" })).toHaveCount(0);
    await expectNoA11yViolations(client);

    // Al marcar uno, queda señalado y se puede reservar
    await client.getByRole("link", { name: /^Barba/ }).click();
    await expect(client.getByRole("link", { name: /^Barba/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(client.getByRole("link", { name: /^Corte/ })).not.toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(client.getByRole("button", { name: "Elige un servicio" })).toHaveCount(0);
    await expectNoA11yViolations(client);
    await client.getByRole("link", { name: "Reservar lo antes posible" }).click();
    await expect(client.getByRole("heading", { level: 1, name: "Tus datos" })).toBeVisible();
    await expect(client.locator(".booking-summary").getByText("Barba")).toBeVisible();
  });
});
