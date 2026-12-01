import { randomBytes } from "node:crypto";
import type { ImageKind } from "./image";

export const MEDIA_BUCKET = "salon-media";

export function isImageKind(value: unknown): value is ImageKind {
  return value === "logo" || value === "cover";
}

/** Ruta nueva en Storage: carpeta del salón, tipo y 16 hex al azar (la imagen vieja no se pisa). */
export function newMediaPath(salonId: string, kind: ImageKind): string {
  return `${salonId}/${kind}-${randomBytes(8).toString("hex")}.webp`;
}

/** Los 16 hex de la ruta: sirven de versión en la dirección para poder cachear la imagen. */
export function mediaVersion(path: string): string {
  return /-([0-9a-f]{16})\.webp$/.exec(path)?.[1] ?? "0";
}

/** Dirección de la imagen en nuestro propio dominio (nada de dominios de terceros). */
export function mediaUrl(slug: string, kind: ImageKind, path: string): string {
  return `/api/salon-media/${slug}/${kind}?v=${mediaVersion(path)}`;
}
