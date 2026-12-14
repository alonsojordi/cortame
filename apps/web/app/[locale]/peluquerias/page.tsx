import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pageTitles");
  return { title: t("directory") };
}

type Search = Promise<Record<string, string | string[] | undefined>>;

/** Dirección antigua del listado: ahora es la página de inicio. Se conserva el filtro por población. */
export default async function SalonListRedirect({ searchParams }: { searchParams: Search }) {
  const raw = (await searchParams).ciudad;
  const city = typeof raw === "string" && raw.trim() !== "" ? raw : null;
  const locale = await getLocale();
  redirect({ href: city ? { pathname: "/", query: { ciudad: city } } : "/", locale });
}
