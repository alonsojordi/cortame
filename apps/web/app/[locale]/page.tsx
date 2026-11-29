import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export default async function HomePage() {
  const t = await getTranslations("home");
  return (
    <div className="home">
      <h1>{t("title")}</h1>
      <p className="home-lead">{t("body")}</p>
      <ul className="home-points">
        <li>{t("pointCommission")}</li>
        <li>{t("pointBooking")}</li>
        <li>{t("pointSimple")}</li>
      </ul>
      <Link className="button-primary" href="/entrar">
        {t("login")}
      </Link>
    </div>
  );
}
