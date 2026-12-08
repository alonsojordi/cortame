import { getTranslations } from "next-intl/server";
import { getPathname } from "@/i18n/navigation";
import type { Locale } from "@cortame/i18n";

/**
 * Contenido de la página 404 (RNF-60): qué ha pasado, qué hacer y un botón. Sin ilustraciones ni
 * animaciones. Es un enlace normal, no el Link de next-intl, porque en la 404 de las rutas sin
 * idioma no hay contexto de idioma.
 */
export async function NotFoundView({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: "notFound" });
  return (
    <div className="stack">
      <h1>{t("title")}</h1>
      <p>{t("text")}</p>
      <a className="button-primary" href={getPathname({ href: "/", locale })}>
        {t("action")}
      </a>
    </div>
  );
}
