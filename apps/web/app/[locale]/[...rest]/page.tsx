import { notFound } from "next/navigation";

/**
 * Cualquier dirección que no existe dentro de un idioma acaba aquí y muestra la 404 del idioma
 * (app/[locale]/not-found.tsx), con la cabecera de la marca. Sin esto, Next.js usaría la 404
 * genérica de app/not-found.tsx.
 */
export default function UnknownPage() {
  notFound();
}
