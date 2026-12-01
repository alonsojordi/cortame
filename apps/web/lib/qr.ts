import qrcode from "qrcode-generator";

/** Módulos de silencio alrededor del código (la norma ISO/IEC 18004 pide 4). */
export const QR_QUIET_ZONE = 4;

export interface QrMatrix {
  /** Módulos por lado, sin la zona de silencio. */
  size: number;
  /** true = módulo oscuro. Se indexa [fila][columna]. */
  rows: boolean[][];
}

/**
 * Matriz del código QR de un texto (RF-30). Corrección de errores M (15 %): aguanta un cartel
 * algo rozado y mantiene el código pequeño. Se genera en servidor; el navegador solo recibe
 * el dibujo.
 */
export function qrMatrix(text: string): QrMatrix {
  const qr = qrcode(0, "M");
  qr.addData(text, "Byte");
  qr.make();
  const size = qr.getModuleCount();
  const rows = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => qr.isDark(r, c)),
  );
  return { size, rows };
}

/** Rectángulos horizontales de módulos oscuros contiguos: [fila, columna, largo]. */
export function darkRuns(matrix: QrMatrix): [number, number, number][] {
  const runs: [number, number, number][] = [];
  matrix.rows.forEach((row, r) => {
    let start = -1;
    for (let c = 0; c <= row.length; c++) {
      const dark = c < row.length && row[c] === true;
      if (dark && start < 0) start = c;
      if (!dark && start >= 0) {
        runs.push([r, start, c - start]);
        start = -1;
      }
    }
  });
  return runs;
}

/**
 * QR como SVG: un solo trazo con la zona de silencio incluida. `title` es el nombre accesible.
 * Colores sin valores fijos de marca: por defecto hereda el color del texto (`currentColor`).
 */
export function qrSvg(
  text: string,
  options: { title: string; color?: string; background?: string },
): string {
  const matrix = qrMatrix(text);
  const total = matrix.size + QR_QUIET_ZONE * 2;
  const path = darkRuns(matrix)
    .map(([r, c, len]) => `M${c + QR_QUIET_ZONE} ${r + QR_QUIET_ZONE}h${len}v1h-${len}z`)
    .join("");
  const escape = (value: string) => value.replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);
  const background = options.background
    ? `<rect width="${total}" height="${total}" fill="${escape(options.background)}"/>`
    : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" role="img" ` +
    `shape-rendering="crispEdges"><title>${escape(options.title)}</title>${background}` +
    `<path d="${path}" fill="${escape(options.color ?? "currentColor")}"/></svg>`
  );
}
