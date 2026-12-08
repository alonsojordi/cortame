import { expect, test, type Page } from "@playwright/test";
import { clientPage, fillDetails, randomIp, rest, seedBookableSalon } from "./booking-helpers";
import { chooseDarkMode, createOwnedSalon, expectNoA11yViolations, openSalonMenu } from "./helpers";

/**
 * Reserva pública de extremo a extremo (RF-30, RF-31, RF-32, RF-33, RF-37, RF-22,
 * RNF-20, RNF-22, RNF-23). Los datos del salón se crean con la API del Supabase LOCAL.
 */

test.describe("reserva pública (RF-31)", () => {
  test("un cliente reserva sin cuenta y la cita aparece en el panel", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Reserva ${stamp}`;
    const salonId = await createOwnedSalon(page, `reserva-${stamp}@example.com`, salonName);
    const { slug } = await seedBookableSalon({
      salonId,
      name: salonName,
      staff: ["Toni", "Marta"],
    });

    const client = await clientPage(browser, page, randomIp());
    await client.goto(`/s/${slug}`);

    // Paso 1: servicio, con la portada del salón (propuesta C1)
    await expect(client.getByRole("heading", { level: 1, name: "Elige servicio" })).toBeVisible();
    await expect(client.getByText("Paso 1 de 3: Servicio")).toBeVisible();
    const hero = client.getByRole("region", { name: salonName });
    // La portada es corta: nombre, si está abierto y la llamada. Ni recuento de profesionales ni
    // el próximo hueco repetido, porque el botón fijo ya lo ofrece.
    await expect(hero.getByRole("listitem").filter({ hasText: "profesionales" })).toHaveCount(0);
    await expect(client.getByText(/Próximo hueco libre para /)).toHaveCount(0);
    await expect(client.getByRole("link", { name: "Reservar lo antes posible" })).toBeVisible();
    // Una sola acción principal: el botón fijo; el hero no repite otro botón para lo mismo.
    await expect(hero.getByRole("link")).toHaveCount(0);
    // «Más información» (horario, enlaces y «Si no puedes venir») va plegada y después de los
    // servicios, para que el primer paso sea lo primero.
    await expect(client.getByRole("heading", { name: "Si no puedes venir" })).toBeHidden();
    const policyY = (await client.getByText("Más información").boundingBox())?.y ?? 0;
    const firstServiceY =
      (await client.getByRole("link", { name: /Corte/ }).first().boundingBox())?.y ?? 0;
    expect(policyY).toBeGreaterThan(firstServiceY);
    await expect(client.getByRole("link", { name: "Reservar lo antes posible" })).toBeVisible();
    await expectNoA11yViolations(client);
    await client.getByRole("link", { name: /Corte/ }).click();
    await client.getByRole("link", { name: "Elegir día y hora" }).click();

    // Paso 2: día y hora (propuesta B3): el hueco más próximo arriba, los días con cuántas
    // horas libres quedan y la rejilla por horas del día. El profesional se elige aquí mismo,
    // con una fila de botones: «Me da igual» viene marcado.
    await expect(client.getByRole("heading", { level: 1, name: "Elige día y hora" })).toBeVisible();
    await expect(client.getByText("Paso 2 de 3: Día y hora")).toBeVisible();
    const staffRow = client.getByRole("navigation", { name: "Con" });
    await expect(staffRow.getByRole("link", { name: "Me da igual" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(client.getByRole("heading", { name: "¿Con quién?" })).toHaveCount(0);
    // Elegir a una persona se queda en la misma pantalla y deja marcado su botón.
    await staffRow.getByRole("link", { name: "Toni" }).click();
    await expect(client.getByRole("heading", { level: 1, name: "Elige día y hora" })).toBeVisible();
    await expect(staffRow.getByRole("link", { name: "Toni" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await staffRow.getByRole("link", { name: "Me da igual" }).click();
    await expect(client.getByText("Libre: pulsa para reservar")).toBeVisible();
    await expect(
      client.getByRole("navigation", { name: "Días" }).getByRole("link").first(),
    ).toContainText(/libres?|completo|cerrado/);
    await expectNoA11yViolations(client);
    const firstTime = client.locator(".times a").first();
    const time = (await firstTime.textContent())?.trim() ?? "";
    expect(time).toMatch(/^\d{2}:\d{2}$/);
    await expect(client.getByRole("link", { name: /^Lo antes posible/ })).toContainText(time);
    await firstTime.click();

    // Paso 3: datos. Enviar vacío marca los errores junto a cada campo.
    await expect(client.getByRole("heading", { level: 1, name: "Tus datos" })).toBeVisible();
    await expectNoA11yViolations(client);
    // «Si no puedes venir» va después del formulario, junto al botón de reservar.
    const reserveY =
      (await client.getByRole("button", { name: `Reservar a las ${time}` }).boundingBox())?.y ?? 0;
    const noticeY =
      (await client.getByRole("heading", { name: "Si no puedes venir" }).boundingBox())?.y ?? 0;
    expect(noticeY).toBeGreaterThan(reserveY);
    await client.getByLabel("Nombre").fill("Ana López");
    await client.getByRole("button", { name: `Reservar a las ${time}` }).click();
    // Propuesta A1: resumen arriba, con el foco, y un enlace a cada campo marcado.
    const summary = client.locator(".error-summary");
    await expect(summary.getByRole("alert")).toHaveText("Revisa los campos marcados.");
    await expect(summary).toBeFocused();
    // Sin móvil ni email, el error es uno solo (con uno basta) y lleva al primer campo.
    await expect(summary.getByRole("link")).toHaveText([
      "Escribe tu móvil o tu email, al menos uno.",
      "Marca la casilla para poder reservar.",
    ]);
    await expect(client.getByLabel("Móvil")).toHaveAccessibleDescription(
      /Escribe tu móvil o tu email, al menos uno\./,
    );
    await expect(client.getByLabel("Email")).toHaveAccessibleDescription(
      /Escribe tu móvil o tu email, al menos uno\./,
    );
    await expect(
      client.getByLabel("He leído la información de privacidad"),
    ).toHaveAccessibleDescription(/Marca la casilla para poder reservar\./);
    await summary.getByRole("link", { name: /^Escribe tu móvil o tu email/ }).click();
    await expect(client.getByLabel("Móvil")).toBeFocused();
    // No se pierde lo escrito.
    await expect(client.getByLabel("Nombre")).toHaveValue("Ana López");
    await expectNoA11yViolations(client);
    // Modo prueba (ADR 0010): la información de privacidad avisa de que es una prueba.
    await expect(
      client.getByText(
        "Esto es una versión de prueba de Cortame. No escribas datos reales de otras personas.",
      ),
    ).toBeVisible();

    // El salón tiene teléfono desde ahora (la portada de arriba se comprobó sin él).
    await rest(`salons?id=eq.${salonId}`, { method: "PATCH", body: { phone: "+34931112233" } });
    await fillDetails(client, "Ana López", "600 11 22 33");
    await client.getByRole("button", { name: `Reservar a las ${time}` }).click();

    // Paso 5: confirmación, en la página del enlace para gestionar la cita (RF-35)
    await expect(client.getByRole("heading", { level: 1, name: "Reservado" })).toBeVisible();
    await expect(client).toHaveURL(/\/cita\/[A-Za-z0-9_-]{43}$/);
    // El aviso es de una sola vez: la cookie ya se ha gastado y, al recargar, no sale «Reservado».
    await expect
      .poll(async () => (await client.context().cookies()).map((c) => c.name))
      .not.toContain("cortame_cita_nueva");
    await client.reload();
    await expect(client.getByRole("heading", { level: 1, name: "Reservado" })).toHaveCount(0);
    await expect(client.getByText(new RegExp(`a las ${time} con (Toni|Marta)`))).toBeVisible();
    await expect(client.getByText(new RegExp(`a las ${time} con (Toni|Marta)`))).toBeVisible();
    // La hora reservada se ve grande, como hora elegida (ADR 0039), y es decorativa.
    await expect(client.locator(".hour-chosen")).toHaveText(time);
    await expect(client.locator(".hour-chosen")).toHaveAttribute("aria-hidden", "true");
    // Reservó con email: el texto dice que se le ha enviado. Puede añadir la cita a su calendario
    // con un .ics del servidor, y el teléfono del salón se lee con espacios.
    await expect(client.getByTestId("keep-link")).toContainText("Te hemos enviado un email");
    const calendarLink = client.getByRole("link", { name: "Añadir al calendario" });
    const ics = await client.request.get((await calendarLink.getAttribute("href")) ?? "");
    expect(ics.status()).toBe(200);
    expect(ics.headers()["content-type"]).toContain("text/calendar");
    expect(await ics.text()).toContain("BEGIN:VEVENT");
    await expect(client.getByRole("link", { name: "Llama al 931 11 22 33" })).toBeVisible();
    await expectNoA11yViolations(client);
    await client.context().close();

    // El salón ve la cita en el panel.
    await page.goto(`/panel/salones/${salonId}`);
    await openSalonMenu(page);
    await page.getByRole("link", { name: "Próximas citas" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Próximas citas" })).toBeVisible();
    const appointment = page.getByRole("listitem").filter({ hasText: "Ana López" });
    await expect(appointment).toContainText(time);
    await expect(appointment).toContainText("Corte");
    await expect(appointment.getByRole("link", { name: /Llamar a Ana López/ })).toHaveAttribute(
      "href",
      "tel:+34600112233",
    );
    // Toda la fila abre la ficha de la cita; el enlace de reservas ya no se repite aquí.
    await expect(page.getByText(`/s/${slug}`)).toHaveCount(0);
    await expectNoA11yViolations(page);
    await appointment.getByRole("link").first().click();
    await expect(page.getByRole("heading", { level: 1, name: "Ana López" })).toBeVisible();
  });

  test("dos personas a la vez en el mismo hueco: una reserva y la otra elige otro", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const { slug } = await seedBookableSalon({
      name: `Peluqueria Carrera ${stamp}`,
      staff: ["Bea"],
    });

    // Con un solo profesional, el paso "¿con quién?" se salta.
    const first = await clientPage(browser, page, randomIp());
    await first.goto(`/s/${slug}`);
    await first.getByRole("link", { name: /Corte/ }).click();
    await first.getByRole("link", { name: "Elegir día y hora" }).click();
    await expect(first.getByText("Paso 2 de 3: Día y hora")).toBeVisible();
    await expect(first.getByRole("navigation", { name: "Con" })).toHaveCount(0);
    await first.locator(".times a").first().click();
    await expect(first.getByRole("heading", { level: 1, name: "Tus datos" })).toBeVisible();

    const second = await clientPage(browser, page, randomIp());
    await second.goto(first.url());
    await expect(second.getByRole("heading", { level: 1, name: "Tus datos" })).toBeVisible();

    await fillDetails(first, "Carla Uno", "611 111 111");
    await fillDetails(second, "Dani Dos", "622 222 222");
    const submit = (p: Page) => p.getByRole("button", { name: /^Reservar a las/ }).click();
    await Promise.all([submit(first), submit(second)]);

    const done = (p: Page) => p.getByRole("heading", { level: 1, name: "Reservado" });
    await expect(async () => {
      const results = await Promise.all([done(first).count(), done(second).count()]);
      expect(results.reduce((a, b) => a + b, 0)).toBe(1);
    }).toPass();
    const loser = (await done(first).count()) === 1 ? second : first;

    const taken = loser
      .getByRole("alert")
      .filter({ hasText: "Ese hueco lo acaba de coger otra persona" });
    await expect(taken).toBeVisible();
    // Lo escrito sigue ahí y se reserva otra hora cercana con un toque.
    await expect(loser.getByLabel("Nombre")).not.toHaveValue("");
    await expectNoA11yViolations(loser);
    await taken.getByRole("button").first().click();
    await expect(done(loser)).toBeVisible();

    await first.context().close();
    await second.context().close();
  });

  test("funciona en árabe, de derecha a izquierda y en modo oscuro", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const { slug } = await seedBookableSalon({ name: `Salon Idiomas ${stamp}`, staff: ["Toni"] });
    const client = await clientPage(browser, page, randomIp());
    await chooseDarkMode(client);
    await client.goto(`/ar/s/${slug}`);
    await expect(client.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(client.getByRole("heading", { level: 1, name: "اختر الخدمة" })).toBeVisible();
    await expectNoA11yViolations(client);
    await client.getByRole("link", { name: /Corte/ }).click();
    await client.locator(".soonest-bar a").last().click();
    await expect(
      client.getByRole("heading", { level: 1, name: "اختر اليوم والساعة" }),
    ).toBeVisible();
    await expectNoA11yViolations(client);
    await client.context().close();
  });

  test("la cabecera lleva la inicial del salón y el paso se dice con texto", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const { slug } = await seedBookableSalon({ name: `Salón Horas ${stamp}`, staff: ["Toni"] });
    const client = await clientPage(browser, page, randomIp());
    await client.goto(`/s/${slug}`);

    // Sin foto, la inicial sobre desinfectante (05-diseno.md §7). Es decorativa.
    const initial = client.locator(".salon-initial");
    await expect(initial).toHaveText("S");
    await expect(initial).toHaveAttribute("aria-hidden", "true");

    // El paso es solo texto: sin adornos que el lector de pantalla tenga que saltar.
    await expect(client.locator(".booking-step")).toHaveText("Paso 1 de 3: Servicio");

    await expectNoA11yViolations(client);
    await chooseDarkMode(client);
    await client.reload();
    await expect(client.locator("html")).toHaveAttribute("data-theme", "dark");
    await expectNoA11yViolations(client);
    await client.context().close();
  });

  test("un enlace de salón que no existe da 404", async ({ page }) => {
    const response = await page.goto("/s/no-existe-este-salon");
    expect(response?.status()).toBe(404);
  });

  test("desde la portada del salón se reserva el hueco más próximo con un toque", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const { slug } = await seedBookableSalon({ name: `Barberia Pronto ${stamp}`, staff: ["Bea"] });

    const client = await clientPage(browser, page, randomIp());
    await client.goto(`/s/${slug}`);
    await client.getByRole("link", { name: "Reservar lo antes posible" }).click();
    await expect(client.getByRole("heading", { level: 1, name: "Tus datos" })).toBeVisible();
    await expectNoA11yViolations(client);
    await client.context().close();
  });
});
