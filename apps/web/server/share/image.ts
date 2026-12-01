import sharp from "sharp";

/**
 * Imágenes del salón (RF-30): lo que sube el dueño nunca se guarda tal cual. Se comprueba el
 * contenido real (no el tipo que dice el navegador), se gira según EXIF, se redimensiona y se
 * recodifica a WebP. Al recodificar se pierden todos los metadatos (EXIF: ubicación GPS,
 * modelo de cámara, fecha...), que no se vuelven a añadir.
 */

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
/** Límite de píxeles de entrada: evita imágenes pequeñas en bytes pero enormes al abrirlas. */
export const MAX_INPUT_PIXELS = 40_000_000;
export const MAX_OUTPUT_BYTES = 2 * 1024 * 1024;

export type ImageKind = "logo" | "cover";

const TARGETS: Record<ImageKind, { width: number; height: number; fit: "inside" | "cover" }> = {
  logo: { width: 512, height: 512, fit: "inside" },
  cover: { width: 1600, height: 800, fit: "cover" },
};

export type ImageError = "empty" | "tooLarge" | "type" | "corrupt";

export type ProcessedImage = { ok: true; data: Buffer } | { ok: false; error: ImageError };

/** JPEG, PNG o WebP según los primeros bytes. Cualquier otra cosa (SVG, GIF, PDF...) se rechaza. */
export function sniffImageType(bytes: Uint8Array): "jpeg" | "png" | "webp" | null {
  const at = (i: number) => bytes[i];
  if (bytes.length >= 3 && at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return "jpeg";
  if (
    bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => at(i) === b)
  ) {
    return "png";
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

export async function processImage(input: Uint8Array, kind: ImageKind): Promise<ProcessedImage> {
  if (input.length === 0) return { ok: false, error: "empty" };
  if (input.length > MAX_UPLOAD_BYTES) return { ok: false, error: "tooLarge" };
  if (!sniffImageType(input)) return { ok: false, error: "type" };
  const target = TARGETS[kind];
  try {
    const data = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" })
      .rotate()
      .resize({ ...target, withoutEnlargement: kind === "logo" })
      .webp({ quality: 82 })
      .toBuffer();
    if (data.length > MAX_OUTPUT_BYTES) return { ok: false, error: "tooLarge" };
    return { ok: true, data };
  } catch {
    return { ok: false, error: "corrupt" };
  }
}
