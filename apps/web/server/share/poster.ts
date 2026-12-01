import fontkit from "@pdf-lib/fontkit";
import { colors } from "@cortame/tokens";
import { PDFDocument, rgb, type Color, type PDFFont, type PDFPage } from "pdf-lib";
import { QR_QUIET_ZONE, darkRuns, qrMatrix } from "../../lib/qr";

/**
 * Cartel imprimible del salón (RF-30). La hora es el motivo visual (ADR 0018): una hora libre,
 * una ocupada y una elegida, distintas por la forma además del color (WCAG 1.4.1). Todo es
 * vectorial y usa los tokens y las tipografías autoalojadas: no se descarga nada.
 */

export type PosterSize = "a4" | "a5";
export const POSTER_SIZES: readonly PosterSize[] = ["a4", "a5"];

/** Puntos PDF (1/72 pulgada) de cada tamaño ISO 216. */
const PAGE: Record<PosterSize, { width: number; height: number }> = {
  a4: { width: 595.28, height: 841.89 },
  a5: { width: 419.53, height: 595.28 },
};

export interface PosterFonts {
  /** Barlow Condensed seminegrita: titulares y horas. */
  condensed: Uint8Array;
  /** Atkinson Hyperlegible Next: texto. */
  text: Uint8Array;
}

export interface PosterTexts {
  title: string;
  free: string;
  busy: string;
  chosen: string;
  scan: string;
}

export interface PosterInput {
  size: PosterSize;
  salonName: string;
  /** Dirección que codifica el QR (puede llevar ?o=cartel). */
  qrUrl: string;
  /** Dirección escrita en el cartel, corta y sin parámetros. */
  shownUrl: string;
  texts: PosterTexts;
}

export function isPosterSize(value: unknown): value is PosterSize {
  return value === "a4" || value === "a5";
}

/**
 * Las fuentes autoalojadas son el subconjunto latino: lo que no está se sustituye por su
 * letra sin tilde o, si no la tiene, por «?», en lugar de imprimir un cuadro vacío.
 */
export function printable(text: string): string {
  const allowed = /[ -~ -ÿ–—‘’“”…€]/u;
  return Array.from(text.normalize("NFC"))
    .map((ch) => {
      if (allowed.test(ch)) return ch;
      const base = ch.normalize("NFD").replace(/\p{M}/gu, "");
      return base !== ch && allowed.test(base) ? base : "?";
    })
    .join("");
}

