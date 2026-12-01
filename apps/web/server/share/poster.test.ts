import { readFileSync } from "node:fs";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { buildPoster, printable, type PosterInput } from "./poster";

const dir = path.join(process.cwd(), "server", "share", "fonts");
const fonts = {
  condensed: new Uint8Array(readFileSync(path.join(dir, "barlow-condensed-latin-600.ttf"))),
  text: new Uint8Array(readFileSync(path.join(dir, "atkinson-hyperlegible-next-latin-400.ttf"))),
};

const base: PosterInput = {
  size: "a5",
  salonName: "Barbería Toni",
  qrUrl: "https://cortame.example/s/barberia-toni?o=cartel",
  shownUrl: "cortame.example/s/barberia-toni",
  texts: {
    title: "Reserva tu hora",
    free: "libre",
    busy: "ocupada",
    chosen: "elegida",
    scan: "Apunta con la cámara del móvil",
  },
};

describe("cartel en PDF", () => {
  it("A5 y A4 son PDF válidos de una página con su tamaño en puntos", async () => {
    for (const [size, w, h] of [
      ["a5", 419.53, 595.28],
      ["a4", 595.28, 841.89],
    ] as const) {
      const bytes = await buildPoster({ ...base, size }, fonts);
      expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
      const doc = await PDFDocument.load(bytes);
      expect(doc.getPageCount()).toBe(1);
      const page = doc.getPage(0);
      expect(page.getWidth()).toBeCloseTo(w, 1);
      expect(page.getHeight()).toBeCloseTo(h, 1);
    }
  });

  it("no enlaza nada externo ni lleva scripts", async () => {
    const bytes = await buildPoster(base, fonts);
    const raw = new TextDecoder("latin1").decode(bytes);
    expect(raw).not.toMatch(/\/URI|\/JavaScript|\/Launch/);
  });

  it("aguanta nombres largos y caracteres que la fuente no tiene", async () => {
    const bytes = await buildPoster(
      { ...base, salonName: `Peluquería ${"Extraordinaria ".repeat(8)}日本 Łódź` },
      fonts,
    );
    expect(bytes.length).toBeGreaterThan(1000);
  });
});

describe("printable", () => {
  it("deja el castellano y el catalán y cambia lo que la fuente no tiene", () => {
    expect(printable("Perruqueria l·la Núria, ¡hola!")).toBe("Perruqueria l·la Núria, ¡hola!");
    expect(printable("Łódź")).toBe("?ódz");
    expect(printable("日本")).toBe("??");
  });
});
