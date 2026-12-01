import { getTranslations } from "next-intl/server";
import { AccountPrivacyNotice } from "@/components/legal/account-privacy-notice";
import { Link } from "@/i18n/navigation";
import { LoginForm } from "./login-form";

/**
 * Entrar (ADR 0013, ADR 0015). El cliente no necesita cuenta: va al buscador y reserva.
 * La peluquería (dueño y profesionales) entra con un enlace por email o con contraseña.
 * La administración no aparece: entra con su cuenta y va a /admin (ADR 0006).
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const t = await getTranslations("auth.login");
  const { error } = await searchParams;

  return (
    <>
      <h1>{t("title")}</h1>
      {error === "enlace" ? (
        <p className="error" role="alert">
          {t("linkInvalid")}
        </p>
      ) : null}
      <section aria-labelledby="entrar-cliente" className="stack login-door">
        <h2 id="entrar-cliente">{t("clientTitle")}</h2>
        <p>{t("clientBody")}</p>
        <Link className="button-secondary" href="/buscar">
          {t("clientButton")}
        </Link>
      </section>
      <section aria-labelledby="entrar-salon" className="stack login-door">
        <h2 id="entrar-salon">{t("salonTitle")}</h2>
        <p>{t("salonBody")}</p>
        <p>{t("intro")}</p>
        <LoginForm />
        <AccountPrivacyNotice />
        <h3>{t("otherWays")}</h3>
        <ul className="link-list">
          <li>
            <Link href="/entrar/contrasena">{t("withPassword")}</Link>
          </li>
          <li>
            <Link href="/entrar/crear-cuenta">{t("createAccount")}</Link>
          </li>
        </ul>
      </section>
    </>
  );
}
