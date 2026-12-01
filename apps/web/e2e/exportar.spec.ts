import { Temporal } from "@cortame/core";
import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { inflateRawSync } from "node:zlib";
import { rest, rpc, seedBookableSalon } from "./booking-helpers";
import { createOwnedSalon, expectNoA11yViolations } from "./helpers";

/**
 * Exportación completa y registro de actividad (RF-62, RF-64; RGPD art. 20): el propietario
 * descarga un ZIP con sus datos, la descarga queda apuntada y nadie más puede hacerla.
 */

/** Lee el directorio central de un ZIP y devuelve el contenido de cada archivo. */
function readZip(zip: Buffer): Map<string, Buffer> {
  const end = zip.length - 22;
  expect(zip.readUInt32LE(end)).toBe(0x06054b50);
  const count = zip.readUInt16LE(end + 10);
  let pos = zip.readUInt32LE(end + 16);
  const files = new Map<string, Buffer>();
  for (let i = 0; i < count; i += 1) {
    const method = zip.readUInt16LE(pos + 10);
    const size = zip.readUInt32LE(pos + 20);
    const nameLength = zip.readUInt16LE(pos + 28);
    const extraLength = zip.readUInt16LE(pos + 30);
    const commentLength = zip.readUInt16LE(pos + 32);
    const local = zip.readUInt32LE(pos + 42);
    const name = zip.subarray(pos + 46, pos + 46 + nameLength).toString("utf8");
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const body = zip.subarray(start, start + size);
    files.set(name, method === 8 ? inflateRawSync(body) : Buffer.from(body));
    pos += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

test.describe("exportar datos y registro de actividad (RF-62, RF-64)", () => {
  test("el propietario descarga sus datos y la descarga queda en el registro", async ({
    page,
    request,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Peluqueria Datos ${stamp}`;
    const salonId = await createOwnedSalon(page, `datos-${stamp}@example.com`, salonName);
    const { serviceId, staffIds } = await seedBookableSalon({
      salonId,
      name: salonName,
      staff: ["Toni"],
    });
    await rpc("book_appointment", {
      p_salon_id: salonId,
      p_service_id: serviceId,
      p_staff_ids: staffIds,
      p_starts_at: Temporal.Now.instant().add({ hours: 72 }).toString(),
      p_client_name: "=1+1 Ángela Peña",
      p_client_phone: "+34600555111",
      p_client_email: "",
    });

    // Sin sesión, la descarga no existe
    const anonymous = await request.get(`/api/exportar/${salonId}`);
    expect(anonymous.status()).toBe(404);

    await page.goto(`/panel/salones/${salonId}/datos`);
    await expect(page.getByRole("heading", { level: 1, name: "Tus datos" })).toBeVisible();
    await expect(page.getByText("Todavía no hay actividad.")).toHaveCount(0);
    await expectNoA11yViolations(page);

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Descargar mis datos" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^cortame-datos-\d{4}-\d{2}-\d{2}\.zip$/);
    const path = await download.path();
    const files = readZip(await readFile(path));
    expect([...files.keys()].sort()).toEqual([
      "LEEME.txt",
      "citas-futuras.ics",
      "citas.csv",
      "clientes.csv",
      "equipo.csv",
      "notas-tecnicas.csv",
      "servicios.csv",
    ]);

    const clients = files.get("clientes.csv")?.toString("utf8") ?? "";
    expect(clients.startsWith("﻿")).toBe(true);
    // El nombre empieza por «=»: se neutraliza para que Excel no lo ejecute como fórmula.
    expect(clients).toContain("'=1+1 Ángela Peña");
    expect(clients).toContain("+34600555111");
    expect(files.get("citas.csv")?.toString("utf8")).toContain("Corte,Toni");
    expect(files.get("servicios.csv")?.toString("utf8")).toContain("Corte,,18.00,no,30,5");
    expect(files.get("citas-futuras.ics")?.toString("utf8")).toContain("BEGIN:VEVENT");

    // Queda apuntado, sin datos del cliente
    const audit = await rest<{ action: string; actor_id: string | null }[]>(
      `audit_log?salon_id=eq.${salonId}&action=eq.export&select=action,actor_id`,
    );
    expect(audit).toHaveLength(1);
    expect(audit[0]?.actor_id).not.toBeNull();

    await page.reload();
    await expect(
      page.getByRole("cell", { name: "Descargó todos los datos del salón" }),
    ).toBeVisible();
    await expect(page.getByRole("cell", { name: "Propietario" }).first()).toBeVisible();
    await expect(page.getByText("Ángela")).toHaveCount(0);
    await expectNoA11yViolations(page);
  });

  test("el registro no se puede cambiar ni borrar ni con la clave secreta", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(
      page,
      `datos-inmutable-${stamp}@example.com`,
      `Peluqueria Registro ${stamp}`,
    );
    await seedBookableSalon({ salonId, name: `Peluqueria Registro ${stamp}`, staff: ["Bea"] });
    const rows = await rest<{ id: number }[]>(`audit_log?salon_id=eq.${salonId}&select=id`);
    expect(rows.length).toBeGreaterThan(0);
    await expect(rest(`audit_log?salon_id=eq.${salonId}`, { method: "DELETE" })).rejects.toThrow(
      /42501|immutable/,
    );
    await expect(
      rest(`audit_log?salon_id=eq.${salonId}`, { method: "PATCH", body: { action: "export" } }),
    ).rejects.toThrow(/42501|immutable/);
  });
});
