import { Temporal } from "@cortame/core";
import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { readZip, rest, seedBookableSalon } from "./booking-helpers";
import { createOwnedSalon, expectNoA11yViolations } from "./helpers";

/**
 * Importar clientes y citas futuras desde un CSV (RF-63): vista previa, informe de errores,
 * anti-solape sin forzar, deshacer y el ciclo exportar, borrar e importar.
 */

const csv = (text: string) => ({
  name: "datos.csv",
  mimeType: "text/csv",
  buffer: Buffer.from(`﻿${text}`, "utf8"),
});

test.describe("importar datos (RF-63)", () => {
  test("importa clientes con vista previa, informe de errores y deshacer", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(
      page,
      `importar-${stamp}@example.com`,
      `Peluqueria Importar ${stamp}`,
    );

    await page.goto(`/panel/salones/${salonId}/datos`);
    await page.getByRole("link", { name: "Importar datos" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Traer datos de otra agenda" }),
    ).toBeVisible();
    await expect(page.getByText("Todavía no has importado nada.")).toBeVisible();
    await expectNoA11yViolations(page);

    // Excel en español guarda con «;» y con otros nombres de columna.
    await page
      .getByLabel("Archivo CSV")
      .setInputFiles(
        csv(
          [
            "Nombre completo;Teléfono;Correo",
            "Ana Pérez;600 111 222;ANA@example.com",
            "Luis;no-es-un-telefono;",
            "=HYPERLINK(1);611222333;",
            "Ana repetida;600111222;",
          ].join("\r\n"),
        ),
      );
    await expect(page.getByText("Archivo leído: 4 filas de datos.")).toBeVisible();
    await expect(page.getByLabel(/^Nombre del cliente/)).toHaveValue("0");
    await expect(page.getByLabel(/^Móvil/)).toHaveValue("1");
    await expect(page.getByLabel(/^Email/)).toHaveValue("2");
    await expectNoA11yViolations(page);

    await page.getByRole("button", { name: "Ver vista previa" }).click();
    await expect(page.getByText("Se crearán 2 clientes.")).toBeVisible();
    await expect(page.getByText("1 fila repetida en el archivo se salta.")).toBeVisible();
    await expect(page.getByText("1 fila tiene un problema y no se importará.")).toBeVisible();
    await expect(page.getByText("Fila 3: el móvil no es válido.")).toBeVisible();
    await expectNoA11yViolations(page);

    const [report] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Descargar informe de errores" }).click(),
    ]);
    const reportText = await readFile(await report.path(), "utf8");
    expect(reportText).toContain("fila,problema");
    expect(reportText).toContain("3,el móvil no es válido");
    // El informe no lleva datos de los clientes.
    expect(reportText).not.toContain("Luis");

    // Nada se ha creado todavía
    expect(await rest<unknown[]>(`clients?salon_id=eq.${salonId}&select=id`)).toHaveLength(0);

    await page.getByRole("button", { name: "Importar ahora" }).click();
    await expect(page.getByText("Se han creado 2 clientes.")).toBeVisible();
    await expectNoA11yViolations(page);

    const clients = await rest<{ name: string; phone: string; email: string | null }[]>(
      `clients?salon_id=eq.${salonId}&select=name,phone,email&order=phone`,
    );
    expect(clients).toEqual([
      { name: "Ana Pérez", phone: "+34600111222", email: "ana@example.com" },
      // La fórmula se guarda como texto, sin ejecutarse
      { name: "=HYPERLINK(1)", phone: "+34611222333", email: null },
    ]);
    const audit = await rest<{ action: string }[]>(
      `audit_log?salon_id=eq.${salonId}&action=eq.import&select=action`,
    );
    expect(audit).toHaveLength(1);

    // Deshacer desde «Importaciones anteriores»
    await expect(page.getByRole("cell", { name: "2 clientes y 0 citas" })).toBeVisible();
    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect(
      page.getByText("Importación deshecha: 0 citas borradas y 2 clientes borrados."),
    ).toBeVisible();
    await expect(page.getByRole("cell", { name: "Deshecha" })).toBeVisible();
    expect(await rest<unknown[]>(`clients?salon_id=eq.${salonId}&select=id`)).toHaveLength(0);
    expect(
      await rest<unknown[]>(
        `audit_log?salon_id=eq.${salonId}&action=in.(client_merged,client_purged)&select=id`,
      ),
    ).toHaveLength(0);
    await expectNoA11yViolations(page);
  });

  test("importa citas futuras: lo que choca o no vale se lista y no se fuerza", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Peluqueria Citas Import ${stamp}`;
    const salonId = await createOwnedSalon(page, `importar-citas-${stamp}@example.com`, salonName);
    await seedBookableSalon({ salonId, name: salonName, staff: ["Toni"] });

    const zone = "Europe/Madrid";
    const today = Temporal.Now.zonedDateTimeISO(zone).toPlainDate();
    const future = today.add({ days: 10 });
    const dmy = (d: Temporal.PlainDate) =>
      `${String(d.day).padStart(2, "0")}/${String(d.month).padStart(2, "0")}/${d.year}`;

    await page.goto(`/panel/salones/${salonId}/datos/importar`);
    await page.getByRole("radio", { name: "Citas futuras" }).check();
    await page
      .getByLabel("Archivo CSV")
      .setInputFiles(
        csv(
          [
            "fecha,hora_inicio,cliente,movil,email_contacto,servicio,profesional",
            `${dmy(future)},10:00,Nuria,600222333,,corte,TONI`,
            `${dmy(future)},10:15,Choca,600222334,,Corte,Toni`,
            `${dmy(today.subtract({ days: 1 }))},10:00,Pasada,600222335,,Corte,Toni`,
            `${dmy(future)},12:00,Sin servicio,600222336,,Masaje,Toni`,
          ].join("\r\n"),
        ),
      );
    await expect(page.getByText("Archivo leído: 4 filas de datos.")).toBeVisible();
    await expect(page.getByLabel(/^Fecha/)).toHaveValue("0");
    await expect(page.getByLabel(/^Hora de inicio/)).toHaveValue("1");
    await expect(page.getByLabel(/^Servicio$/)).toHaveValue("5");
    await expect(page.getByLabel(/^Profesional$/)).toHaveValue("6");
    await expectNoA11yViolations(page);

    await page.getByRole("button", { name: "Ver vista previa" }).click();
    await expect(page.getByText("Se crearán 2 citas.")).toBeVisible();
    await expect(page.getByText("2 filas tienen un problema y no se importarán.")).toBeVisible();
    await expect(page.getByText("Fila 4: la cita ya ha pasado.")).toBeVisible();
    await expect(page.getByText("Fila 5: el servicio no existe en tu salón.")).toBeVisible();

    await page.getByRole("button", { name: "Importar ahora" }).click();
    await expect(page.getByText("Se han creado 1 cita y 1 cliente nuevo.")).toBeVisible();
    await expect(page.getByText("1 cita no se ha podido apuntar.")).toBeVisible();
    await expect(page.getByText("Fila 3: choca con otra cita del profesional.")).toBeVisible();
    await expectNoA11yViolations(page);

    const appointments = await rest<{ starts_at: string; source: string }[]>(
      `appointments?salon_id=eq.${salonId}&select=starts_at,source`,
    );
    expect(appointments).toHaveLength(1);
    expect(appointments[0]?.source).toBe("manual");
    const expected = future.toZonedDateTime({ timeZone: zone, plainTime: "10:00" }).toInstant();
    expect(Temporal.Instant.from(appointments[0]?.starts_at ?? "").epochMilliseconds).toBe(
      expected.epochMilliseconds,
    );
    // La cita rechazada no deja su cliente
    expect(await rest<unknown[]>(`clients?salon_id=eq.${salonId}&select=id`)).toHaveLength(1);

    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect(page.getByText(/Importación deshecha: 1 cita borrada/)).toBeVisible();
    expect(await rest<unknown[]>(`appointments?salon_id=eq.${salonId}&select=id`)).toHaveLength(0);
  });

  test("ciclo: exportar, borrar los clientes e importar el mismo archivo", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(
      page,
      `importar-ciclo-${stamp}@example.com`,
      `Peluqueria Ciclo ${stamp}`,
    );
    await rest("clients", {
      method: "POST",
      body: [
        {
          salon_id: salonId,
          name: "=1+1 Ángela Peña",
          phone: "+34600777111",
          email: "a@example.com",
        },
        { salon_id: salonId, name: "Bernat, el «Barbas»", phone: "+34600777222", email: null },
      ],
    });

    await page.goto(`/panel/salones/${salonId}/datos`);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Descargar mis datos" }).click(),
    ]);
    const exported = readZip(await readFile(await download.path()));
    const clientsCsv = exported.get("clientes.csv");
    expect(clientsCsv).toBeDefined();

    await rest(`clients?salon_id=eq.${salonId}`, { method: "DELETE" });
    expect(await rest<unknown[]>(`clients?salon_id=eq.${salonId}&select=id`)).toHaveLength(0);

    await page.goto(`/panel/salones/${salonId}/datos/importar`);
    await page.getByLabel("Archivo CSV").setInputFiles({
      name: "clientes.csv",
      mimeType: "text/csv",
      buffer: clientsCsv ?? Buffer.alloc(0),
    });
    await expect(page.getByText("Archivo leído: 2 filas de datos.")).toBeVisible();
    await page.getByRole("button", { name: "Ver vista previa" }).click();
    await expect(page.getByText("Se crearán 2 clientes.")).toBeVisible();
    await page.getByRole("button", { name: "Importar ahora" }).click();
    await expect(page.getByText("Se han creado 2 clientes.")).toBeVisible();

    const back = await rest<{ name: string; phone: string; email: string | null }[]>(
      `clients?salon_id=eq.${salonId}&select=name,phone,email&order=phone`,
    );
    expect(back).toEqual([
      { name: "=1+1 Ángela Peña", phone: "+34600777111", email: "a@example.com" },
      { name: "Bernat, el «Barbas»", phone: "+34600777222", email: null },
    ]);
  });

  test("rechaza un archivo con demasiadas filas o sin datos", async ({ page }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(
      page,
      `importar-limites-${stamp}@example.com`,
      `Peluqueria Limites ${stamp}`,
    );
    await page.goto(`/panel/salones/${salonId}/datos/importar`);
    const rows = Array.from({ length: 2001 }, (_, i) => `Cliente ${i},+3461${1000000 + i}`);
    await page.getByLabel("Archivo CSV").setInputFiles(csv(["nombre,movil", ...rows].join("\n")));
    await expect(page.getByText(/El archivo tiene más de .* filas/)).toBeVisible();
    await page.getByLabel("Archivo CSV").setInputFiles(csv("nombre,movil\n"));
    await expect(page.getByText(/No hay nada que importar: el archivo está vacío/)).toBeVisible();
    await page.getByLabel("Archivo CSV").setInputFiles(csv('nombre,movil\n"sin cerrar,600'));
    await expect(page.getByText(/unas comillas sin cerrar/)).toBeVisible();
    expect(await rest<unknown[]>(`clients?salon_id=eq.${salonId}&select=id`)).toHaveLength(0);
  });
});
