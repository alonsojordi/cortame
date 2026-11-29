import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export default async function HomePage() {
  const t = await getTranslations("home");
  return (
    <>
      <h1>{t("title")}</h1>
      <p>{t("body")}</p>
      <Link className="button-primary" href="/entrar">
        {t("login")}
      </Link>
    </>
  );
}
