import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { NotFoundView } from "@/components/not-found-view";
import { isLocale } from "@cortame/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notFound");
  return { title: t("metaTitle") };
}

/** 404 en el idioma de la ruta (es, ca…), dentro del diseño normal con la cabecera. */
export default async function LocaleNotFound() {
  const locale = await getLocale();
  return <NotFoundView locale={isLocale(locale) ? locale : "es"} />;
}
