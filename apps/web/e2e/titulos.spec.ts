import { expect, test } from "@playwright/test";
import { seedBookableSalon } from "./booking-helpers";
import { createOwnedSalon } from "./helpers";

/**
 * Títulos de página (WCAG 2.2, criterio 2.4.2): cada pantalla del panel tiene un título propio
 * con la forma «Pantalla · Salón · Cortame». Falla si dos rutas comparten título o si alguna
 * se queda solo en «Cortame».
 */
test("cada pantalla del panel tiene un título propio y con el nombre del salón", async ({
  page,
}, testInfo) => {
  const stamp = `${testInfo.project.name}-${Date.now()}`;
  const salonName = `Barberia Titulos ${stamp}`;
  const salonId = await createOwnedSalon(page, `titulos-${stamp}@example.com`, salonName);
  const { serviceId, staffIds } = await seedBookableSalon({
    salonId,
    name: salonName,
    staff: ["Toni"],
  });
  const staffId = staffIds[0] ?? "";
  const base = `/panel/salones/${salonId}`;
  const routes = [
    base,
    `${base}/agenda`,
    `${base}/agenda/semana`,
    `${base}/agenda/nueva`,
    `${base}/horario`,
    `${base}/servicios`,
    `${base}/servicios/nuevo`,
    `${base}/servicios/${serviceId}`,
    `${base}/servicios/${serviceId}/eliminar`,
    `${base}/equipo`,
    `${base}/equipo/nuevo`,
    `${base}/equipo/${staffId}`,
    `${base}/equipo/${staffId}/horario`,
    `${base}/clientes`,
    `${base}/compartir`,
    `${base}/identidad`,
    `${base}/informes`,
    `${base}/retraso`,
    `${base}/datos`,
    `${base}/datos/importar`,
    `${base}/datos/baja`,
    `${base}/contrato`,
  ];

  const titles = new Map<string, string>();
  for (const route of routes) {
    await page.goto(route);
    // El título puede llegar justo después del contenido (metadatos en streaming).
    await expect(page).toHaveTitle(/\S/);
    const title = await page.title();
    expect(title, `${route} no puede titularse solo «Cortame»`).not.toBe("Cortame");
    expect(title, `${route} lleva el nombre del salón`).toContain(salonName);
    expect(title.endsWith(" · Cortame"), `${route}: «${title}»`).toBe(true);
    const other = titles.get(title);
    expect(other, `«${title}» se repite en ${other} y ${route}`).toBeUndefined();
    titles.set(title, route);
  }
});

test("la 404 conserva su título cuando acaba de cargar", async ({ page }) => {
  await page.goto("/esta-pagina-no-existe");
  await expect(page).toHaveTitle("No encontramos esta página · Cortame");
  await page.waitForLoadState("networkidle");
  await expect(page).toHaveTitle("No encontramos esta página · Cortame");
});