function hex(value: string): Color {
  const n = Number.parseInt(value.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Tamaño de letra más grande, hasta `max`, con el que el texto cabe en `width`. */
function fit(font: PDFFont, text: string, width: number, max: number, min: number): number {
  const natural = font.widthOfTextAtSize(text, max);
  return natural <= width ? max : Math.max(min, (max * width) / natural);
}

/** Recorta con «…» si ni al tamaño mínimo cabe. */
function clip(font: PDFFont, text: string, width: number, size: number): string {
  if (font.widthOfTextAtSize(text, size) <= width) return text;
  let out = text;
  while (out.length > 1 && font.widthOfTextAtSize(`${out}…`, size) > width) out = out.slice(0, -1);
  return `${out.trimEnd()}…`;
}

export async function buildPoster(input: PosterInput, fonts: PosterFonts): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(printable(`${input.texts.title} · ${input.salonName}`));
  doc.setCreator("Cortame");
  doc.setProducer("Cortame");
  const condensed = await doc.embedFont(fonts.condensed, { subset: true });
  const text = await doc.embedFont(fonts.text, { subset: true });

  const { width, height } = PAGE[input.size];
  const page = doc.addPage([width, height]);
  // Se diseña sobre 420 × 594 unidades (A5) y se escala: A4 es el mismo cartel más grande.
  const k = width / 420;
  const W = 420;
  const H = 420 * (height / width);
  const x = (u: number) => u * k;
  const y = (top: number) => height - top * k; // y desde arriba, como en una maqueta

  const acero = hex(colors.acero);
  const acento = hex(colors.desinfectanteTexto);
  const hueco = hex(colors.hueco);

  page.drawRectangle({ x: 0, y: 0, width, height, color: hex(colors.toalla) });

  const margin = 30;
  const inner = W - margin * 2;

  // Titular
  const title = printable(input.texts.title);
  const titleSize = fit(condensed, title, inner, 66, 30);
  page.drawText(title, {
    x: x(margin),
    y: y(margin + titleSize * 0.8),
    size: titleSize * k,
    font: condensed,
    color: acero,
  });

  // Las horas, en sus tres estados
  const chipTop = margin + titleSize + 18;
  const chipW = (inner - 24) / 3;
  const chipH = 54;
  const chips: { time: string; label: string; state: "free" | "busy" | "chosen" }[] = [
    { time: "10:00", label: input.texts.free, state: "free" },
    { time: "10:15", label: input.texts.busy, state: "busy" },
    { time: "10:30", label: input.texts.chosen, state: "chosen" },
  ];
  chips.forEach((chip, i) => {
    drawHour(page, condensed, text, chip, {
      left: x(margin + i * (chipW + 12)),
      top: chipTop,
      w: chipW,
      h: chipH,
      k,
      y,
      acero,
      acento,
      hueco,
    });
  });

  // Nombre del salón
  const name = printable(input.salonName);
  const nameSize = fit(condensed, name, inner, 46, 24);
  const nameTop = chipTop + chipH + 38;
  page.drawText(clip(condensed, name, inner * k, nameSize * k), {
    x: x(margin),
    y: y(nameTop + nameSize * 0.8),
    size: nameSize * k,
    font: condensed,
    color: acero,
  });

  // QR sobre blanco, con borde de acero
  const matrix = qrMatrix(input.qrUrl);
  const modules = matrix.size + QR_QUIET_ZONE * 2;
  const box = Math.min(inner, H - nameTop - nameSize - 120);
  const cell = box / modules;
  const boxLeft = (W - box) / 2;
  const boxTop = nameTop + nameSize + 16;
  page.drawRectangle({
    x: x(boxLeft),
    y: y(boxTop + box),
    width: x(box),
    height: x(box),
    color: hex(colors.blanco),
    borderColor: acero,
    borderWidth: 2 * k,
  });
  for (const [r, c, len] of darkRuns(matrix)) {
    page.drawRectangle({
      x: x(boxLeft + (c + QR_QUIET_ZONE) * cell),
      y: y(boxTop + (r + QR_QUIET_ZONE + 1) * cell),
      // +0,15 de solape para que no queden líneas blancas entre módulos al imprimir.
      width: x(len * cell + 0.15),
      height: x(cell + 0.15),
      color: acero,
    });
  }

  // Cómo usarlo y la dirección escrita
  const scan = printable(input.texts.scan);
  const scanSize = fit(text, scan, inner, 14, 9);
  const scanTop = boxTop + box + 22;
  page.drawText(scan, {
    x: x((W - text.widthOfTextAtSize(scan, scanSize)) / 2),
    y: y(scanTop),
    size: scanSize * k,
    font: text,
    color: acero,
  });
  const url = printable(input.shownUrl);
  const urlSize = fit(condensed, url, inner, 26, 12);
  page.drawText(url, {
    x: x((W - condensed.widthOfTextAtSize(url, urlSize)) / 2),
    y: y(scanTop + urlSize + 8),
    size: urlSize * k,
    font: condensed,
    color: acento,
  });

  return doc.save();
}

interface HourBox {
  left: number;
  top: number;
  w: number;
  h: number;
  k: number;
  y: (top: number) => number;
  acero: Color;
  acento: Color;
  hueco: Color;
}

/** Una hora con su borde y su etiqueta. Libre: borde. Ocupada: discontinuo y tachada. Elegida: relleno. */
function drawHour(
  page: PDFPage,
  condensed: PDFFont,
  text: PDFFont,
  chip: { time: string; label: string; state: "free" | "busy" | "chosen" },
  b: HourBox,
) {
  const w = b.w * b.k;
  const h = b.h * b.k;
  const bottom = b.y(b.top + b.h);
  const ink = chip.state === "chosen" ? b.acero : chip.state === "free" ? b.acento : b.acero;
  page.drawRectangle({
    x: b.left,
    y: bottom,
    width: w,
    height: h,
    color: chip.state === "chosen" ? b.hueco : undefined,
    borderColor: ink,
    borderWidth: 2 * b.k,
    borderDashArray: chip.state === "busy" ? [5 * b.k, 4 * b.k] : undefined,
  });
  const size = 32 * b.k;
  const timeW = condensed.widthOfTextAtSize(chip.time, size);
  const tx = b.left + (w - timeW) / 2;
  const ty = bottom + (h - size * 0.7) / 2;
  page.drawText(chip.time, { x: tx, y: ty, size, font: condensed, color: ink });
  if (chip.state === "busy") {
    page.drawLine({
      start: { x: tx - 3 * b.k, y: ty + size * 0.33 },
      end: { x: tx + timeW + 3 * b.k, y: ty + size * 0.33 },
      thickness: 2 * b.k,
      color: ink,
    });
  }
  const label = printable(chip.label);
  const labelSize = fit(text, label, b.w - 4, 11, 7) * b.k;
  page.drawText(label, {
    x: b.left + (w - text.widthOfTextAtSize(label, labelSize)) / 2,
    y: bottom - 15 * b.k,
    size: labelSize,
    font: text,
    color: b.acero,
  });
}
