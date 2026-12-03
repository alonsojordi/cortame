import { getLocale, getTranslations } from "next-intl/server";
import { LiveSearch } from "@/components/directory/live-search";
import { getPathname, Link } from "@/i18n/navigation";

/**
 * Portada con dos puertas (ADR 0013): quien quiere cortarse el pelo busca su salón aquí
 * mismo, y quien tiene una peluquería entra en su panel. La administración no aparece.
 */
export default async function HomePage() {
  const [t, td, locale] = await Promise.all([
    getTranslations("home"),
    getTranslations("directory"),
    getLocale(),
  ]);
  return (
    <div className="home">
      <section aria-labelledby="home-clientes" className="home-door">
        {/* Las horas como motivo de marca: libre, ocupada y elegida. Decorativo. */}
        <p className="hour-sample" aria-hidden="true">
          <span className="hour">12:15</span>
          <span className="hour hour-busy">12:30</span>
          <span className="hour hour-chosen">12:45</span>
        </p>
        <h1 id="home-clientes">{t("clientsTitle")}</h1>
        <p className="home-lead">{t("clientsBody")}</p>
        <LiveSearch live={false} action={getPathname({ href: "/buscar", locale })} />
        <p>
          <Link href="/peluquerias">{td("browse")}</Link>
        </p>
      </section>
      <section aria-labelledby="home-salones" className="home-door">
        <h2 id="home-salones">{t("title")}</h2>
        <p className="home-lead">{t("body")}</p>
        <ul className="home-points">
          <li>{t("pointCommission")}</li>
          <li>{t("pointBooking")}</li>
          <li>{t("pointSimple")}</li>
        </ul>
        <Link className="button-primary" href="/entrar">
          {t("login")}
        </Link>
      </section>
    </div>
  );
}
