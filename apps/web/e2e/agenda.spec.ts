import { Temporal, weekStart } from "@cortame/core";
import { expect, test } from "@playwright/test";
import { rpc, seedBookableSalon } from "./booking-helpers";
import { chooseDarkMode, createOwnedSalon, expectNoA11yViolations } from "./helpers";

/**
 * Agenda del salón (RF-20): día con una columna por profesional, filtro por profesional,
 * semana y ficha de la cita. Las citas se crean con book_appointment del Supabase local.
 */

const TZ = "Europe/Madrid";

/** El próximo día laborable (lunes a sábado) a partir de pasado mañana. */
function nextWorkingDay(): Temporal.PlainDate {
  let day = Temporal.Now.plainDateISO(TZ).add({ days: 2 });
  while (day.dayOfWeek === 7) day = day.add({ days: 1 });
  return day;
}

function at(day: Temporal.PlainDate, time: string): string {
  return day
    .toPlainDateTime(Temporal.PlainTime.from(time))
    .toZonedDateTime(TZ)
    .toInstant()
    .toString();
}

test.describe("agenda del salón (RF-20)", () => {
  test("el propietario ve el día por profesional, la semana y la ficha", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Agenda ${stamp}`;
    const salonId = await createOwnedSalon(page, `agenda-${stamp}@example.com`, salonName);
    const { serviceId, staffIds } = await seedBookableSalon({
      salonId,
      name: salonName,
      staff: ["Toni", "Marta"],
    });
    const [toni, marta] = staffIds;
    const day = nextWorkingDay();
    const book = (staff: string | undefined, time: string, name: string, phone: string) =>
      rpc("book_appointment", {
        p_salon_id: salonId,
        p_service_id: serviceId,
        p_staff_ids: [staff],
        p_starts_at: at(day, time),
        p_client_name: name,
        p_client_phone: phone,
        p_client_email: `${phone.slice(1)}@example.com`,
      });
    await book(toni, "10:00", "Ana López", "+34600112233");
    await book(marta, "11:30", "Berta Ruiz", "+34600445566");

    // Desde la ficha del salón
    await page.goto(`/panel/salones/${salonId}`);
    await page.getByRole("link", { name: "Agenda", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Agenda" })).toBeVisible();

    // El día de las citas, con todos los profesionales
    await page.goto(`/panel/salones/${salonId}/agenda?dia=${day.toString()}&profesional=todos`);
    await expect(page.getByRole("heading", { level: 3, name: "Toni" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 3, name: "Marta" })).toBeVisible();
    await expect(page.getByText("2 citas")).toBeVisible();
    // Los controles del día son tres botones cortos; «Ver la semana» es un enlace aparte.
    await expect(page.getByRole("link", { name: "Anterior", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Hoy", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Siguiente", exact: true })).toBeVisible();
    await expect(
      page.locator(".agenda-switch").getByRole("link", { name: "Ver la semana" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /10:00 Ana López/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /11:30 Berta Ruiz/ })).toBeVisible();
    await expectNoA11yViolations(page);

    // Solo Toni
    await page.getByRole("link", { name: "Toni", exact: true }).click();
    await expect(page.getByRole("link", { name: /Ana López/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Berta Ruiz/ })).toHaveCount(0);
    await expect(page.getByText("1 cita", { exact: true })).toBeVisible();

    // Día siguiente y vuelta
    await page.getByRole("link", { name: "Siguiente", exact: true }).click();
    await expect(page.getByRole("link", { name: /Ana López/ })).toHaveCount(0);
    await page.getByRole("link", { name: "Anterior", exact: true }).click();
    await expect(page.getByRole("link", { name: /Ana López/ })).toBeVisible();

    // Semana
    await page.getByRole("link", { name: "Ver la semana" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Agenda de la semana" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Ana López" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Berta Ruiz" })).toHaveCount(0);
    await expectNoA11yViolations(page);
    await page.getByRole("link", { name: "Todos", exact: true }).click();
    await expect(page.getByRole("link", { name: "Berta Ruiz" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Con Marta/ })).toBeVisible();

    // Ficha de la cita
    await page.getByRole("link", { name: "Ana López" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Ana López" })).toBeVisible();
    await expect(page.getByText("Confirmada")).toBeVisible();
    await expect(page.getByText("Reserva online")).toBeVisible();
    await expect(page.getByRole("link", { name: "Llamar a Ana López" })).toHaveAttribute(
      "href",
      "tel:+34600112233",
    );
    await expectNoA11yViolations(page);
    await page.getByRole("link", { name: "Volver a la agenda" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Agenda" })).toBeVisible();
  });

  test("el calendario pone una columna por profesional, con cabecera y horas fijas", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Calendario ${stamp}`;
    const salonId = await createOwnedSalon(page, `calendario-${stamp}@example.com`, salonName);
    const { serviceId, staffIds } = await seedBookableSalon({
      salonId,
      name: salonName,
      staff: ["Toni", "Marta", "Sergio"],
    });
    const day = nextWorkingDay();
    const book = (staff: string | undefined, time: string, name: string, phone: string) =>
      rpc("book_appointment", {
        p_salon_id: salonId,
        p_service_id: serviceId,
        p_staff_ids: [staff],
        p_starts_at: at(day, time),
        p_client_name: name,
        p_client_phone: phone,
        p_client_email: `${phone.slice(1)}@example.com`,
      });
    await book(staffIds[0], "10:00", "Ana López", "+34600112233");
    await book(staffIds[1], "11:30", "Berta Ruiz", "+34600445566");

    await page.goto(`/panel/salones/${salonId}/agenda?dia=${day.toString()}&profesional=todos`);
    const region = page.getByRole("region", { name: "Calendario de citas" });
    await expect(region).toBeVisible();
    await expectNoA11yViolations(page);

    // Cada profesional tiene su columna y la cita cae en su hora: la de las 11:30 va más abajo.
    const toni = await page.getByRole("heading", { level: 3, name: "Toni" }).boundingBox();
    const marta = await page.getByRole("heading", { level: 3, name: "Marta" }).boundingBox();
    const ana = await page.getByRole("link", { name: /10:00 Ana López/ }).boundingBox();
    const berta = await page.getByRole("link", { name: /11:30 Berta Ruiz/ }).boundingBox();
    expect(toni && marta && ana && berta).toBeTruthy();
    if (!toni || !marta || !ana || !berta) return;
    expect(marta.x).toBeGreaterThan(toni.x + toni.width - 2);
    expect(ana.x).toBeGreaterThanOrEqual(toni.x - 1);
    expect(ana.x + ana.width).toBeLessThanOrEqual(toni.x + toni.width + 1);
    expect(berta.x).toBeGreaterThanOrEqual(marta.x - 1);
    expect(berta.y).toBeGreaterThan(ana.y);
    // Una cita de 30 minutos mide lo mismo que dos filas de 15 minutos.
    expect(Math.abs(ana.height - berta.height)).toBeLessThan(2);

    // En el móvil caben dos columnas y la tercera asoma por el borde (se llega deslizando).
    const box = await region.boundingBox();
    const sergio = page.getByRole("heading", { level: 3, name: "Sergio" });
    if (testInfo.project.name === "movil" && box) {
      const hidden = await sergio.boundingBox();
      expect(hidden?.x ?? 0).toBeGreaterThan(box.x + box.width * 0.7);
      expect(hidden?.x ?? 0).toBeLessThan(box.x + box.width - 20);
    }

    // Al desplazar, la cabecera y la columna de horas siguen a la vista.
    await region.evaluate((el) => {
      el.scrollTo({ left: el.scrollWidth, top: 400 });
    });
    const after = await region.boundingBox();
    const sergioAfter = await sergio.boundingBox();
    const hour = await page.locator(".agenda-hour").first().boundingBox();
    expect(after && sergioAfter && hour).toBeTruthy();
    if (!after || !sergioAfter || !hour) return;
    expect(Math.abs(sergioAfter.y - after.y)).toBeLessThan(3);
    expect(sergioAfter.x).toBeGreaterThanOrEqual(after.x);
    expect(sergioAfter.x + sergioAfter.width).toBeLessThanOrEqual(after.x + after.width + 1);
    expect(Math.abs(hour.x - after.x)).toBeLessThan(3);

    // Se vuelve al principio: el hueco de Toni no puede quedar bajo la columna de horas.
    await region.evaluate((el) => {
      el.scrollTo({ left: 0, top: 150 });
    });
    // Tocar un hueco libre abre «Nueva cita» con el profesional y la hora ya puestos.
    const noon = encodeURIComponent(at(day, "12:00"));
    await page.locator(`a.agenda-slot[href*="hora=${noon}"]`).first().click({ force: true });
    await expect(page.getByRole("heading", { level: 1, name: "Nueva cita" })).toBeVisible();
    await expect(page).toHaveURL(/profesional=/);
    await page.getByRole("link", { name: /Corte/ }).click();
    await expect(page.getByRole("button", { name: /Apuntar la cita a las 12:00/ })).toBeVisible();

    // La semana usa el mismo calendario en pantalla ancha: una columna por día.
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(
      `/panel/salones/${salonId}/agenda/semana?dia=${day.toString()}&profesional=todos`,
    );
    await expect(region.getByRole("heading", { level: 3 })).toHaveCount(7);
    await expect(page.getByRole("link", { name: /Ana López/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Con Marta/ })).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test("la semana es una lista por día en el móvil y una rejilla en escritorio (RF-20)", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Semana ${stamp}`;
    const salonId = await createOwnedSalon(page, `semana-${stamp}@example.com`, salonName);
    const { serviceId, staffIds } = await seedBookableSalon({
      salonId,
      name: salonName,
      staff: ["Toni", "Marta"],
    });
    const [toni, marta] = staffIds;
    const day = nextWorkingDay();
    // Dos citas a la vez en la misma hora: en la rejilla se encogerían.
    for (const [staff, name, phone] of [
      [toni, "Ana López", "+34600112233"],
      [marta, "Berta Ruiz", "+34600445566"],
    ] as const) {
      await rpc("book_appointment", {
        p_salon_id: salonId,
        p_service_id: serviceId,
        p_staff_ids: [staff],
        p_starts_at: at(day, "13:00"),
        p_client_name: name,
        p_client_phone: phone,
        p_client_email: `${phone.slice(1)}@example.com`,
      });
    }
    const url = `/panel/salones/${salonId}/agenda/semana?dia=${day.toString()}&profesional=todos`;

    // Móvil: un día debajo de otro, con la hora entera y el nombre completo
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto(url);
    await expect(page.getByRole("region", { name: "Calendario" })).toBeHidden();
    const list = page.locator(".week-list-only");
    // Los días anteriores al abierto van plegados en «Días anteriores»
    const earlier = list.locator("summary");
    if (await earlier.count()) await earlier.click();
    await expect(list.getByRole("heading", { level: 2 })).toHaveCount(7);
    const ana = list.getByRole("link", { name: /Ana López/ });
    await expect(ana).toContainText("13:00");
    await expect(ana).toContainText("Con Toni");
    const box = await ana.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    await expect(list.getByRole("link", { name: /Berta Ruiz/ })).toContainText("Con Marta");
    // Nada se sale de la pantalla hacia los lados
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      375,
    );
    await expectNoA11yViolations(page);
    await ana.click();
    await expect(page.getByRole("heading", { level: 1, name: "Ana López" })).toBeVisible();

    // Escritorio: la rejilla de siempre
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(url);
    await expect(page.locator(".week-list-only")).toBeHidden();
    await expect(page.getByRole("region", { name: "Calendario" })).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test("las citas de la agenda llevan el color y el nombre de su profesional", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Colores ${stamp}`;
    const salonId = await createOwnedSalon(page, `colores-${stamp}@example.com`, salonName);
    const { serviceId, staffIds } = await seedBookableSalon({
      salonId,
      name: salonName,
      staff: ["Toni", "Marta"],
    });
    const [, marta] = staffIds;
    const day = nextWorkingDay();
    await rpc("book_appointment", {
      p_salon_id: salonId,
      p_service_id: serviceId,
      p_staff_ids: [marta],
      p_starts_at: at(day, "10:00"),
      p_client_name: "Berta Ruiz",
      p_client_phone: "+34600445566",
      p_client_email: "600445566@example.com",
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/panel/salones/${salonId}/agenda?dia=${day.toString()}&profesional=todos`);
    // Toni es el primero (color 0) y Marta el segundo (color 1); cada columna dice su nombre
    await expect(page.locator("section.agenda-column.prof-0 .agenda-head")).toHaveText("Toni");
    await expect(page.locator("section.agenda-column.prof-1 .agenda-head")).toHaveText("Marta");
    await expect(
      page.locator("section.prof-1").getByRole("link", { name: /Berta Ruiz/ }),
    ).toBeVisible();
    // El servicio se ve en la propia cita (bloque de 30 minutos o más), no solo para lectores
    const appt = page.locator("section.prof-1").getByRole("link", { name: /Berta Ruiz/ });
    await expect(appt.locator(".agenda-service").first()).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test("la cita corta enseña la hora y el cliente en la misma línea, y un solo scroll en móvil", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Corta ${stamp}`;
    const salonId = await createOwnedSalon(page, `corta-${stamp}@example.com`, salonName);
    const { serviceId, staffIds } = await seedBookableSalon({
      salonId,
      name: salonName,
      staff: ["Toni", "Marta", "Lola"],
      durationMinutes: 20,
    });
    const [toni] = staffIds;
    const day = nextWorkingDay();
    await rpc("book_appointment", {
      p_salon_id: salonId,
      p_service_id: serviceId,
      p_staff_ids: [toni],
      p_starts_at: at(day, "10:00"),
      p_client_name: "Berta Ruiz",
      p_client_phone: "+34600445566",
      p_client_email: "600445566@example.com",
    });
    await page.goto(`/panel/salones/${salonId}/agenda?dia=${day.toString()}&profesional=todos`);
    const appt = page.getByRole("link", { name: /Berta Ruiz/ });
    const client = appt.locator(".agenda-client");
    await expect(client).toBeInViewport();
    expect((await client.boundingBox())?.width ?? 0).toBeGreaterThan(40);
    const time = await appt.locator(".numeric").boundingBox();
    const name = await client.boundingBox();
    expect(Math.abs((time?.y ?? 0) - (name?.y ?? 99))).toBeLessThan(8);

    if (testInfo.project.name.startsWith("movil")) {
      // Un solo scroll vertical: la rejilla no tiene el suyo, y hay un asomo de la 3.ª columna
      const grid = page.locator(".agenda-scroll");
      expect(await grid.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
      // Sin elegir a nadie, el móvil enseña solo al primero
      await page.goto(`/panel/salones/${salonId}/agenda?dia=${day.toString()}`);
      await expect(page.locator(".agenda-head")).toHaveCount(1);
      await expect(page.locator(".agenda-head")).toHaveText("Toni");
      await page.goto(`/panel/salones/${salonId}/agenda?dia=${day.toString()}&profesional=todos`);
      const head = await page.locator(".agenda-head", { hasText: "Lola" }).boundingBox();
      const width = page.viewportSize()?.width ?? 0;
      expect(head?.x ?? width).toBeLessThan(width);
    }
    await expectNoA11yViolations(page);
  });

  test("volver desde una cita de la semana regresa a la semana", async ({ page }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Vuelta ${stamp}`;
    const salonId = await createOwnedSalon(page, `vuelta-${stamp}@example.com`, salonName);
    const { serviceId, staffIds } = await seedBookableSalon({
      salonId,
      name: salonName,
      staff: ["Toni"],
    });
    const day = nextWorkingDay();
    await rpc("book_appointment", {
      p_salon_id: salonId,
      p_service_id: serviceId,
      p_staff_ids: [staffIds[0]],
      p_starts_at: at(day, "10:00"),
      p_client_name: "Berta Ruiz",
      p_client_phone: "+34600445566",
      p_client_email: "600445566@example.com",
    });
    await page.goto(`/panel/salones/${salonId}/agenda/semana?dia=${day.toString()}`);
    await page.getByRole("link", { name: /Berta Ruiz/ }).click();
    await page.getByRole("link", { name: "Volver a la agenda" }).click();
    await expect(page).toHaveURL(new RegExp(`/agenda/semana\\?dia=${day.toString()}`));
  });

  test("la semana en móvil abre en el día elegido, pliega los anteriores y salta con L M X J V S D", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Semana ${stamp}`;
    const salonId = await createOwnedSalon(page, `semana-${stamp}@example.com`, salonName);
    const { serviceId, staffIds } = await seedBookableSalon({
      salonId,
      name: salonName,
      staff: ["Toni"],
    });
    // Dos semanas por delante, para que toda la semana sea futura y se pueda reservar
    const monday = weekStart(Temporal.Now.plainDateISO(TZ)).add({ days: 14 });
    const tuesday = monday.add({ days: 1 });
    const thursday = monday.add({ days: 3 });
    const book = (date: Temporal.PlainDate, time: string, name: string, phone: string) =>
      rpc("book_appointment", {
        p_salon_id: salonId,
        p_service_id: serviceId,
        p_staff_ids: staffIds,
        p_starts_at: at(date, time),
        p_client_name: name,
        p_client_phone: phone,
        p_client_email: "",
      });
    await book(tuesday, "10:00", "Berta Ruiz", "+34600111001");
    await book(thursday, "13:00", "Ana López", "+34600111002");

    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto(`/panel/salones/${salonId}/agenda/semana?dia=${thursday.toString()}`);
    const list = page.locator(".week-list-only");

    // Abre en el jueves: el martes está plegado en «Días anteriores»
    const ana = list.getByRole("link", { name: /Ana López/ });
    await expect(ana).toBeVisible();
    await expect(list.getByRole("link", { name: /Berta Ruiz/ })).toBeHidden();
    // El mismo orden que la agenda del día: hora, cliente, servicio
    expect(await ana.textContent()).toMatch(/13:00.*Ana López.*Corte/);
    await list.getByText("Días anteriores").click();
    await expect(list.getByRole("link", { name: /Berta Ruiz/ })).toBeVisible();
    await expectNoA11yViolations(page);

    // Fila de días para saltar: siete enlaces de 44 px o más
    const strip = list.getByRole("navigation", { name: "Días de la semana" }).getByRole("link");
    await expect(strip).toHaveCount(7);
    expect((await strip.first().boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await strip.nth(1).click();
    await expect(page).toHaveURL(new RegExp(`dia=${tuesday.toString()}`));
    // Ahora abre en el martes: el jueves ya no está plegado y el martes está arriba
    await expect(list.getByRole("link", { name: /Berta Ruiz/ })).toBeVisible();
    await expect(list.getByRole("link", { name: /Ana López/ })).toBeVisible();

    // La semana siguiente abre en su lunes, sin días plegados
    await page.getByRole("link", { name: "Semana siguiente" }).click();
    await expect(page).toHaveURL(new RegExp(`dia=${monday.add({ days: 7 }).toString()}`));
    await expect(list.locator("summary")).toHaveCount(0);
    await expectNoA11yViolations(page);
  });

  test("la ficha de la cita muestra el teléfono legible y escribe por WhatsApp a un móvil", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Ficha ${stamp}`;
    const salonId = await createOwnedSalon(page, `ficha-${stamp}@example.com`, salonName);
    const { serviceId, staffIds } = await seedBookableSalon({
      salonId,
      name: salonName,
      staff: ["Toni"],
    });
    const [toni] = staffIds;
    const day = nextWorkingDay();
    const book = (time: string, name: string, phone: string) =>
      rpc("book_appointment", {
        p_salon_id: salonId,
        p_service_id: serviceId,
        p_staff_ids: [toni],
        p_starts_at: at(day, time),
        p_client_name: name,
        p_client_phone: phone,
        p_client_email: `${phone.slice(1)}@example.com`,
      });
    await book("10:00", "Ana López", "+34600112233");
    await book("12:00", "Fija Gómez", "+34971112233");

    // Agenda del día: cada cita es un enlace a su ficha, con una zona táctil de 44 px
    await page.goto(`/panel/salones/${salonId}/agenda?dia=${day.toString()}`);
    const row = page.getByRole("link", { name: /10:00 Ana López/ });
    expect((await row.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await expectNoA11yViolations(page);
    await row.click();
    await expect(page.getByRole("heading", { level: 1, name: "Ana López" })).toBeVisible();

    // Ficha: teléfono con espacios y WhatsApp solo para móviles
    await expect(page.getByTestId("client-phone")).toHaveText("600 11 22 33");
    await expect(
      page.getByRole("link", { name: "Escribir por WhatsApp a Ana López" }),
    ).toHaveAttribute("href", "https://wa.me/34600112233");
    const back = page.getByRole("link", { name: "Volver a la agenda" });
    expect((await back.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await expectNoA11yViolations(page);

    // Un fijo no tiene WhatsApp
    await page.goto(`/panel/salones/${salonId}/agenda?dia=${day.toString()}`);
    await page.getByRole("link", { name: /12:00 Fija Gómez/ }).click();
    await expect(page.getByTestId("client-phone")).toHaveText("971 11 22 33");
    await expect(page.getByRole("link", { name: /WhatsApp/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Llamar a Fija Gómez" })).toBeVisible();
  });

  test("funciona en árabe, de derecha a izquierda y en modo oscuro", async ({ page }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Salon Agenda Ar ${stamp}`;
    const salonId = await createOwnedSalon(page, `agenda-ar-${stamp}@example.com`, salonName);
    await seedBookableSalon({ salonId, name: salonName, staff: ["Toni"] });
    await chooseDarkMode(page);
    await page.goto(`/ar/panel/salones/${salonId}/agenda`);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1, name: "جدول المواعيد" })).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test("la ficha de una cita de otro salón da 404", async ({ page }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(
      page,
      `agenda-404-${stamp}@example.com`,
      `Agenda 404 ${stamp}`,
    );
    const response = await page.goto(
      `/panel/salones/${salonId}/agenda/cita/a1000000-0000-4000-8000-000000000001`,
    );
    expect(response?.status()).toBe(404);
  });
});
