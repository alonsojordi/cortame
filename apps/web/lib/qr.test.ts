import jsQR from "jsqr";
import { describe, expect, it } from "vitest";
import { QR_QUIET_ZONE, qrMatrix, qrSvg } from "./qr";

const URL_TEXT = "https://cortame.example/s/barberia-toni?o=cartel";

/** Dibuja la matriz como píxeles (negro sobre blanco, con zona de silencio) y la decodifica. */
function decodeMatrix(rows: boolean[][], scale = 6): string | null {
  const modules = rows.length + QR_QUIET_ZONE * 2;
  const width = modules * scale;
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  rows.forEach((row, r) =>
    row.forEach((dark, c) => {
      if (!dark) return;
      for (let y = 0; y < scale; y++)
        for (let x = 0; x < scale; x++) {
          const i =
            (((r + QR_QUIET_ZONE) * scale + y) * width + (c + QR_QUIET_ZONE) * scale + x) * 4;
          data[i] = data[i + 1] = data[i + 2] = 0;
        }
    }),
  );
  return jsQR(data, width, width)?.data ?? null;
}

/** Reconstruye la matriz leyendo el trazo del SVG, para comprobar el SVG y no solo la librería. */
function matrixFromSvg(svg: string): boolean[][] {
  const viewBox = svg.match(/viewBox="0 0 (\d+) \d+"/);
  const total = Number(viewBox?.[1]);
  const size = total - QR_QUIET_ZONE * 2;
  const rows = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const path = svg.match(/<path d="([^"]+)"/)?.[1] ?? "";
  for (const m of path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
    const c = Number(m[1]) - QR_QUIET_ZONE;
    const r = Number(m[2]) - QR_QUIET_ZONE;
    for (let i = 0; i < Number(m[3]); i++) rows[r]![c + i] = true;
  }
  return rows;
}

describe("QR del enlace de reserva", () => {
  it("la matriz se decodifica al mismo enlace", () => {
    expect(decodeMatrix(qrMatrix(URL_TEXT).rows)).toBe(URL_TEXT);
  });

  it("el SVG se decodifica al mismo enlace", () => {
    const svg = qrSvg(URL_TEXT, { title: "QR de Barbería Toni" });
    expect(decodeMatrix(matrixFromSvg(svg))).toBe(URL_TEXT);
  });

  it("el SVG es accesible y no carga nada externo", () => {
    const svg = qrSvg(URL_TEXT, { title: 'QR "raro" <b>' });
    expect(svg).toContain('role="img"');
    expect(svg).toContain("<title>QR &#34;raro&#34; &#60;b&#62;</title>");
    expect(svg).not.toMatch(/href=|<image|<script|https?:\/\/(?!www\.w3\.org)/);
  });

  it("direcciones largas siguen siendo decodificables", () => {
    const long = `https://cortame.example/ca/s/${"a-".repeat(25)}salon?o=instagram`;
    expect(decodeMatrix(qrMatrix(long).rows)).toBe(long);
  });
});
