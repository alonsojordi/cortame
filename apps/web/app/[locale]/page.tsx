import { getTranslations } from "next-intl/server";
import { SalonSearchForm } from "@/components/directory/salon-search-form";
import { Link } from "@/i18n/navigation";

/**
 * Portada con dos puertas (ADR 0013): quien quiere cortarse el pelo busca su salón aquí
 * mismo, y quien tiene una peluquería entra en su panel. La administración no aparece.
 */
export default async function HomePage() {
  const t = await getTranslations("home");
  return (
    <div className="home">
      <section aria-labelledby="home-clientes" className="home-door">
        <h1 id="home-clientes">{t("clientsTitle")}</h1>
        <p className="home-lead">{t("clientsBody")}</p>
        <SalonSearchForm />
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
