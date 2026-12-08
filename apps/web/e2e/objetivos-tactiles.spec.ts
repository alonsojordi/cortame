import { expect, test, type Page } from "@playwright/test";
import { rest, seedBookableSalon } from "./booking-helpers";
import { createOwnedSalon } from "./helpers";

/**
 * Objetivos táctiles de al menos 44 px (RNF-62, WCAG 2.5.5) en las pantallas principales, a 375 px.
 * Recorre todo lo que se puede pulsar y falla con la lista de lo que se queda corto.
 *
 * Excepciones, a propósito:
 * - Un enlace dentro de una frase (hay texto suelto en su mismo párrafo). Es el caso que WCAG 2.5.8
 *   admite como «en línea» y que no se puede ampliar sin romper el texto.
 * - Casillas y botones de opción: se mide su etiqueta, que también es pulsable.
 * - El enlace «Saltar al contenido», que solo se ve al enfocarlo con el teclado.
 * - Lo que no se ve (ocultos, fuera de pantalla o dentro de un <details> cerrado).
 */
const MIN = 44;

async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate((min) => {
    const out: string[] = [];
    const selector =
      "a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link]";
    for (const el of document.querySelectorAll<HTMLElement>(selector)) {
      if (el.closest(".visually-hidden, .skip-link")) continue;
      if (el.matches(".skip-link")) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.display === "none") continue;
      let target: HTMLElement = el;
      if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
        const label = el.labels?.[0] ?? el.closest("label");
        if (!label) continue;
        target = label;
      }
      const rect = target.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.bottom < 0 || rect.right < 0) continue;
      // Un enlace en una frase: su elemento padre tiene texto propio además del enlace.
      if (el.tagName === "A" && el.parentElement && !el.closest("nav, li.chip, .chips")) {
        const own = Array.from(el.parentElement.childNodes)
          .filter((n) => n.nodeType === Node.TEXT_NODE)
          .map((n) => n.textContent?.trim() ?? "")
          .join("");
        if (own.length > 0 && style.display === "inline") continue;
      }
      if (rect.height < min - 0.5 || rect.width < min - 0.5) {
        const name = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 30);
        out.push(
          `${el.tagName.toLowerCase()} «${name}» ${Math.round(rect.width)}×${Math.round(rect.height)}` +
            (el.className && typeof el.className === "string" ? ` .${el.className}` : ""),
        );
      }
    }
    return out;
  }, MIN);
}

async function expectBigTargets(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("load");
  expect(await smallTargets(page), `${path} a 375 px`).toEqual([]);
}

test.describe("objetivos táctiles de 44 px a 375 px", () => {
  test.use({ viewport: { width: 375, height: 800 } });

  test("pantallas públicas: inicio, listado, salón, reserva y acceso", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const { slug, salonId } = await seedBookableSalon({
      name: `Barberia Tactil ${stamp}`,
      staff: ["Toni", "Marta"],
    });
    await rest(`salons?id=eq.${salonId}`, { method: "PATCH", body: { listed: true } });

    for (const path of [
      "/",
      "/?q=demo",
      "/peluquerias",
      "/entrar",
      "/entrar/contrasena",
      "/entrar/crear-cuenta",
      "/mis-citas",
      `/s/${slug}`,
      "/privacidad",
      "/esta-pagina-no-existe",
    ]) {
      await expectBigTargets(page, path);
    }
    // Reserva: servicio, día y hora, datos.
    await page.goto(`/s/${slug}`);
    await page.getByRole("link", { name: /Corte/ }).click();
    await page.getByRole("link", { name: "Elegir día y hora" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Elige día y hora" })).toBeVisible();
    expect(await smallTargets(page), "día y hora").toEqual([]);
    await page.locator(".times a").first().click();
    await expect(page.getByRole("heading", { level: 1, name: "Tus datos" })).toBeVisible();
    expect(await smallTargets(page), "datos").toEqual([]);
  });

  test("panel del salón: inicio, agenda, servicios, equipo, compartir, datos y más", async ({
    page,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(
      page,
      `tactil-${stamp}@example.com`,
      `Barberia Panel Tactil ${stamp}`,
    );
    await seedBookableSalon({ salonId, name: `Barberia Panel Tactil ${stamp}`, staff: ["Toni"] });
    const base = `/panel/salones/${salonId}`;
    for (const path of [
      "/panel",
      base,
      `${base}/agenda`,
      `${base}/agenda/semana`,
      `${base}/agenda/nueva`,
      `${base}/servicios`,
      `${base}/equipo`,
      `${base}/horario`,
      `${base}/clientes`,
      `${base}/citas`,
      `${base}/compartir`,
      `${base}/informes`,
      `${base}/datos`,
      `${base}/identidad`,
    ]) {
      await expectBigTargets(page, path);
    }
  });

  test("el listado no enseña la barra de desplazamiento de los filtros por población", async ({
    page,
  }) => {
    await page.goto("/");
    const chips = page.locator("ul.chips").first();
    await expect(chips).toBeVisible();
    expect(await chips.evaluate((el) => getComputedStyle(el).scrollbarWidth)).toBe("none");
  });
});
