import { Temporal } from "@cortame/core";
import { expect, test } from "@playwright/test";
import { rest, rpc, seedBookableSalon } from "./booking-helpers";
import { createOwnedSalon, expectNoA11yViolations } from "./helpers";

/**
 * Fichas de cliente (RF-24, RF-25, RF-60): lista y búsqueda sin tildes ni mayúsculas, ficha con
 * notas e historial, edición, unión de duplicados, exportación y supresión de datos.
 */

async function book(
  salonId: string,
  serviceId: string,
  staffIds: string[],
  days: number,
  name: string,
  phone: string,
): Promise<string> {
  const [booked] = await rpc<{ appointment_id: string }[]>("book_appointment", {
    p_salon_id: salonId,
    p_service_id: serviceId,
    p_staff_ids: staffIds,
    p_starts_at: Temporal.Now.instant()
      .add({ hours: days * 24 })
      .toString(),
    p_client_name: name,
    p_client_phone: phone,
    p_client_email: "",
  });
  expect(booked).toBeDefined();
  return booked?.appointment_id ?? "";
}

test.describe("fichas de cliente (RF-24, RF-25, RF-60)", () => {
  test("el propietario busca, anota, edita, une, exporta y suprime", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Fichas ${stamp}`;
    const salonId = await createOwnedSalon(page, `fichas-${stamp}@example.com`, salonName);
    const { serviceId, staffIds } = await seedBookableSalon({
      salonId,
      name: salonName,
      staff: ["Toni"],
    });
    const first = await book(salonId, serviceId, staffIds, 3, "Ángela Peña", "+34600111222");
    const second = await book(salonId, serviceId, staffIds, 4, "Ángela P.", "+34600111333");
    await book(salonId, serviceId, staffIds, 5, "Berta Gil", "+34600111444");
    const base = `/panel/salones/${salonId}/clientes`;

    // Desde la cita se llega a la ficha de quien viene
    await page.goto(`/panel/salones/${salonId}/agenda/cita/${first}`);
    await page.getByRole("link", { name: "Ver ficha del cliente" }).click();
    await expect(page).toHaveURL(/\/clientes\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { level: 1, name: "Ángela Peña" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Historial" })).toBeVisible();
    const fileUrl = page.url();
    const clientId = new URL(fileUrl).pathname.split("/").at(-1) ?? "";

    // Lista y búsqueda sin tildes ni mayúsculas, por nombre y por teléfono
    await page.goto(base);
    await expect(page.getByRole("heading", { level: 1, name: "Clientes" })).toBeVisible();
    await expect(page.getByRole("status")).toHaveText("3 clientes");
    await expectNoA11yViolations(page);
    await page.getByLabel("Buscar por nombre o teléfono").fill("ANGELA pena");
    await expect(page.getByRole("status")).toHaveText("1 cliente");
    await expect(page.getByRole("link", { name: "Ángela Peña" })).toBeVisible();
    await page.getByLabel("Buscar por nombre o teléfono").fill("600 111 444");
    await expect(page.getByRole("link", { name: "Berta Gil" })).toBeVisible();
    await page.getByLabel("Buscar por nombre o teléfono").fill("zzz");
    await expect(page.getByRole("status")).toContainText("Ningún cliente coincide con «zzz»");
    await expectNoA11yViolations(page);
    // La búsqueda no viaja en la URL
    expect(page.url()).not.toContain("zzz");

    // Ficha: notas privadas y técnicas con fecha
    await page.goto(fileUrl);
    await expect(page.getByText("600 11 12 22")).toBeVisible();
    // Las ayudas están tras una «i»: no se ven hasta abrirla.
    await expect(page.getByText("Solo las ve tu equipo. El cliente nunca las ve.")).toBeHidden();
    await page.getByRole("button", { name: "Más información" }).first().click();
    await expect(page.getByText("Solo las ve tu equipo. El cliente nunca las ve.")).toBeVisible();
    await expectNoA11yViolations(page);
    // Sin notas, el apartado está plegado tras «Añadir nota»
    await expect(page.getByRole("textbox", { name: "Notas privadas" })).toBeHidden();
    await page.locator("summary").filter({ hasText: "Añadir nota" }).first().click();
    await page.getByRole("textbox", { name: "Notas privadas" }).fill("Prefiere por la tarde");
    await page.getByRole("button", { name: "Guardar notas" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Notas guardadas." })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Notas privadas" })).toHaveValue(
      "Prefiere por la tarde",
    );
    await page.locator("summary").filter({ hasText: "Añadir nota" }).click();
    await page
      .getByRole("textbox", { name: "Nueva nota técnica" })
      .fill("Color 6.3 con 20 vol, 35 min");
    await page.getByRole("button", { name: "Guardar nota", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Nota añadida." })).toBeVisible();
    await expect(page.getByText("Color 6.3 con 20 vol, 35 min")).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Historial" })).toBeVisible();
    await expectNoA11yViolations(page);

    // Editar el contacto: un móvil repetido se rechaza
    await page.getByRole("link", { name: "Editar contacto" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Editar contacto" })).toBeVisible();
    await expectNoA11yViolations(page);
    await page.getByLabel("Móvil").fill("600111333");
    await page.getByRole("button", { name: "Guardar contacto" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Ya hay otro cliente" })).toBeVisible();
    await page.getByLabel("Nombre").fill("Ángela Peña Mas");
    await page.getByLabel("Móvil").fill("600 111 222");
    await page.getByLabel("Email").fill("angela@example.com");
    await page.getByRole("button", { name: "Guardar contacto" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Contacto guardado." })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Ángela Peña Mas" })).toBeVisible();

    // Unir con la ficha duplicada
    await page.locator("summary").filter({ hasText: "Datos del cliente" }).click();
    await page.getByRole("link", { name: "Unir con otra ficha" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Unir con otra ficha" }),
    ).toBeVisible();
    await expectNoA11yViolations(page);
    await page.getByLabel("Ficha duplicada").selectOption({ label: "Ángela P. · +34600111333" });
    await page.getByRole("button", { name: "Unir las fichas" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Fichas unidas." })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ver la cita" })).toHaveCount(2);
    await page.goto(base);
    await expect(page.getByRole("status")).toHaveText("2 clientes");

    // Exportar: JSON con la ficha y sus dos citas, solo para quien tiene sesión
    const exported = await page.request.get(`/api/clientes/${salonId}/${clientId}`);
    expect(exported.status()).toBe(200);
    expect(exported.headers()["content-disposition"]).toContain("attachment");
    const data = (await exported.json()) as {
      client: { name: string; phone: string };
      appointments: unknown[];
      technicalNotes: { text: string }[];
    };
    expect(data.client).toMatchObject({ name: "Ángela Peña Mas", phone: "+34600111222" });
    expect(data.appointments).toHaveLength(2);
    expect(data.technicalNotes.map((n) => n.text)).toEqual(["Color 6.3 con 20 vol, 35 min"]);
    const anonymous = await browser.newContext();
    expect(
      (
        await anonymous.request.get(
          `${page.url().split("/panel")[0]}/api/clientes/${salonId}/${clientId}`,
        )
      ).status(),
    ).toBe(404);
    await anonymous.close();

    // Suprimir: con citas por venir no se puede; cancelándolas, sí
    await page.goto(`${fileUrl}/suprimir`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Suprimir los datos de");
    await expectNoA11yViolations(page);
    await page.getByLabel("Entiendo que no se puede deshacer").check();
    await page.getByRole("button", { name: "Suprimir sus datos" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Tiene citas por venir" }),
    ).toBeVisible();
    for (const id of [first, second]) {
      await rest(`appointments?id=eq.${id}`, { method: "PATCH", body: { status: "cancelled" } });
    }
    await page.getByLabel("Entiendo que no se puede deshacer").check();
    await page.getByRole("button", { name: "Suprimir sus datos" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Datos suprimidos." })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Cliente suprimido" })).toBeVisible();
    await expect(page.getByText("600 11 12 22")).toHaveCount(0);
    await expectNoA11yViolations(page);

    // La búsqueda ya no la encuentra
    await page.goto(base);
    await page.getByLabel("Buscar por nombre o teléfono").fill("Ángela");
    await expect(page.getByRole("status")).toContainText("Ningún cliente coincide");
  });
  test("la ficha separa próximas citas e historial, y el historial se carga de 20 en 20", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Historial ${stamp}`;
    const salonId = await createOwnedSalon(page, `historial-${stamp}@example.com`, salonName);
    const { serviceId, staffIds } = await seedBookableSalon({
      salonId,
      name: salonName,
      staff: ["Toni"],
    });
    const TZ = "Europe/Madrid";
    const now = Temporal.Now.instant();
    // La base de datos solo deja reservar en el futuro: se reserva y luego se pasa al pasado.
    let day = Temporal.Now.plainDateISO(TZ).add({ days: 1 });
    const book = async (): Promise<string> => {
      while (day.dayOfWeek === 7) day = day.add({ days: 1 });
      const [booked] = await rpc<{ appointment_id: string }[]>("book_appointment", {
        p_salon_id: salonId,
        p_service_id: serviceId,
        p_staff_ids: staffIds,
        p_starts_at: day
          .toPlainDateTime(Temporal.PlainTime.from("10:00"))
          .toZonedDateTime(TZ)
          .toInstant()
          .toString(),
        p_client_name: "Marta Soler",
        p_client_phone: "+34600555123",
        p_client_email: "",
      });
      day = day.add({ days: 1 });
      return booked?.appointment_id ?? "";
    };
    // 4 por venir y 27 pasadas (una por día, hacia atrás)
    for (let i = 0; i < 4; i += 1) await book();
    for (let i = 1; i <= 27; i += 1) {
      const id = await book();
      await rest(`appointments?id=eq.${id}`, {
        method: "PATCH",
        body: {
          starts_at: now.subtract({ hours: 24 * i }).toString(),
          ends_at: now.subtract({ hours: 24 * i - 1 }).toString(),
        },
      });
    }

    await page.goto(`/panel/salones/${salonId}/clientes`);
    await page.getByRole("link", { name: "Marta Soler" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Marta Soler" })).toBeVisible();

    // Arriba: contacto con Llamar y WhatsApp, resumen y «Cliente desde» (la cita más antigua)
    await expect(page.getByRole("link", { name: "Llamar a Marta Soler" })).toHaveAttribute(
      "href",
      "tel:+34600555123",
    );
    await expect(
      page.getByRole("link", { name: "Escribir por WhatsApp a Marta Soler" }),
    ).toBeVisible();
    await expect(page.getByText("27 visitas")).toBeVisible();
    const oldest = new Date(now.subtract({ hours: 24 * 27 }).epochMilliseconds).toLocaleDateString(
      "es",
      { day: "numeric", month: "long", year: "numeric", timeZone: TZ },
    );
    await expect(page.getByText(`Cliente desde ${oldest}`)).toBeVisible();
    await expect(page.getByRole("link", { name: /^Próxima cita: .+, \d{2}:\d{2}$/ })).toBeVisible();

    // Próximas citas: 3 y «Ver todas»
    const upcoming = page.getByRole("region", { name: "Próximas citas" });
    await expect(upcoming.getByRole("link", { name: "Ver la cita" })).toHaveCount(3);
    await upcoming.getByRole("link", { name: "Ver todas" }).click();
    await expect(page).toHaveURL(/proximas=todas/);
    await expect(
      page
        .getByRole("region", { name: "Próximas citas" })
        .getByRole("link", { name: "Ver la cita" }),
    ).toHaveCount(4);

    // Historial: 5 y «Ver más» añade 20 cada vez, sin traer todo de golpe
    const history = page.getByRole("region", { name: "Historial" });
    await expect(history.getByRole("link", { name: "Ver la cita" })).toHaveCount(5);
    await expectNoA11yViolations(page);
    await history.getByRole("button", { name: "Ver más" }).click();
    await expect(history.getByRole("link", { name: "Ver la cita" })).toHaveCount(25);
    await history.getByRole("button", { name: "Ver más" }).click();
    await expect(history.getByRole("link", { name: "Ver la cita" })).toHaveCount(27);
    await expect(history.getByRole("button", { name: "Ver más" })).toHaveCount(0);
    await expectNoA11yViolations(page);

    // Las acciones de datos están plegadas al final, con «Suprimir» aparte
    await expect(page.getByRole("link", { name: "Suprimir sus datos" })).toBeHidden();
    await page.locator("summary").filter({ hasText: "Datos del cliente" }).click();
    await expect(page.getByRole("link", { name: "Suprimir sus datos" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Descargar sus datos" })).toBeVisible();
    await expectNoA11yViolations(page);
  });
});
