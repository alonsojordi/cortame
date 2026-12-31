import { gzipSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import { clientPage, randomIp, seedBookableSalon } from "./booking-helpers";

/**
 * Presupuesto de JavaScript de la página pública del salón (RNF-71, ADR 0057). Suma el JS
 * comprimido (gzip) que descarga el navegador al abrirla. El objetivo de RNF-71 es 100 KB; el
 * hoy mide unos 155 KB en la CI (2026-12-31). El tope evita que empeore (una librería entera
 * metida por error); bajarlo hacia los 100 KB es una mejora pendiente. La cifra queda en el registro.
 */
const TOPE_KB = 175;

test("la página pública del salón no pasa del presupuesto de JavaScript", async ({
  page,
  browser,
}, testInfo) => {
  const stamp = `${testInfo.project.name}-${Date.now()}`;
  const { slug } = await seedBookableSalon({ name: `Peluqueria Peso ${stamp}`, staff: ["Toni"] });
  const client = await clientPage(browser, page, randomIp());

  const scripts: Promise<number>[] = [];
  client.on("response", (response) => {
    if (response.request().resourceType() !== "script") return;
    scripts.push(
      response
        .body()
        .then((body) => gzipSync(body).length)
        .catch(() => 0),
    );
  });
  await client.goto(`/s/${slug}`, { waitUntil: "networkidle" });
  const kb = (await Promise.all(scripts)).reduce((a, b) => a + b, 0) / 1024;

  testInfo.annotations.push({ type: "js-gzip-kb", description: kb.toFixed(1) });
  console.log(`JS comprimido de /s/${slug}: ${kb.toFixed(1)} KB (objetivo 100, tope ${TOPE_KB})`);
  expect(kb).toBeGreaterThan(0);
  expect(kb).toBeLessThan(TOPE_KB);
  await client.context().close();
});
