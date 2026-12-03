import { getLocale, getTranslations } from "next-intl/server";
import { LiveSearch } from "@/components/directory/live-search";
import { getPathname } from "@/i18n/navigation";

/**
 * Portada para quien quiere reservar: un título, una frase y el buscador. Quien tiene una
 * peluquería entra desde el menú («Soy peluquería»). La administración no aparece.
 */
export default async function HomePage() {
  const [t, locale] = await Promise.all([getTranslations("home"), getLocale()]);
  return (
    <div className="home">
      <section aria-labelledby="home-clientes" className="home-door">
        <h1 id="home-clientes">{t("clientsTitle")}</h1>
        <p className="home-lead">{t("clientsBody")}</p>
        <LiveSearch live={false} action={getPathname({ href: "/buscar", locale })} />
      </section>
    </div>
  );
}
