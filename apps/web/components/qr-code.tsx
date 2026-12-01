import { QR_QUIET_ZONE, darkRuns, qrMatrix } from "@/lib/qr";

/**
 * Código QR dibujado en el servidor como SVG (RF-30). Un solo trazo, sin imágenes ni
 * recursos externos. `label` es su nombre accesible; el color sale del texto de la página.
 */
export function QrCode({ url, label }: { url: string; label: string }) {
  const matrix = qrMatrix(url);
  const total = matrix.size + QR_QUIET_ZONE * 2;
  const d = darkRuns(matrix)
    .map(([r, c, len]) => `M${c + QR_QUIET_ZONE} ${r + QR_QUIET_ZONE}h${len}v1h-${len}z`)
    .join("");
  return (
    <svg
      className="qr-code"
      viewBox={`0 0 ${total} ${total}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      {/* Fondo blanco fijo: un QR necesita contraste aunque la página esté en modo oscuro. */}
      <rect width={total} height={total} fill="#FFFFFF" />
      <path d={d} fill="#1D2B36" />
    </svg>
  );
}
