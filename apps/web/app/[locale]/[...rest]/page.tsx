import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notFound");
  return { title: t("metaTitle") };
}

/**
 * Cualquier dirección que no existe dentro de un idioma acaba aquí y muestra la 404 del idioma
 * (app/[locale]/not-found.tsx), con la cabecera de la marca. Sin esto, Next.js usaría la 404
 * genérica de app/not-found.tsx.
 */
export default function UnknownPage() {
  notFound();
}
